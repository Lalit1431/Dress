import { and, eq, gt, lte, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  inventory,
  inventoryReservations,
  orderItems,
  orders,
  orderStatusHistory,
  paymentAttempts,
  payments,
  paymentWebhookEvents,
  refunds,
  tenantPaymentConfigs,
} from "@/db/schema";
import { generateSecureToken, sha256Base64Url } from "@/lib/auth/crypto";
import {
  decryptPaymentSecret,
  verifyRazorpayWebhookSignature,
} from "./razorpay";

export const RESERVATION_TTL_MINUTES = 15;

export async function recordOrderHistory(
  db: AppDatabase,
  params: {
    tenantId: string;
    orderId: string;
    changeType: "payment" | "fulfillment" | "refund" | "reconciliation";
    fromStatus: string | null;
    toStatus: string;
    actorType: "system" | "webhook" | "customer" | "store_admin";
    actorId?: string | null;
    note?: string;
  }
) {
  await db.insert(orderStatusHistory).values({
    id: `osh_${generateSecureToken(10)}`,
    tenantId: params.tenantId,
    orderId: params.orderId,
    changeType: params.changeType,
    fromStatus: params.fromStatus,
    toStatus: params.toStatus,
    actorType: params.actorType,
    actorId: params.actorId ?? null,
    note: (params.note ?? "").slice(0, 400),
  });
}

/**
 * Releases all active inventory reservations for an order EXACTLY ONCE.
 */
export async function releaseOrderReservations(
  db: AppDatabase,
  params: {
    tenantId: string;
    orderId: string;
    targetStatus: "released" | "expired";
    nowIso?: string;
  }
): Promise<number> {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const active = await db
    .select()
    .from(inventoryReservations)
    .where(
      and(
        eq(inventoryReservations.tenantId, params.tenantId),
        eq(inventoryReservations.orderId, params.orderId),
        eq(inventoryReservations.status, "active")
      )
    );

  let releasedCount = 0;
  for (const res of active) {
    // Atomic claim prevents double-release under concurrent cancel/expiry calls
    const claimed = await db
      .update(inventoryReservations)
      .set({ status: params.targetStatus, releasedAt: nowIso })
      .where(
        and(
          eq(inventoryReservations.id, res.id),
          eq(inventoryReservations.tenantId, params.tenantId),
          eq(inventoryReservations.status, "active")
        )
      )
      .returning({ id: inventoryReservations.id });

    if (claimed.length === 1) {
      await db
        .update(inventory)
        .set({
          reservedQuantity: sql`MAX(0, ${inventory.reservedQuantity} - ${res.quantity})`,
          updatedAt: nowIso,
        })
        .where(
          and(
            eq(inventory.id, res.inventoryId),
            eq(inventory.tenantId, params.tenantId)
          )
        );
      releasedCount += 1;
    }
  }
  return releasedCount;
}

/**
 * Worker-compatible lazy expiry sweep for stale active inventory reservations.
 */
export async function releaseExpiredReservationsForTenant(
  db: AppDatabase,
  tenantId: string,
  nowIso = new Date().toISOString()
): Promise<number> {
  const expiredRows = await db
    .select({
      orderId: inventoryReservations.orderId,
    })
    .from(inventoryReservations)
    .where(
      and(
        eq(inventoryReservations.tenantId, tenantId),
        eq(inventoryReservations.status, "active"),
        lte(inventoryReservations.expiresAt, nowIso)
      )
    );

  const uniqueOrderIds = Array.from(new Set(expiredRows.map((r) => r.orderId)));
  let totalReleased = 0;
  for (const orderId of uniqueOrderIds) {
    const count = await releaseOrderReservations(db, {
      tenantId,
      orderId,
      targetStatus: "expired",
      nowIso,
    });
    if (count > 0) {
      totalReleased += count;
      await recordOrderHistory(db, {
        tenantId,
        orderId,
        changeType: "payment",
        fromStatus: "active_reservation",
        toStatus: "reservation_expired",
        actorType: "system",
        note: `Released ${count} expired stock reservation(s).`,
      });
    }
  }
  return totalReleased;
}

const MONOTONIC_CAPTURED_STATES = new Set([
  "captured",
  "partially_refunded",
  "refunded",
  "reconciliation_required",
]);

