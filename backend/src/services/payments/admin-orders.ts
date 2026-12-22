import { and, desc, eq } from "drizzle-orm";
import {
  orderItems,
  orders,
  orderStatusHistory,
  payments,
  refunds,
} from "@/db/schema";
import { generateSecureToken } from "@/lib/auth/crypto";
import { requireStoreMember, type AuthGuardInput } from "@/lib/auth/guards";
import { recordAuditLog } from "@/lib/auth/session";
import {
  VALID_FULFILLMENT_TRANSITIONS,
  type OrderDetailView,
  type OrderFulfillmentStatus,
  type PaymentTransactionView,
  type RefundStatus,
  type SalesSummaryContract,
} from "@shared/contracts/payments";
import {
  isTenantPaymentEligible,
  loadTenantRazorpayCredentials,
  type PaymentServiceResult,
} from "./config";
import { mapOrderRowToSummary } from "./checkout";
import { getRazorpayClient, type RazorpayApiClient } from "./razorpay";
import {
  finalizeCapturedPayment,
  recomputeOrderRefundTotals,
  recordOrderHistory,
  releaseExpiredReservationsForTenant,
} from "./settlement";

export async function listAdminOrders(
  guardInput: AuthGuardInput,
  query: {
    search?: string;
    paymentStatus?: string;
    fulfillmentStatus?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: string;
    pageSize?: string;
  }
): Promise<PaymentServiceResult> {
  const member = await requireStoreMember(guardInput, "store:orders:read");
  if (!member.ok) return { status: member.status, body: { error: member.message, code: member.code } };

  await releaseExpiredReservationsForTenant(guardInput.db, member.tenant.id);

  const page = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(query.pageSize ?? "20", 10) || 20));
  const search = (query.search ?? "").trim().toLowerCase();
  const payFilter = (query.paymentStatus ?? "").trim().toLowerCase();
  const fulFilter = (query.fulfillmentStatus ?? "").trim().toLowerCase();
  const dateFrom = (query.dateFrom ?? "").trim();
  const dateTo = (query.dateTo ?? "").trim();

  const allOrders = await guardInput.db
    .select()
    .from(orders)
    .where(eq(orders.tenantId, member.tenant.id))
    .orderBy(desc(orders.createdAt));

  const filtered = allOrders.filter((o) => {
    if (payFilter && (o.paymentStatus || "pending") !== payFilter) return false;
    if (fulFilter && (o.fulfillmentStatus || "pending_confirmation") !== fulFilter) return false;
    if (dateFrom && o.createdAt < dateFrom) return false;
    if (dateTo && o.createdAt.slice(0, 10) > dateTo) return false;
    if (search) {
      const hay = `${o.orderNumber} ${o.customerNameSnapshot} ${o.customerEmailSnapshot} ${o.razorpayPaymentId ?? ""} ${o.razorpayOrderId ?? ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const items = [];
  for (const ord of slice) {
    const oItems = await guardInput.db
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.orderId, ord.id), eq(orderItems.tenantId, member.tenant.id)));
    items.push(mapOrderRowToSummary(ord, oItems));
  }

  return {
    status: 200,
    body: {
      ok: true,
      items,
      pagination: { page: safePage, pageSize, total, totalPages },
    },
  };
}

export async function getAdminOrderById(
  guardInput: AuthGuardInput,
  orderId: string
): Promise<PaymentServiceResult> {
  const member = await requireStoreMember(guardInput, "store:orders:read");
  if (!member.ok) return { status: member.status, body: { error: member.message, code: member.code } };

  const rows = await guardInput.db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.tenantId, member.tenant.id)))
    .limit(1);
  if (!rows[0]) return { status: 404, body: { error: "Order not found.", code: "ORDER_NOT_FOUND" } };

  const [oItems, hist, refRows] = await Promise.all([
    guardInput.db
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.orderId, orderId), eq(orderItems.tenantId, member.tenant.id))),
    guardInput.db
      .select()
      .from(orderStatusHistory)
      .where(and(eq(orderStatusHistory.orderId, orderId), eq(orderStatusHistory.tenantId, member.tenant.id)))
      .orderBy(desc(orderStatusHistory.createdAt)),
    guardInput.db
      .select()
      .from(refunds)
      .where(and(eq(refunds.orderId, orderId), eq(refunds.tenantId, member.tenant.id))),
  ]);

  const detail: OrderDetailView = {
    ...mapOrderRowToSummary(rows[0], oItems),
    history: hist.map((h) => ({
      id: h.id,
      changeType: h.changeType as OrderDetailView["history"][number]["changeType"],
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      actorType: h.actorType as OrderDetailView["history"][number]["actorType"],
      note: h.note,
      createdAt: h.createdAt,
    })),
    refunds: refRows.map((r) => ({
      id: r.id,
      orderId: r.orderId,
      paymentId: r.paymentId,
      razorpayPaymentId: r.razorpayPaymentId,
      razorpayRefundId: r.razorpayRefundId,
      amountPaise: r.amountPaise,
      currency: r.currency,
      status: r.status as RefundStatus,
      reason: r.reason,
      processedAt: r.processedAt,
      createdAt: r.createdAt,
    })),
  };

  return { status: 200, body: { ok: true, order: detail } };
}

export async function updateAdminOrderFulfillment(
  guardInput: AuthGuardInput,
  orderId: string,
  payload: Record<string, unknown>
): Promise<PaymentServiceResult> {
  const member = await requireStoreMember(guardInput, "store:orders:write");
  if (!member.ok) return { status: member.status, body: { error: member.message, code: member.code } };

  // Explicitly forbid manual override of Razorpay payment status!
  if ("paymentStatus" in payload || "paid" in payload) {
    return {
      status: 400,
      body: {
        error: "Razorpay payment status cannot be modified manually.",
        code: "PAYMENT_STATUS_READONLY",
      },
    };
  }

  const nextStatus = payload.fulfillmentStatus as OrderFulfillmentStatus;
  if (!nextStatus || !(nextStatus in VALID_FULFILLMENT_TRANSITIONS)) {
    return { status: 400, body: { error: "Invalid fulfillment status.", code: "INVALID_STATUS" } };
  }

  const rows = await guardInput.db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.tenantId, member.tenant.id)))
    .limit(1);
  const order = rows[0];
  if (!order) return { status: 404, body: { error: "Order not found.", code: "ORDER_NOT_FOUND" } };

  const curStatus = (order.fulfillmentStatus || "pending_confirmation") as OrderFulfillmentStatus;
  const allowed = VALID_FULFILLMENT_TRANSITIONS[curStatus] ?? [];
  if (!allowed.includes(nextStatus)) {
    return {
      status: 409,
      body: {
        error: `Cannot transition order fulfillment from "${curStatus}" to "${nextStatus}".`,
        code: "INVALID_TRANSITION",
      },
    };
  }

  const nowIso = new Date().toISOString();
  const note = typeof payload.note === "string" ? payload.note.trim().slice(0, 300) : "";

  await guardInput.db
    .update(orders)
    .set({
      fulfillmentStatus: nextStatus,
      status: nextStatus === "cancelled" ? "cancelled" : nextStatus === "delivered" ? "delivered" : nextStatus === "shipped" ? "shipped" : "confirmed",
      cancelledAt: nextStatus === "cancelled" ? nowIso : order.cancelledAt,
      updatedAt: nowIso,
    })
    .where(and(eq(orders.id, orderId), eq(orders.tenantId, member.tenant.id)));

  await recordOrderHistory(guardInput.db, {
    tenantId: member.tenant.id,
    orderId,
    changeType: "fulfillment",
    fromStatus: curStatus,
    toStatus: nextStatus,
    actorType: "store_admin",
    actorId: member.user.id,
    note: note || `Fulfillment updated to ${nextStatus}.`,
  });

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "order.fulfillment_updated",
    targetType: "order",
    targetId: orderId,
    host: member.trustedHostname,
    metadata: { from: curStatus, to: nextStatus },
  });

  return getAdminOrderById(guardInput, orderId);
}

/**
 * Reconciles an order's payment directly against Razorpay's authoritative Orders/Payments API.
 */
export async function reconcileAdminOrder(
  guardInput: AuthGuardInput,
  orderId: string,
  options?: { client?: RazorpayApiClient; encryptionKey?: string }
): Promise<PaymentServiceResult> {
  const member = await requireStoreMember(guardInput, "store:orders:write");
  if (!member.ok) return { status: member.status, body: { error: member.message, code: member.code } };

  const rows = await guardInput.db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.tenantId, member.tenant.id)))
    .limit(1);
  const order = rows[0];
  if (!order) return { status: 404, body: { error: "Order not found.", code: "ORDER_NOT_FOUND" } };
  if (!order.razorpayOrderId) {
    return { status: 400, body: { error: "Order has no associated Razorpay order ID.", code: "NO_GATEWAY_ORDER" } };
  }

  const gateway = await loadTenantRazorpayCredentials(guardInput.db, member.tenant.id, {
    requireEnabled: false,
    encryptionKey: options?.encryptionKey,
  });
  if (!gateway.ok) return { status: gateway.status, body: { error: gateway.error, code: gateway.code } };

  const client = getRazorpayClient(options?.client);
  const rzpPayments = await client.fetchOrderPayments(gateway.creds, order.razorpayOrderId);
  const captured = rzpPayments.find((p) => p.status === "captured");

  if (captured) {
    const finalized = await finalizeCapturedPayment(guardInput.db, {
      tenantId: member.tenant.id,
      orderId: order.id,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: captured.id,
      amountPaise: Math.round(captured.amount),
      currency: captured.currency,
      method: captured.method ?? null,
      signatureVerified: true,
      actorType: "system",
      actorId: member.user.id,
    });
    if (!finalized.ok) {
      return { status: 400, body: { error: finalized.error, code: finalized.code } };
    }
  } else {
    await recordOrderHistory(guardInput.db, {
      tenantId: member.tenant.id,
      orderId: order.id,
      changeType: "reconciliation",
      fromStatus: order.paymentStatus,
      toStatus: order.paymentStatus,
      actorType: "store_admin",
      actorId: member.user.id,
      note: `Reconciliation checked Razorpay (${rzpPayments.length} payment attempt(s), none captured).`,
    });
  }

  return getAdminOrderById(guardInput, orderId);
}

export async function listAdminPayments(
  guardInput: AuthGuardInput
): Promise<PaymentServiceResult> {
  const member = await requireStoreMember(guardInput, "store:orders:read");
  if (!member.ok) return { status: member.status, body: { error: member.message, code: member.code } };

  const payRows = await guardInput.db
    .select()
    .from(payments)
    .where(and(eq(payments.tenantId, member.tenant.id), eq(payments.paymentType, "order_checkout")))
    .orderBy(desc(payments.createdAt));

  const orderRows = await guardInput.db
    .select({ id: orders.id, orderNumber: orders.orderNumber, customerName: orders.customerNameSnapshot })
    .from(orders)
    .where(eq(orders.tenantId, member.tenant.id));
  const orderMap = new Map(orderRows.map((o) => [o.id, o]));

  const refRows = await guardInput.db
    .select()
    .from(refunds)
    .where(eq(refunds.tenantId, member.tenant.id))
    .orderBy(desc(refunds.createdAt));

  const items: PaymentTransactionView[] = payRows.map((p) => {
    const o = p.orderId ? orderMap.get(p.orderId) : undefined;
    const pRefs = refRows.filter((r) => r.paymentId === p.id);
    const reservedOrDone = pRefs
      .filter((r) => r.status === "processed" || r.status === "created")
      .reduce((s, r) => s + r.amountPaise, 0);
    const amountPaise = p.amountPaise || p.amountInr * 100;
    return {
      id: p.id,
      orderId: p.orderId ?? "",
      orderNumber: o?.orderNumber ?? "—",
      customerName: o?.customerName ?? "—",
      razorpayOrderId: p.razorpayOrderId ?? null,
      razorpayPaymentId: p.razorpayPaymentId ?? p.providerPaymentId ?? null,
      amountPaise,
      refundedPaise: p.refundedPaise ?? 0,
      refundablePaise: Math.max(0, amountPaise - reservedOrDone),
      currency: p.currency || "INR",
      status: p.status,
      method: p.method ?? null,
      failureCode: p.failureCode ?? null,
      failureDescription: p.failureDescription ?? null,
      signatureVerified: Boolean(p.razorpaySignatureVerified),
      capturedAt: p.capturedAt ?? null,
      createdAt: p.createdAt,
      refunds: pRefs.map((r) => ({
        id: r.id,
        orderId: r.orderId,
        paymentId: r.paymentId,
        razorpayPaymentId: r.razorpayPaymentId,
        razorpayRefundId: r.razorpayRefundId,
        amountPaise: r.amountPaise,
        currency: r.currency,
        status: r.status as RefundStatus,
        reason: r.reason,
        processedAt: r.processedAt,
        createdAt: r.createdAt,
      })),
    };
  });

  return { status: 200, body: { ok: true, items } };
}

/**
 * Issues a full or partial refund through the respective tenant's Razorpay account.
 * - Never auto-restocks refunded products.
 * - Prevents duplicate refunds via idempotency key.
 * - Only marks order `refunded`/`partially_refunded` when Razorpay confirms `processed`.
 */
export async function issueAdminRefund(
  guardInput: AuthGuardInput,
  paymentId: string,
  payload: Record<string, unknown>,
  options?: { client?: RazorpayApiClient; encryptionKey?: string }
): Promise<PaymentServiceResult> {
  const member = await requireStoreMember(guardInput, "store:orders:write");
  if (!member.ok) return { status: member.status, body: { error: member.message, code: member.code } };

  if (member.membership.roleId !== "store_owner" && member.membership.roleId !== "store_manager") {
    return { status: 403, body: { error: "Only Store Owner or Manager may issue refunds.", code: "FORBIDDEN" } };
  }
  const eligible = await isTenantPaymentEligible(guardInput.db, member.tenant.packageId);
  if (!eligible) {
    return { status: 403, body: { error: "Refunds require the Premium package.", code: "FEATURE_NOT_ENABLED" } };
  }
  if (payload.confirmed !== true) {
    return { status: 400, body: { error: "Explicit refund confirmation is required.", code: "CONFIRMATION_REQUIRED" } };
  }

  const payRows = await guardInput.db
    .select()
    .from(payments)
    .where(and(eq(payments.id, paymentId), eq(payments.tenantId, member.tenant.id)))
    .limit(1);
  const pay = payRows[0];
  if (!pay || !pay.orderId || !pay.razorpayPaymentId) {
    return { status: 404, body: { error: "Captured Razorpay payment not found.", code: "PAYMENT_NOT_FOUND" } };
  }
  if (pay.status !== "captured" && pay.status !== "partially_refunded") {
    return { status: 409, body: { error: "Only captured payments can be refunded.", code: "PAYMENT_NOT_REFUNDABLE" } };
  }

  const idempotencyKey =
    typeof payload.idempotencyKey === "string" && payload.idempotencyKey.trim()
      ? payload.idempotencyKey.trim().slice(0, 120)
      : `ref_${generateSecureToken(12)}`;

  const dupRef = await guardInput.db
    .select()
    .from(refunds)
    .where(and(eq(refunds.tenantId, member.tenant.id), eq(refunds.idempotencyKey, idempotencyKey)))
    .limit(1);
  if (dupRef[0]) {
    return { status: 200, body: { ok: true, duplicate: true, refund: dupRef[0] } };
  }

  const existingRefs = await guardInput.db
    .select()
    .from(refunds)
    .where(and(eq(refunds.tenantId, member.tenant.id), eq(refunds.paymentId, pay.id)));
  const alreadyCommitted = existingRefs
    .filter((r) => r.status === "created" || r.status === "processed")
    .reduce((s, r) => s + r.amountPaise, 0);

  const totalPaise = pay.amountPaise || pay.amountInr * 100;
  const maxRefundable = Math.max(0, totalPaise - alreadyCommitted);
  const requestedPaise =
    typeof payload.amountPaise === "number"
      ? Math.round(payload.amountPaise)
      : maxRefundable;

  if (!Number.isFinite(requestedPaise) || requestedPaise <= 0) {
    return { status: 400, body: { error: "Refund amount must be positive.", code: "INVALID_AMOUNT" } };
  }
  if (requestedPaise > maxRefundable) {
    return {
      status: 409,
      body: {
        error: `Refund amount exceeds refundable balance (${maxRefundable} paise remaining).`,
        code: "EXCEEDS_REFUNDABLE",
      },
    };
  }

  const gateway = await loadTenantRazorpayCredentials(guardInput.db, member.tenant.id, {
    requireEnabled: false,
    encryptionKey: options?.encryptionKey,
  });
  if (!gateway.ok) return { status: gateway.status, body: { error: gateway.error, code: gateway.code } };

  const reason = typeof payload.reason === "string" ? payload.reason.trim().slice(0, 240) : "";
  const client = getRazorpayClient(options?.client);
  let rzpRefund;
  try {
    rzpRefund = await client.createRefund(gateway.creds, {
      paymentId: pay.razorpayPaymentId,
      amountPaise: requestedPaise,
      notes: { reason, orderId: pay.orderId },
    });
  } catch (err) {
    return {
      status: 502,
      body: {
        error: err instanceof Error ? err.message : "Razorpay refund request failed.",
        code: "GATEWAY_REFUND_FAILED",
      },
    };
  }

  const nowIso = new Date().toISOString();
  const refundStatus: RefundStatus =
    rzpRefund.status === "processed"
      ? "processed"
      : rzpRefund.status === "failed"
        ? "failed"
        : "created";

  const refundId = `ref_${generateSecureToken(12)}`;
  await guardInput.db.insert(refunds).values({
    id: refundId,
    tenantId: member.tenant.id,
    orderId: pay.orderId,
    paymentId: pay.id,
    razorpayPaymentId: pay.razorpayPaymentId,
    razorpayRefundId: rzpRefund.id,
    amountPaise: requestedPaise,
    currency: pay.currency || "INR",
    status: refundStatus,
    reason,
    idempotencyKey,
    initiatedByUserId: member.user.id,
    processedAt: refundStatus === "processed" ? nowIso : null,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  if (refundStatus === "processed") {
    await recomputeOrderRefundTotals(guardInput.db, member.tenant.id, pay.orderId, pay.id, nowIso);
  }

  await recordOrderHistory(guardInput.db, {
    tenantId: member.tenant.id,
    orderId: pay.orderId,
    changeType: "refund",
    fromStatus: pay.status,
    toStatus: refundStatus === "processed" ? "refund_processed" : `refund_${refundStatus}`,
    actorType: "store_admin",
    actorId: member.user.id,
    note: `Refund ${rzpRefund.id} (${requestedPaise} paise) ${refundStatus}. ${reason}`.trim(),
  });

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "payment.refund_requested",
    targetType: "refund",
    targetId: refundId,
    host: member.trustedHostname,
    metadata: { amountPaise: requestedPaise, status: refundStatus },
  });

  return {
    status: 201,
    body: {
      ok: true,
      refund: {
        id: refundId,
        orderId: pay.orderId,
        paymentId: pay.id,
        razorpayPaymentId: pay.razorpayPaymentId,
        razorpayRefundId: rzpRefund.id,
        amountPaise: requestedPaise,
        currency: pay.currency || "INR",
        status: refundStatus,
        reason,
        processedAt: refundStatus === "processed" ? nowIso : null,
        createdAt: nowIso,
      },
    },
  };
}

/**
 * Real DB sales aggregates — NEVER presents captured totals as bank settlements
 * and NEVER invents fees or tax figures.
 */
export async function getAdminSalesSummary(
  guardInput: AuthGuardInput
): Promise<PaymentServiceResult> {
  const member = await requireStoreMember(guardInput, "store:orders:read");
  if (!member.ok) return { status: member.status, body: { error: member.message, code: member.code } };

  const [orderRows, payRows, refRows] = await Promise.all([
    guardInput.db.select().from(orders).where(eq(orders.tenantId, member.tenant.id)),
    guardInput.db
      .select()
      .from(payments)
      .where(and(eq(payments.tenantId, member.tenant.id), eq(payments.paymentType, "order_checkout"))),
    guardInput.db
      .select()
      .from(refunds)
      .where(and(eq(refunds.tenantId, member.tenant.id), eq(refunds.status, "processed"))),
  ]);

  const paidStatuses = new Set(["captured", "partially_refunded", "refunded", "reconciliation_required"]);
  const capturedTotalPaise = payRows
    .filter((p) => p.status === "captured" || p.status === "partially_refunded" || p.status === "refunded")
    .reduce((s, p) => s + (p.amountPaise || p.amountInr * 100), 0);
  const confirmedRefundsPaise = refRows.reduce((s, r) => s + r.amountPaise, 0);

  const summary: SalesSummaryContract = {
    totalOrders: orderRows.length,
    paidOrders: orderRows.filter((o) => paidStatuses.has(o.paymentStatus)).length,
    pendingPayments: orderRows.filter(
      (o) => o.paymentStatus === "pending" || o.paymentStatus === "authorized"
    ).length,
    failedPayments: orderRows.filter((o) => o.paymentStatus === "failed").length,
    capturedTotalPaise,
    confirmedRefundsPaise,
    netCapturedPaise: Math.max(0, capturedTotalPaise - confirmedRefundsPaise),
    disclaimer:
      "Captured payment totals reflect verified Razorpay charges before gateway fees and are not bank settlement amounts.",
  };

  return { status: 200, body: { ok: true, summary } };
}