/**
 * Idempotent payment capture finalizer.
 * - Verifies exact amount/currency match against server order total.
 * - Finalizes active inventory reservations (deducts physical stock & reservation ONCE).
 * - Handles late captures after reservation expiry safely:
 *   - Attempts fresh atomic stock deduction;
 *   - If stock is insufficient, NEVER discards captured payment — marks `reconciliation_required`.
 */
export async function finalizeCapturedPayment(
  db: AppDatabase,
  params: {
    tenantId: string;
    orderId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    amountPaise: number;
    currency: string;
    method?: string | null;
    signatureVerified: boolean;
    actorType: "customer" | "webhook" | "system";
    actorId?: string | null;
    nowIso?: string;
  }
): Promise<{
  ok: true;
  paymentStatus: string;
  fulfillmentStatus: string;
  alreadyProcessed: boolean;
} | { ok: false; code: string; error: string }> {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const orderRows = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, params.orderId), eq(orders.tenantId, params.tenantId)))
    .limit(1);
  const order = orderRows[0];
  if (!order) {
    return { ok: false, code: "ORDER_NOT_FOUND", error: "Order not found." };
  }

  // Strictly reject mismatched Razorpay order, amount, or currency
  if (order.razorpayOrderId && order.razorpayOrderId !== params.razorpayOrderId) {
    return { ok: false, code: "ORDER_ID_MISMATCH", error: "Razorpay order ID mismatch." };
  }
  if (params.currency.toUpperCase() !== (order.currency || "INR").toUpperCase()) {
    return { ok: false, code: "CURRENCY_MISMATCH", error: "Payment currency mismatch." };
  }
  if (params.amountPaise !== order.totalPaise) {
    return { ok: false, code: "AMOUNT_MISMATCH", error: "Payment amount does not match order total." };
  }

  // Reject duplicate payment ID mapped to a DIFFERENT order
  const existingPayForRzp = await db
    .select()
    .from(payments)
    .where(eq(payments.razorpayPaymentId, params.razorpayPaymentId))
    .limit(1);
  if (existingPayForRzp[0] && existingPayForRzp[0].orderId !== order.id) {
    return {
      ok: false,
      code: "DUPLICATE_PAYMENT_ID",
      error: "Payment ID is already associated with another order.",
    };
  }

  // Idempotent guard: already finalized
  if (MONOTONIC_CAPTURED_STATES.has(order.paymentStatus)) {
    return {
      ok: true,
      paymentStatus: order.paymentStatus,
      fulfillmentStatus: order.fulfillmentStatus,
      alreadyProcessed: true,
    };
  }

  // Upsert payment transaction row safely
  if (!existingPayForRzp[0]) {
    try {
      await db.insert(payments).values({
        id: `pay_${generateSecureToken(12)}`,
        tenantId: params.tenantId,
        paymentType: "order_checkout",
        orderId: order.id,
        provider: "razorpay",
        providerPaymentId: params.razorpayPaymentId,
        razorpayOrderId: params.razorpayOrderId,
        razorpayPaymentId: params.razorpayPaymentId,
        razorpaySignatureVerified: params.signatureVerified,
        amountInr: Math.round(params.amountPaise / 100),
        amountPaise: params.amountPaise,
        refundedPaise: 0,
        currency: params.currency.toUpperCase(),
        status: "captured",
        method: params.method ?? null,
        capturedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    } catch {
      // Concurrent insert for same payment ID — check ownership
      const retryRow = await db
        .select()
        .from(payments)
        .where(eq(payments.razorpayPaymentId, params.razorpayPaymentId))
        .limit(1);
      if (!retryRow[0] || retryRow[0].orderId !== order.id) {
        return { ok: false, code: "DUPLICATE_PAYMENT_ID", error: "Duplicate payment conflict." };
      }
      return {
        ok: true,
        paymentStatus: "captured",
        fulfillmentStatus: order.fulfillmentStatus,
        alreadyProcessed: true,
      };
    }
  } else {
    await db
      .update(payments)
      .set({
        status: "captured",
        razorpaySignatureVerified: params.signatureVerified || existingPayForRzp[0].razorpaySignatureVerified,
        method: params.method ?? existingPayForRzp[0].method,
        capturedAt: existingPayForRzp[0].capturedAt ?? nowIso,
        updatedAt: nowIso,
      })
      .where(eq(payments.id, existingPayForRzp[0].id));
  }

  // Finalize inventory atomically: handle active reservation OR late capture after expiry
  const items = await db
    .select()
    .from(orderItems)
    .where(and(eq(orderItems.orderId, order.id), eq(orderItems.tenantId, params.tenantId)));

  const reservations = await db
    .select()
    .from(inventoryReservations)
    .where(
      and(
        eq(inventoryReservations.orderId, order.id),
        eq(inventoryReservations.tenantId, params.tenantId)
      )
    );
  const resByInvId = new Map(reservations.map((r) => [r.inventoryId, r]));

  let stockShortfall = false;
  let shortfallNote = "";

  for (const item of items) {
    if (!item.variantId) continue;
    const resRow = resByInvId.get(item.variantId);

    if (resRow && resRow.status === "active") {
      // Atomically claim the active reservation and finalize stock deduction ONCE
      const claimed = await db
        .update(inventoryReservations)
        .set({ status: "captured", capturedAt: nowIso })
        .where(
          and(
            eq(inventoryReservations.id, resRow.id),
            eq(inventoryReservations.status, "active")
          )
        )
        .returning({ id: inventoryReservations.id });

      if (claimed.length === 1) {
        await db
          .update(inventory)
          .set({
            quantity: sql`MAX(0, ${inventory.quantity} - ${resRow.quantity})`,
            reservedQuantity: sql`MAX(0, ${inventory.reservedQuantity} - ${resRow.quantity})`,
            updatedAt: nowIso,
          })
          .where(
            and(
              eq(inventory.id, item.variantId),
              eq(inventory.tenantId, params.tenantId)
            )
          );
      }
    } else if (!resRow || resRow.status !== "captured") {
      // Late payment after reservation expired/released — attempt atomic stock deduction
      const deducted = await db
        .update(inventory)
        .set({
          quantity: sql`${inventory.quantity} - ${item.quantity}`,
          updatedAt: nowIso,
        })
        .where(
          and(
            eq(inventory.id, item.variantId),
            eq(inventory.tenantId, params.tenantId),
            sql`(${inventory.quantity} - ${inventory.reservedQuantity}) >= ${item.quantity}`
          )
        )
        .returning({ id: inventory.id });

      if (deducted.length === 1) {
        if (resRow) {
          await db
            .update(inventoryReservations)
            .set({ status: "captured", capturedAt: nowIso })
            .where(eq(inventoryReservations.id, resRow.id));
        }
      } else {
        stockShortfall = true;
        shortfallNote = `Late capture received but insufficient stock for variant ${item.variantSkuSnapshot || item.variantId}.`;
      }
    }
  }

  const nextPaymentStatus = stockShortfall ? "reconciliation_required" : "captured";
  const nextFulfillmentStatus = stockShortfall ? "pending_confirmation" : "confirmed";

  await db
    .update(orders)
    .set({
      paymentStatus: nextPaymentStatus,
      fulfillmentStatus: nextFulfillmentStatus,
      status: stockShortfall ? "pending" : "confirmed",
      razorpayPaymentId: params.razorpayPaymentId,
      paidAt: nowIso,
      updatedAt: nowIso,
    })
    .where(and(eq(orders.id, order.id), eq(orders.tenantId, params.tenantId)));

  await db
    .update(paymentAttempts)
    .set({
      razorpayPaymentId: params.razorpayPaymentId,
      status: "captured",
      updatedAt: nowIso,
    })
    .where(
      and(
        eq(paymentAttempts.orderId, order.id),
        eq(paymentAttempts.razorpayOrderId, params.razorpayOrderId)
      )
    );

  await recordOrderHistory(db, {
    tenantId: params.tenantId,
    orderId: order.id,
    changeType: stockShortfall ? "reconciliation" : "payment",
    fromStatus: order.paymentStatus,
    toStatus: nextPaymentStatus,
    actorType: params.actorType,
    actorId: params.actorId,
    note: stockShortfall
      ? shortfallNote
      : `Payment ${params.razorpayPaymentId} captured and verified.`,
  });

  if (!stockShortfall && order.fulfillmentStatus !== "confirmed") {
    await recordOrderHistory(db, {
      tenantId: params.tenantId,
      orderId: order.id,
      changeType: "fulfillment",
      fromStatus: order.fulfillmentStatus,
      toStatus: "confirmed",
      actorType: params.actorType,
      note: "Order automatically confirmed upon verified payment capture.",
    });
  }

  return {
    ok: true,
    paymentStatus: nextPaymentStatus,
    fulfillmentStatus: nextFulfillmentStatus,
    alreadyProcessed: false,
  };
}

/**
 * Processes Razorpay webhooks strictly verified against the exact raw request body.
 * - Maps opaque `endpointId` to tenant configuration.
 * - Works even if tenant is suspended/downgraded so in-flight payments remain reconcilable!
 * - Deduplicates via `payment_webhook_events(tenant_id, event_id)`.
 * - Monotonic state machine: older `failed`/`authorized` NEVER overwrites `captured`/refunded states.
 */
export async function processRazorpayWebhook(params: {
  db: AppDatabase;
  endpointId: string;
  rawBody: string;
  signatureHeader: string | null;
  eventIdHeader: string | null;
  encryptionKey?: string;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const cfgRows = await params.db
    .select()
    .from(tenantPaymentConfigs)
    .where(eq(tenantPaymentConfigs.webhookEndpointId, params.endpointId))
    .limit(1);
  const cfg = cfgRows[0];
  if (!cfg || !cfg.webhookSecretEncrypted) {
    return { status: 404, body: { error: "Webhook endpoint not found." } };
  }
  if (!params.signatureHeader) {
    return { status: 401, body: { error: "Missing X-Razorpay-Signature header." } };
  }

  let webhookSecret: string;
  try {
    webhookSecret = await decryptPaymentSecret(cfg.webhookSecretEncrypted, params.encryptionKey);
  } catch {
    return { status: 500, body: { error: "Webhook configuration unavailable." } };
  }

  const sigOk = await verifyRazorpayWebhookSignature({
    rawBody: params.rawBody,
    signature: params.signatureHeader,
    webhookSecret,
  });
  if (!sigOk) {
    return { status: 401, body: { error: "Invalid webhook signature." } };
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(params.rawBody) as Record<string, unknown>;
  } catch {
    return { status: 400, body: { error: "Malformed webhook JSON." } };
  }

  const eventType = typeof parsed.event === "string" ? parsed.event : "";
  const payloadObj = (parsed.payload ?? {}) as Record<string, unknown>;
  const paymentEntity = ((payloadObj.payment as Record<string, unknown> | undefined)?.entity ??
    null) as Record<string, unknown> | null;
  const orderEntity = ((payloadObj.order as Record<string, unknown> | undefined)?.entity ??
    null) as Record<string, unknown> | null;
  const refundEntity = ((payloadObj.refund as Record<string, unknown> | undefined)?.entity ??
    null) as Record<string, unknown> | null;

  const payloadSha = await sha256Base64Url(params.rawBody);
  const eventId =
    params.eventIdHeader?.trim() ||
    (typeof parsed.event_id === "string" ? parsed.event_id.trim() : "") ||
    `ev_${payloadSha.slice(0, 24)}`;

  const nowIso = new Date().toISOString();
  const rzpOrderId =
    (typeof paymentEntity?.order_id === "string" && paymentEntity.order_id) ||
    (typeof orderEntity?.id === "string" && orderEntity.id) ||
    null;
  const rzpPaymentId =
    (typeof paymentEntity?.id === "string" && paymentEntity.id) ||
    (typeof refundEntity?.payment_id === "string" && refundEntity.payment_id) ||
    null;
  const rzpRefundId = typeof refundEntity?.id === "string" ? refundEntity.id : null;

  // Durable idempotent deduplication insert
  try {
    await params.db.insert(paymentWebhookEvents).values({
      id: `whe_${generateSecureToken(12)}`,
      tenantId: cfg.tenantId,
      eventId,
      eventType,
      razorpayOrderId: rzpOrderId,
      razorpayPaymentId: rzpPaymentId,
      razorpayRefundId: rzpRefundId,
      payloadSha256: payloadSha,
      status: "received",
      receivedAt: nowIso,
    });
  } catch {
    return { status: 200, body: { ok: true, duplicate: true } };
  }

  let note = "";
  let status: "processed" | "ignored" | "failed" = "ignored";

  try {
    if (eventType === "payment.captured" || eventType === "order.paid") {
      if (rzpOrderId) {
        const orderRows = await params.db
          .select()
          .from(orders)
          .where(
            and(
              eq(orders.tenantId, cfg.tenantId),
              eq(orders.razorpayOrderId, rzpOrderId)
            )
          )
          .limit(1);
        const order = orderRows[0];
        if (order) {
          const payId = rzpPaymentId || order.razorpayPaymentId || `rzp_ord_paid_${rzpOrderId}`;
          const amountPaise =
            typeof paymentEntity?.amount === "number"
              ? Math.round(paymentEntity.amount)
              : typeof orderEntity?.amount_paid === "number"
                ? Math.round(orderEntity.amount_paid)
                : order.totalPaise;
          const currency =
            typeof paymentEntity?.currency === "string"
              ? paymentEntity.currency
              : typeof orderEntity?.currency === "string"
                ? orderEntity.currency
                : order.currency;
          const method = typeof paymentEntity?.method === "string" ? paymentEntity.method : null;

          const finalized = await finalizeCapturedPayment(params.db, {
            tenantId: cfg.tenantId,
            orderId: order.id,
            razorpayOrderId: rzpOrderId,
            razorpayPaymentId: payId,
            amountPaise,
            currency,
            method,
            signatureVerified: true,
            actorType: "webhook",
            nowIso,
          });
          if (finalized.ok) {
            status = "processed";
            note = finalized.alreadyProcessed
              ? "Already finalized."
              : `Finalized as ${finalized.paymentStatus}.`;
          } else {
            status = "failed";
            note = finalized.error;
          }
        }
      }
    } else if (eventType === "payment.authorized" && rzpOrderId) {
      const orderRows = await params.db
        .select()
        .from(orders)
        .where(
          and(eq(orders.tenantId, cfg.tenantId), eq(orders.razorpayOrderId, rzpOrderId))
        )
        .limit(1);
      const order = orderRows[0];
      if (order && !MONOTONIC_CAPTURED_STATES.has(order.paymentStatus)) {
        await params.db
          .update(orders)
          .set({
            paymentStatus: "authorized",
            razorpayPaymentId: rzpPaymentId ?? order.razorpayPaymentId,
            updatedAt: nowIso,
          })
          .where(and(eq(orders.id, order.id), eq(orders.tenantId, cfg.tenantId)));
        await recordOrderHistory(params.db, {
          tenantId: cfg.tenantId,
          orderId: order.id,
          changeType: "payment",
          fromStatus: order.paymentStatus,
          toStatus: "authorized",
          actorType: "webhook",
          note: `Payment ${rzpPaymentId ?? ""} authorized (awaiting capture).`,
        });
        status = "processed";
        note = "Marked authorized.";
      } else {
        note = "Ignored out-of-order authorized event.";
      }
    } else if (eventType === "payment.failed" && rzpOrderId) {
      const orderRows = await params.db
        .select()
        .from(orders)
        .where(
          and(eq(orders.tenantId, cfg.tenantId), eq(orders.razorpayOrderId, rzpOrderId))
        )
        .limit(1);
      const order = orderRows[0];
      // MONOTONIC: NEVER let payment.failed overwrite captured/refunded/reconciliation_required!
      if (order && !MONOTONIC_CAPTURED_STATES.has(order.paymentStatus)) {
        await params.db
          .update(orders)
          .set({ paymentStatus: "failed", updatedAt: nowIso })
          .where(and(eq(orders.id, order.id), eq(orders.tenantId, cfg.tenantId)));
        await dbUpdateFailedAttempt(params.db, cfg.tenantId, order.id, rzpOrderId, paymentEntity, nowIso);
        await recordOrderHistory(params.db, {
          tenantId: cfg.tenantId,
          orderId: order.id,
          changeType: "payment",
          fromStatus: order.paymentStatus,
          toStatus: "failed",
          actorType: "webhook",
          note:
            typeof paymentEntity?.error_description === "string"
              ? paymentEntity.error_description
              : "Payment failed.",
        });
        status = "processed";
        note = "Marked failed.";
      } else {
        note = "Ignored out-of-order failure event.";
      }
    } else if (
      (eventType === "refund.created" ||
        eventType === "refund.processed" ||
        eventType === "refund.failed") &&
      rzpRefundId
    ) {
      const refRows = await params.db
        .select()
        .from(refunds)
        .where(
          and(
            eq(refunds.tenantId, cfg.tenantId),
            eq(refunds.razorpayRefundId, rzpRefundId)
          )
        )
        .limit(1);
      const ref = refRows[0];
      if (ref) {
        const nextRefStatus =
          eventType === "refund.processed"
            ? "processed"
            : eventType === "refund.failed"
              ? "failed"
              : ref.status === "processed"
                ? "processed"
                : "created";

        await params.db
          .update(refunds)
          .set({
            status: nextRefStatus,
            processedAt: nextRefStatus === "processed" ? nowIso : ref.processedAt,
            updatedAt: nowIso,
          })
          .where(eq(refunds.id, ref.id));

        if (nextRefStatus === "processed") {
          await recomputeOrderRefundTotals(params.db, cfg.tenantId, ref.orderId, ref.paymentId, nowIso);
        }
        await recordOrderHistory(params.db, {
          tenantId: cfg.tenantId,
          orderId: ref.orderId,
          changeType: "refund",
          fromStatus: ref.status,
          toStatus: nextRefStatus,
          actorType: "webhook",
          note: `Refund ${rzpRefundId} ${nextRefStatus}.`,
        });
        status = "processed";
        note = `Refund ${nextRefStatus}.`;
      }
    }
  } catch (err) {
    status = "failed";
    note = err instanceof Error ? err.message.slice(0, 200) : "Webhook processing error.";
  }

  await params.db
    .update(paymentWebhookEvents)
    .set({ status, processingNote: note, processedAt: new Date().toISOString() })
    .where(
      and(
        eq(paymentWebhookEvents.tenantId, cfg.tenantId),
        eq(paymentWebhookEvents.eventId, eventId)
      )
    );

  return { status: 200, body: { ok: true, status, note } };
}

async function dbUpdateFailedAttempt(
  db: AppDatabase,
  tenantId: string,
  orderId: string,
  rzpOrderId: string,
  paymentEntity: Record<string, unknown> | null,
  nowIso: string
) {
  await db
    .update(paymentAttempts)
    .set({
      status: "failed",
      razorpayPaymentId: typeof paymentEntity?.id === "string" ? paymentEntity.id : null,
      errorCode: typeof paymentEntity?.error_code === "string" ? paymentEntity.error_code : null,
      errorDescription:
        typeof paymentEntity?.error_description === "string"
          ? paymentEntity.error_description.slice(0, 240)
          : null,
      updatedAt: nowIso,
    })
    .where(
      and(
        eq(paymentAttempts.tenantId, tenantId),
        eq(paymentAttempts.orderId, orderId),
        eq(paymentAttempts.razorpayOrderId, rzpOrderId)
      )
    );
}

export async function recomputeOrderRefundTotals(
  db: AppDatabase,
  tenantId: string,
  orderId: string,
  paymentId: string,
  nowIso = new Date().toISOString()
) {
  const allRefs = await db
    .select({ amountPaise: refunds.amountPaise, status: refunds.status })
    .from(refunds)
    .where(and(eq(refunds.tenantId, tenantId), eq(refunds.paymentId, paymentId)));

  const confirmedRefundedPaise = allRefs
    .filter((r) => r.status === "processed")
    .reduce((sum, r) => sum + r.amountPaise, 0);

  const payRows = await db
    .select({ amountPaise: payments.amountPaise })
    .from(payments)
    .where(and(eq(payments.id, paymentId), eq(payments.tenantId, tenantId)))
    .limit(1);
  const capturedPaise = payRows[0]?.amountPaise ?? 0;

  const nextPayStatus =
    confirmedRefundedPaise >= capturedPaise && capturedPaise > 0
      ? "refunded"
      : confirmedRefundedPaise > 0
        ? "partially_refunded"
        : "captured";

  await db
    .update(payments)
    .set({ refundedPaise: confirmedRefundedPaise, status: nextPayStatus, updatedAt: nowIso })
    .where(and(eq(payments.id, paymentId), eq(payments.tenantId, tenantId)));

  await db
    .update(orders)
    .set({ paymentStatus: nextPayStatus, updatedAt: nowIso })
    .where(and(eq(orders.id, orderId), eq(orders.tenantId, tenantId)));
}

export { gt };
