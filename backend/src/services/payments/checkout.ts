import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  categories,
  customers,
  customerSessions,
  inventory,
  inventoryReservations,
  orderItems,
  orders,
  orderStatusHistory,
  paymentAttempts,
  productImages,
  products,
  refunds,
  subscriptions,
  tenants,
} from "@/db/schema";
import {
  extractCustomerSessionTokenFromHeaders,
  isSecureRequestUrl,
} from "@/lib/auth/cookies";
import { generateSecureToken, sha256Base64Url } from "@/lib/auth/crypto";
import {
  validateDeliveryAddress,
  type DeliveryAddressSnapshot,
  type OrderDetailView,
  type OrderFulfillmentStatus,
  type OrderItemSnapshot,
  type OrderPaymentStatus,
  type OrderSummaryView,
  type RefundStatus,
} from "@shared/contracts/payments";
import {
  isTenantPaymentEligible,
  loadTenantRazorpayCredentials,
  type PaymentServiceResult,
} from "./config";
import {
  getRazorpayClient,
  verifyRazorpayPaymentSignature,
  type RazorpayApiClient,
} from "./razorpay";
import {
  finalizeCapturedPayment,
  recordOrderHistory,
  releaseExpiredReservationsForTenant,
  releaseOrderReservations,
  RESERVATION_TTL_MINUTES,
} from "./settlement";

const GUEST_TOKEN_TTL_HOURS = 72;

export interface CheckoutDeps {
  db: AppDatabase;
  requestUrl: string;
  headers: Headers;
  razorpayClient?: RazorpayApiClient;
  encryptionKey?: string;
  nowMs?: number;
}

interface RawCheckoutItem {
  productId: string;
  variantId?: string;
  variantSku?: string;
  size?: string;
  colorName?: string;
  quantity: number;
}

interface ResolvedLine {
  productId: string;
  productName: string;
  productSku: string;
  variantId: string;
  variantSku: string;
  colorName: string;
  size: string;
  imageUrl: string;
  quantity: number;
  unitPricePaise: number;
  originalPricePaise: number | null;
  lineTotalPaise: number;
  availableQuantity: number;
}

async function resolveOptionalCustomerSession(deps: CheckoutDeps, tenantId: string) {
  const isSecure = isSecureRequestUrl(deps.requestUrl);
  const rawToken = extractCustomerSessionTokenFromHeaders(deps.headers, isSecure);
  if (!rawToken) return null;
  const tokenHash = await sha256Base64Url(rawToken);
  const nowIso = new Date(deps.nowMs ?? Date.now()).toISOString();
  const rows = await deps.db
    .select({ customer: customers })
    .from(customerSessions)
    .innerJoin(customers, eq(customerSessions.customerId, customers.id))
    .where(
      and(
        eq(customerSessions.tokenHash, tokenHash),
        eq(customerSessions.tenantId, tenantId),
        eq(customers.tenantId, tenantId),
        isNull(customerSessions.revokedAt),
        gt(customerSessions.expiresAt, nowIso),
        eq(customers.accountStatus, "active")
      )
    )
    .limit(1);
  return rows[0]?.customer ?? null;
}

async function resolveCheckoutTenant(deps: CheckoutDeps, tenantSlug: string) {
  const slug = tenantSlug.trim().toLowerCase();
  const rows = await deps.db.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
  const tenant = rows[0];
  if (!tenant) {
    return {
      ok: false as const,
      res: { status: 404, body: { error: "Storefront not found.", code: "TENANT_NOT_FOUND" } },
    };
  }
  if (tenant.status !== "active") {
    return {
      ok: false as const,
      res: { status: 403, body: { error: "Storefront is currently suspended.", code: "TENANT_INACTIVE" } },
    };
  }
  const subRows = await deps.db
    .select({ status: subscriptions.status })
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, tenant.id))
    .limit(1);
  if (subRows[0]?.status === "cancelled") {
    return {
      ok: false as const,
      res: { status: 403, body: { error: "Storefront subscription is inactive.", code: "SUBSCRIPTION_CANCELLED" } },
    };
  }
  if (tenant.businessMode === "catalogue_only") {
    return {
      ok: false as const,
      res: { status: 403, body: { error: "Online checkout is unavailable in catalogue-only mode.", code: "MODE_RESTRICTED" } },
    };
  }
  const eligible = await isTenantPaymentEligible(deps.db, tenant.packageId);
  if (!eligible) {
    return {
      ok: false as const,
      res: {
        status: 403,
        body: {
          error: "Online payment checkout is not included in this store's package.",
          code: "FEATURE_NOT_ENABLED",
        },
      },
    };
  }
  return { ok: true as const, tenant };
}

function parseRawItems(raw: unknown): RawCheckoutItem[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 50) return null;
  const out: RawCheckoutItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") return null;
    const rec = entry as Record<string, unknown>;
    const productId = typeof rec.productId === "string" ? rec.productId.trim() : "";
    const qty = Math.round(Number(rec.quantity));
    if (!productId || !Number.isFinite(qty) || qty < 1 || qty > 50) return null;
    out.push({
      productId,
      variantId: typeof rec.variantId === "string" ? rec.variantId.trim() : undefined,
      variantSku: typeof rec.variantSku === "string" ? rec.variantSku.trim() : undefined,
      size: typeof rec.size === "string" ? rec.size.trim() : undefined,
      colorName: typeof rec.colorName === "string" ? rec.colorName.trim() : undefined,
      quantity: qty,
    });
  }
  return out;
}

async function resolveValidatedLines(
  db: AppDatabase,
  tenantId: string,
  rawItems: RawCheckoutItem[]
): Promise<{ ok: true; lines: ResolvedLine[] } | { ok: false; code: string; error: string }> {
  // Merge duplicate requested variant lines to prevent split-line oversell tricks
  const mergedLines: ResolvedLine[] = [];
  const lineIndexByVariant = new Map<string, number>();

  for (const reqItem of rawItems) {
    const prodRows = await db
      .select({ product: products, categoryActive: categories.isActive })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(
        and(
          eq(products.id, reqItem.productId),
          eq(products.tenantId, tenantId),
          eq(products.isActive, true)
        )
      )
      .limit(1);

    const pRow = prodRows[0];
    if (!pRow || !pRow.categoryActive) {
      return {
        ok: false,
        code: "PRODUCT_UNAVAILABLE",
        error: "One or more selected products are no longer available.",
      };
    }

    const invRows = await db
      .select()
      .from(inventory)
      .where(
        and(
          eq(inventory.productId, pRow.product.id),
          eq(inventory.tenantId, tenantId),
          eq(inventory.isActive, true)
        )
      );

    let matched = reqItem.variantId
      ? invRows.find((r) => r.id === reqItem.variantId)
      : undefined;
    if (!matched && reqItem.variantSku) {
      const skuUpper = reqItem.variantSku.toUpperCase();
      matched = invRows.find((r) => r.sku.toUpperCase() === skuUpper);
    }
    if (!matched && (reqItem.size || reqItem.colorName)) {
      const sz = (reqItem.size ?? "").toLowerCase();
      const clr = (reqItem.colorName ?? "").toLowerCase();
      matched = invRows.find(
        (r) =>
          (!sz || r.size.toLowerCase() === sz) &&
          (!clr || r.colorName.toLowerCase() === clr)
      );
    }
    if (!matched && invRows.length === 1 && !reqItem.variantId && !reqItem.variantSku) {
      matched = invRows[0];
    }

    if (!matched) {
      return {
        ok: false,
        code: "VARIANT_UNAVAILABLE",
        error: `Selected variant for "${pRow.product.name}" is unavailable.`,
      };
    }

    const available = Math.max(0, matched.quantity - matched.reservedQuantity);
    const effectivePriceInr =
      typeof matched.priceOverrideInr === "number" && matched.priceOverrideInr > 0
        ? matched.priceOverrideInr
        : pRow.product.priceInr;
    const effectiveOrigInr =
      typeof matched.originalPriceOverrideInr === "number" && matched.originalPriceOverrideInr > 0
        ? matched.originalPriceOverrideInr
        : pRow.product.originalPriceInr;

    if (!Number.isFinite(effectivePriceInr) || effectivePriceInr <= 0) {
      return { ok: false, code: "INVALID_PRICE", error: `Invalid price for "${pRow.product.name}".` };
    }

    const existingIdx = lineIndexByVariant.get(matched.id);
    if (existingIdx !== undefined) {
      const cur = mergedLines[existingIdx]!;
      const nextQty = cur.quantity + reqItem.quantity;
      if (nextQty > available) {
        return {
          ok: false,
          code: "INSUFFICIENT_STOCK",
          error: `Only ${available} unit(s) available for "${pRow.product.name}" (${matched.size} · ${matched.colorName}).`,
        };
      }
      cur.quantity = nextQty;
      cur.lineTotalPaise = cur.unitPricePaise * nextQty;
      continue;
    }

    if (reqItem.quantity > available) {
      return {
        ok: false,
        code: "INSUFFICIENT_STOCK",
        error: `Only ${available} unit(s) available for "${pRow.product.name}" (${matched.size} · ${matched.colorName}).`,
      };
    }

    // Best colour-matched image snapshot
    const imgs = await db
      .select()
      .from(productImages)
      .where(and(eq(productImages.productId, pRow.product.id), eq(productImages.tenantId, tenantId)));
    const sorted = [...imgs].sort((a, b) => a.sortOrder - b.sortOrder);
    const clrLower = matched.colorName.toLowerCase();
    const imgMatch =
      sorted.find((i) => i.colorName && i.colorName.toLowerCase() === clrLower) ??
      sorted.find((i) => !i.colorId && !i.colorName) ??
      sorted[0];

    const unitPricePaise = Math.round(effectivePriceInr * 100);
    lineIndexByVariant.set(matched.id, mergedLines.length);
    mergedLines.push({
      productId: pRow.product.id,
      productName: pRow.product.name,
      productSku: pRow.product.code,
      variantId: matched.id,
      variantSku: matched.sku,
      colorName: matched.colorName,
      size: matched.size,
      imageUrl: imgMatch?.url ?? "",
      quantity: reqItem.quantity,
      unitPricePaise,
      originalPricePaise:
        typeof effectiveOrigInr === "number" && effectiveOrigInr > 0
          ? Math.round(effectiveOrigInr * 100)
          : null,
      lineTotalPaise: unitPricePaise * reqItem.quantity,
      availableQuantity: available,
    });
  }

  return { ok: true, lines: mergedLines };
}

function buildOrderNumber(): string {
  const now = new Date();
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const rand = generateSecureToken(4).toUpperCase().replace(/[^A-Z0-9]/g, "X").slice(0, 6);
  return `ORD-${ym}-${rand}`;
}

export function mapOrderRowToSummary(
  order: typeof orders.$inferSelect,
  items: Array<typeof orderItems.$inferSelect>
): OrderSummaryView {
  let shippingAddress: DeliveryAddressSnapshot = {
    fullName: order.customerNameSnapshot,
    email: order.customerEmailSnapshot,
    mobile: order.customerMobileSnapshot,
    addressLine1: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
  };
  try {
    const parsed = JSON.parse(order.shippingAddressJson || "{}") as Partial<DeliveryAddressSnapshot>;
    shippingAddress = { ...shippingAddress, ...parsed };
  } catch {
    // keep fallback
  }
  const mappedItems: OrderItemSnapshot[] = items.map((it) => ({
    id: it.id,
    productId: it.productId,
    productName: it.productNameSnapshot,
    productSku: it.productSkuSnapshot,
    variantId: it.variantId ?? null,
    variantSku: it.variantSkuSnapshot,
    colorName: it.colorName,
    size: it.size,
    quantity: it.quantity,
    unitPricePaise: it.unitPricePaise || it.unitPriceInr * 100,
    originalPricePaise: it.originalPricePaise ?? null,
    lineTotalPaise: it.lineTotalPaise || it.unitPriceInr * it.quantity * 100,
    imageUrl: it.imageUrlSnapshot,
  }));

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerNameSnapshot || shippingAddress.fullName,
    customerEmail: order.customerEmailSnapshot || shippingAddress.email,
    customerMobile: order.customerMobileSnapshot || shippingAddress.mobile,
    isGuest: Boolean(order.isGuest),
    currency: order.currency || "INR",
    subtotalPaise: order.subtotalPaise || order.subtotalInr * 100,
    discountPaise: order.discountPaise || order.discountInr * 100,
    shippingPaise: order.shippingPaise || 0,
    taxPaise: order.taxPaise || 0,
    totalPaise: order.totalPaise || order.totalInr * 100,
    paymentStatus: (order.paymentStatus || "pending") as OrderPaymentStatus,
    fulfillmentStatus: (order.fulfillmentStatus || "pending_confirmation") as OrderFulfillmentStatus,
    razorpayOrderId: order.razorpayOrderId ?? null,
    razorpayPaymentId: order.razorpayPaymentId ?? null,
    itemCount: mappedItems.reduce((s, i) => s + i.quantity, 0),
    items: mappedItems,
    shippingAddress,
    paidAt: order.paidAt ?? null,
    cancelledAt: order.cancelledAt ?? null,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt ?? order.createdAt,
  };
}

// ---------------------------------------------------------------------------
// 1. POST /api/v1/storefront/:tenant/checkout/quote
// ---------------------------------------------------------------------------
export async function getCheckoutQuote(
  deps: CheckoutDeps,
  tenantSlug: string,
  payload: Record<string, unknown>
): Promise<PaymentServiceResult> {
  const ten = await resolveCheckoutTenant(deps, tenantSlug);
  if (!ten.ok) return ten.res;

  const gateway = await loadTenantRazorpayCredentials(deps.db, ten.tenant.id, {
    encryptionKey: deps.encryptionKey,
  });
  if (!gateway.ok) {
    return { status: gateway.status, body: { error: gateway.error, code: gateway.code } };
  }

  const rawItems = parseRawItems(payload.items);
  if (!rawItems) {
    return { status: 400, body: { error: "Valid cart items are required.", code: "INVALID_ITEMS" } };
  }

  await releaseExpiredReservationsForTenant(deps.db, ten.tenant.id);
  const resolved = await resolveValidatedLines(deps.db, ten.tenant.id, rawItems);
  if (!resolved.ok) {
    return { status: 409, body: { error: resolved.error, code: resolved.code } };
  }

  const subtotalPaise = resolved.lines.reduce((s, l) => s + l.lineTotalPaise, 0);
  // Zero invented taxes, shipping fees, or discounts — transparent server calculation only
  const discountPaise = 0;
  const shippingPaise = 0;
  const taxPaise = 0;
  const totalPaise = subtotalPaise - discountPaise + shippingPaise + taxPaise;

  return {
    status: 200,
    body: {
      ok: true,
      currency: "INR",
      keyId: gateway.creds.keyId,
      mode: gateway.config.mode === "live" ? "live" : "test",
      items: resolved.lines,
      subtotalPaise,
      discountPaise,
      shippingPaise,
      taxPaise,
      totalPaise,
    },
  };
}

// ---------------------------------------------------------------------------
// 2. POST /api/v1/storefront/:tenant/checkout/orders
// ---------------------------------------------------------------------------
export async function createCheckoutOrder(
  deps: CheckoutDeps,
  tenantSlug: string,
  payload: Record<string, unknown>
): Promise<PaymentServiceResult> {
  const ten = await resolveCheckoutTenant(deps, tenantSlug);
  if (!ten.ok) return ten.res;

  const gateway = await loadTenantRazorpayCredentials(deps.db, ten.tenant.id, {
    encryptionKey: deps.encryptionKey,
  });
  if (!gateway.ok) {
    return { status: gateway.status, body: { error: gateway.error, code: gateway.code } };
  }

  const idempotencyKeyRaw =
    typeof payload.idempotencyKey === "string"
      ? payload.idempotencyKey.trim()
      : (deps.headers.get("x-idempotency-key") ?? "").trim();
  const idempotencyKey = idempotencyKeyRaw ? idempotencyKeyRaw.slice(0, 128) : null;

  // Return existing order cleanly for duplicate clicks / retries with same idempotencyKey
  if (idempotencyKey) {
    const dupRows = await deps.db
      .select()
      .from(orders)
      .where(
        and(eq(orders.tenantId, ten.tenant.id), eq(orders.idempotencyKey, idempotencyKey))
      )
      .limit(1);
    const dup = dupRows[0];
    if (dup) {
      const dupItems = await deps.db
        .select()
        .from(orderItems)
        .where(and(eq(orderItems.orderId, dup.id), eq(orderItems.tenantId, ten.tenant.id)));
      return {
        status: 200,
        body: {
          ok: true,
          idempotentReplay: true,
          order: mapOrderRowToSummary(dup, dupItems),
          razorpay: {
            keyId: gateway.creds.keyId,
            orderId: dup.razorpayOrderId,
            amountPaise: dup.totalPaise,
            currency: dup.currency,
          },
        },
      };
    }
  }

  const rawItems = parseRawItems(payload.items);
  if (!rawItems) {
    return { status: 400, body: { error: "Valid cart items are required.", code: "INVALID_ITEMS" } };
  }

  const authCustomer = await resolveOptionalCustomerSession(deps, ten.tenant.id);
  const rawAddr = (payload.shippingAddress ?? {}) as Record<string, unknown>;
  const addrValidation = validateDeliveryAddress({
    fullName:
      typeof rawAddr.fullName === "string" ? rawAddr.fullName : authCustomer?.fullName ?? "",
    email: typeof rawAddr.email === "string" ? rawAddr.email : authCustomer?.email ?? "",
    mobile: typeof rawAddr.mobile === "string" ? rawAddr.mobile : authCustomer?.phone ?? "",
    addressLine1: typeof rawAddr.addressLine1 === "string" ? rawAddr.addressLine1 : "",
    addressLine2: typeof rawAddr.addressLine2 === "string" ? rawAddr.addressLine2 : "",
    city: typeof rawAddr.city === "string" ? rawAddr.city : "",
    state: typeof rawAddr.state === "string" ? rawAddr.state : "",
    postalCode: typeof rawAddr.postalCode === "string" ? rawAddr.postalCode : "",
    country: typeof rawAddr.country === "string" ? rawAddr.country : "India",
  });
  if (!addrValidation.ok) {
    return {
      status: 400,
      body: {
        error: Object.values(addrValidation.fieldErrors)[0] ?? "Invalid delivery address.",
        code: "VALIDATION_ERROR",
        fieldErrors: addrValidation.fieldErrors,
      },
    };
  }
  const address = addrValidation.address;

  const nowMs = deps.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  await releaseExpiredReservationsForTenant(deps.db, ten.tenant.id, nowIso);

  const resolved = await resolveValidatedLines(deps.db, ten.tenant.id, rawItems);
  if (!resolved.ok) {
    return { status: 409, body: { error: resolved.error, code: resolved.code } };
  }

  // Ensure a tenant-scoped customer record exists (never alters registered customer auth credentials)
  let customerId = authCustomer?.id ?? null;
  const isGuest = !authCustomer;
  if (!customerId) {
    const existingCust = await deps.db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.tenantId, ten.tenant.id), sql`lower(${customers.email}) = ${address.email}`))
      .limit(1);
    if (existingCust[0]) {
      customerId = existingCust[0].id;
    } else {
      customerId = `cust_${generateSecureToken(12)}`;
      await deps.db.insert(customers).values({
        id: customerId,
        tenantId: ten.tenant.id,
        userId: null,
        fullName: address.fullName,
        email: address.email,
        phone: address.mobile,
        city: address.city,
        country: address.country,
        passwordHash: null,
        accountStatus: "active",
        emailVerified: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  const subtotalPaise = resolved.lines.reduce((s, l) => s + l.lineTotalPaise, 0);
  const totalPaise = subtotalPaise;
  if (totalPaise <= 0) {
    return { status: 400, body: { error: "Order total must be greater than zero.", code: "INVALID_TOTAL" } };
  }

  const orderId = `ord_${generateSecureToken(12)}`;
  const orderNumber = buildOrderNumber();
  const reservationExpiresAt = new Date(nowMs + RESERVATION_TTL_MINUTES * 60 * 1000).toISOString();

  // Scoped expiring access token for guest orders (never rely on predictable IDs alone!)
  const guestAccessToken = isGuest ? generateSecureToken(24) : null;
  const guestAccessTokenHash = guestAccessToken ? await sha256Base64Url(guestAccessToken) : null;
  const guestAccessExpiresAt = isGuest
    ? new Date(nowMs + GUEST_TOKEN_TTL_HOURS * 60 * 60 * 1000).toISOString()
    : null;

  // Insert internal order + immutable item snapshots first
  await deps.db.insert(orders).values({
    id: orderId,
    tenantId: ten.tenant.id,
    customerId,
    orderNumber,
    status: "pending",
    channel: "online_checkout",
    currency: "INR",
    subtotalInr: Math.round(subtotalPaise / 100),
    discountInr: 0,
    totalInr: Math.round(totalPaise / 100),
    subtotalPaise,
    discountPaise: 0,
    shippingPaise: 0,
    taxPaise: 0,
    totalPaise,
    paymentStatus: "pending",
    fulfillmentStatus: "pending_confirmation",
    idempotencyKey,
    guestAccessTokenHash,
    guestAccessExpiresAt,
    isGuest,
    customerNameSnapshot: address.fullName,
    customerEmailSnapshot: address.email,
    customerMobileSnapshot: address.mobile,
    shippingAddressJson: JSON.stringify(address),
    reservationExpiresAt,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  // Atomically reserve exact variant inventory; roll back if ANY line fails to prevent overselling
  const reservedIds: Array<{ resId: string; inventoryId: string; qty: number }> = [];
  for (const line of resolved.lines) {
    const updated = await deps.db
      .update(inventory)
      .set({
        reservedQuantity: sql`${inventory.reservedQuantity} + ${line.quantity}`,
        updatedAt: nowIso,
      })
      .where(
        and(
          eq(inventory.id, line.variantId),
          eq(inventory.tenantId, ten.tenant.id),
          eq(inventory.isActive, true),
          sql`(${inventory.quantity} - ${inventory.reservedQuantity}) >= ${line.quantity}`
        )
      )
      .returning({ id: inventory.id });

    if (updated.length !== 1) {
      // Rollback previously reserved lines + delete pending order cleanly
      await releaseOrderReservations(deps.db, {
        tenantId: ten.tenant.id,
        orderId,
        targetStatus: "released",
        nowIso,
      });
      await deps.db.delete(orders).where(and(eq(orders.id, orderId), eq(orders.tenantId, ten.tenant.id)));
      return {
        status: 409,
        body: {
          error: `Insufficient stock for "${line.productName}" (${line.size} · ${line.colorName}).`,
          code: "INSUFFICIENT_STOCK",
        },
      };
    }

    const resId = `ires_${generateSecureToken(10)}`;
    await deps.db.insert(inventoryReservations).values({
      id: resId,
      tenantId: ten.tenant.id,
      orderId,
      inventoryId: line.variantId,
      productId: line.productId,
      variantSku: line.variantSku,
      quantity: line.quantity,
      status: "active",
      expiresAt: reservationExpiresAt,
      createdAt: nowIso,
    });
    reservedIds.push({ resId, inventoryId: line.variantId, qty: line.quantity });
  }

  for (const line of resolved.lines) {
    await deps.db.insert(orderItems).values({
      id: `oi_${generateSecureToken(10)}`,
      tenantId: ten.tenant.id,
      orderId,
      productId: line.productId,
      productNameSnapshot: line.productName,
      productSkuSnapshot: line.productSku,
      variantId: line.variantId,
      variantSkuSnapshot: line.variantSku,
      size: line.size,
      colorName: line.colorName,
      imageUrlSnapshot: line.imageUrl,
      quantity: line.quantity,
      unitPriceInr: Math.round(line.unitPricePaise / 100),
      unitPricePaise: line.unitPricePaise,
      originalPricePaise: line.originalPricePaise,
      lineTotalPaise: line.lineTotalPaise,
    });
  }

  // Create Razorpay order server-side exclusively using tenant's decrypted merchant credentials
  const client = getRazorpayClient(deps.razorpayClient);
  let rzpOrder;
  try {
    rzpOrder = await client.createOrder(gateway.creds, {
      amountPaise: totalPaise,
      currency: "INR",
      receipt: orderNumber,
      notes: { orderNumber, tenantSlug: ten.tenant.slug },
    });
  } catch (err) {
    // Release stock reservation cleanly on gateway failure
    await releaseOrderReservations(deps.db, {
      tenantId: ten.tenant.id,
      orderId,
      targetStatus: "released",
      nowIso,
    });
    await deps.db
      .update(orders)
      .set({
        paymentStatus: "failed",
        fulfillmentStatus: "cancelled",
        status: "cancelled",
        cancelledAt: nowIso,
        updatedAt: nowIso,
      })
      .where(eq(orders.id, orderId));
    await recordOrderHistory(deps.db, {
      tenantId: ten.tenant.id,
      orderId,
      changeType: "payment",
      fromStatus: "pending",
      toStatus: "failed",
      actorType: "system",
      note: err instanceof Error ? err.message : "Failed to initialize Razorpay order.",
    });
    return {
      status: 502,
      body: {
        error: "Unable to initiate Razorpay payment right now. Stock was released safely.",
        code: "GATEWAY_ORDER_FAILED",
      },
    };
  }

  await deps.db
    .update(orders)
    .set({ razorpayOrderId: rzpOrder.id, updatedAt: nowIso })
    .where(eq(orders.id, orderId));

  await deps.db.insert(paymentAttempts).values({
    id: `pat_${generateSecureToken(10)}`,
    tenantId: ten.tenant.id,
    orderId,
    attemptNumber: 1,
    razorpayOrderId: rzpOrder.id,
    amountPaise: totalPaise,
    currency: "INR",
    status: "created",
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await recordOrderHistory(deps.db, {
    tenantId: ten.tenant.id,
    orderId,
    changeType: "payment",
    fromStatus: null,
    toStatus: "pending",
    actorType: isGuest ? "customer" : "customer",
    actorId: authCustomer?.id ?? null,
    note: `Order created and stock reserved until ${reservationExpiresAt}.`,
  });

  const savedOrder = (
    await deps.db.select().from(orders).where(eq(orders.id, orderId)).limit(1)
  )[0]!;
  const savedItems = await deps.db
    .select()
    .from(orderItems)
    .where(and(eq(orderItems.orderId, orderId), eq(orderItems.tenantId, ten.tenant.id)));

  return {
    status: 201,
    body: {
      ok: true,
      order: mapOrderRowToSummary(savedOrder, savedItems),
      ...(guestAccessToken ? { guestAccessToken } : {}),
      razorpay: {
        keyId: gateway.creds.keyId,
        orderId: rzpOrder.id,
        amountPaise: totalPaise,
        currency: "INR",
        mode: gateway.config.mode === "live" ? "live" : "test",
      },
    },
  };
}

async function authorizeOrderReadOrMutate(
  deps: CheckoutDeps,
  tenantId: string,
  orderNumber: string,
  guestToken?: string | null
) {
  const rows = await deps.db
    .select()
    .from(orders)
    .where(and(eq(orders.tenantId, tenantId), eq(orders.orderNumber, orderNumber)))
    .limit(1);
  const order = rows[0];
  if (!order) return { ok: false as const, status: 404, error: "Order not found." };

  const authCustomer = await resolveOptionalCustomerSession(deps, tenantId);
  if (authCustomer && !order.isGuest && order.customerId === authCustomer.id) {
    return { ok: true as const, order, customerId: authCustomer.id };
  }

  const submittedGuest =
    guestToken?.trim() || (deps.headers.get("x-guest-order-token") ?? "").trim();
  if (submittedGuest && order.guestAccessTokenHash && order.guestAccessExpiresAt) {
    const nowIso = new Date(deps.nowMs ?? Date.now()).toISOString();
    if (order.guestAccessExpiresAt > nowIso) {
      const hash = await sha256Base64Url(submittedGuest);
      if (hash === order.guestAccessTokenHash) {
        return { ok: true as const, order, customerId: null };
      }
    }
  }

  return { ok: false as const, status: 403, error: "Not authorized to access this order." };
}

// ---------------------------------------------------------------------------
// 3. POST /api/v1/storefront/:tenant/checkout/orders/:orderNumber/verify
// ---------------------------------------------------------------------------
export async function verifyCheckoutPayment(
  deps: CheckoutDeps,
  tenantSlug: string,
  orderNumber: string,
  payload: Record<string, unknown>
): Promise<PaymentServiceResult> {
  const slug = tenantSlug.trim().toLowerCase();
  const tenantRows = await deps.db.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
  const tenant = tenantRows[0];
  if (!tenant) {
    return { status: 404, body: { error: "Storefront not found.", code: "TENANT_NOT_FOUND" } };
  }

  const guestToken = typeof payload.guestAccessToken === "string" ? payload.guestAccessToken : null;
  const auth = await authorizeOrderReadOrMutate(deps, tenant.id, orderNumber, guestToken);
  if (!auth.ok) {
    return { status: auth.status, body: { error: auth.error, code: "UNAUTHORIZED" } };
  }

  const rzpOrderId =
    typeof payload.razorpay_order_id === "string" ? payload.razorpay_order_id.trim() : "";
  const rzpPaymentId =
    typeof payload.razorpay_payment_id === "string" ? payload.razorpay_payment_id.trim() : "";
  const rzpSignature =
    typeof payload.razorpay_signature === "string" ? payload.razorpay_signature.trim() : "";

  if (!auth.order.razorpayOrderId || rzpOrderId !== auth.order.razorpayOrderId) {
    return {
      status: 400,
      body: { error: "Razorpay order ID does not match this order.", code: "ORDER_ID_MISMATCH" },
    };
  }
  if (!rzpPaymentId || !rzpSignature) {
    return {
      status: 400,
      body: { error: "Missing payment verification fields.", code: "INVALID_PAYMENT_PAYLOAD" },
    };
  }

  const gateway = await loadTenantRazorpayCredentials(deps.db, tenant.id, {
    requireEnabled: false,
    encryptionKey: deps.encryptionKey,
  });
  if (!gateway.ok) {
    return { status: gateway.status, body: { error: gateway.error, code: gateway.code } };
  }

  // Constant-time HMAC verification against server-stored Razorpay order ID + tenant Key Secret
  const sigOk = await verifyRazorpayPaymentSignature({
    orderId: auth.order.razorpayOrderId,
    paymentId: rzpPaymentId,
    signature: rzpSignature,
    keySecret: gateway.creds.keySecret,
  });
  if (!sigOk) {
    return {
      status: 400,
      body: { error: "Invalid payment signature.", code: "INVALID_SIGNATURE" },
    };
  }

  // Fetch authoritative payment state from Razorpay (do NOT mark merely authorized as captured!)
  const client = getRazorpayClient(deps.razorpayClient);
  let rzpPayment;
  try {
    rzpPayment = await client.fetchPayment(gateway.creds, rzpPaymentId);
  } catch {
    return {
      status: 502,
      body: { error: "Unable to verify payment status with Razorpay. Please check again shortly.", code: "GATEWAY_VERIFY_FAILED" },
    };
  }

  if (rzpPayment.order_id !== auth.order.razorpayOrderId) {
    return { status: 400, body: { error: "Payment order mismatch.", code: "ORDER_ID_MISMATCH" } };
  }
  if (rzpPayment.currency.toUpperCase() !== auth.order.currency.toUpperCase()) {
    return { status: 400, body: { error: "Payment currency mismatch.", code: "CURRENCY_MISMATCH" } };
  }
  if (Math.round(rzpPayment.amount) !== auth.order.totalPaise) {
    return { status: 400, body: { error: "Payment amount mismatch.", code: "AMOUNT_MISMATCH" } };
  }

  if (rzpPayment.status === "authorized") {
    const nowIso = new Date(deps.nowMs ?? Date.now()).toISOString();
    await deps.db
      .update(orders)
      .set({ paymentStatus: "authorized", razorpayPaymentId: rzpPaymentId, updatedAt: nowIso })
      .where(and(eq(orders.id, auth.order.id), eq(orders.tenantId, tenant.id)));
    return {
      status: 202,
      body: {
        ok: true,
        paymentStatus: "authorized",
        message: "Payment is authorized and awaiting capture confirmation.",
      },
    };
  }

  if (rzpPayment.status !== "captured") {
    return {
      status: 400,
      body: {
        error: `Payment is not captured (status: ${rzpPayment.status}).`,
        code: "PAYMENT_NOT_CAPTURED",
      },
    };
  }

  const finalized = await finalizeCapturedPayment(deps.db, {
    tenantId: tenant.id,
    orderId: auth.order.id,
    razorpayOrderId: auth.order.razorpayOrderId,
    razorpayPaymentId: rzpPaymentId,
    amountPaise: Math.round(rzpPayment.amount),
    currency: rzpPayment.currency,
    method: rzpPayment.method ?? null,
    signatureVerified: true,
    actorType: "customer",
    actorId: auth.customerId,
    nowIso: new Date(deps.nowMs ?? Date.now()).toISOString(),
  });

  if (!finalized.ok) {
    return { status: 400, body: { error: finalized.error, code: finalized.code } };
  }

  const freshOrder = (await deps.db.select().from(orders).where(eq(orders.id, auth.order.id)).limit(1))[0]!;
  const freshItems = await deps.db
    .select()
    .from(orderItems)
    .where(and(eq(orderItems.orderId, auth.order.id), eq(orderItems.tenantId, tenant.id)));

  return {
    status: 200,
    body: {
      ok: true,
      alreadyProcessed: finalized.alreadyProcessed,
      order: mapOrderRowToSummary(freshOrder, freshItems),
    },
  };
}

// ---------------------------------------------------------------------------
// 4. POST /api/v1/storefront/:tenant/checkout/orders/:orderNumber/cancel
// ---------------------------------------------------------------------------
export async function cancelCheckoutOrder(
  deps: CheckoutDeps,
  tenantSlug: string,
  orderNumber: string,
  payload: Record<string, unknown>
): Promise<PaymentServiceResult> {
  const slug = tenantSlug.trim().toLowerCase();
  const tenantRows = await deps.db.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
  const tenant = tenantRows[0];
  if (!tenant) return { status: 404, body: { error: "Storefront not found." } };

  const guestToken = typeof payload.guestAccessToken === "string" ? payload.guestAccessToken : null;
  const auth = await authorizeOrderReadOrMutate(deps, tenant.id, orderNumber, guestToken);
  if (!auth.ok) return { status: auth.status, body: { error: auth.error } };

  if (
    auth.order.paymentStatus === "captured" ||
    auth.order.paymentStatus === "partially_refunded" ||
    auth.order.paymentStatus === "refunded" ||
    auth.order.paymentStatus === "reconciliation_required"
  ) {
    return {
      status: 409,
      body: { error: "Paid orders cannot be cancelled directly. Please contact the store for a refund.", code: "ORDER_ALREADY_PAID" },
    };
  }

  const nowIso = new Date(deps.nowMs ?? Date.now()).toISOString();
  const released = await releaseOrderReservations(deps.db, {
    tenantId: tenant.id,
    orderId: auth.order.id,
    targetStatus: "released",
    nowIso,
  });

  await deps.db
    .update(orders)
    .set({
      fulfillmentStatus: "cancelled",
      status: "cancelled",
      cancelledAt: nowIso,
      updatedAt: nowIso,
    })
    .where(and(eq(orders.id, auth.order.id), eq(orders.tenantId, tenant.id)));

  await recordOrderHistory(deps.db, {
    tenantId: tenant.id,
    orderId: auth.order.id,
    changeType: "fulfillment",
    fromStatus: auth.order.fulfillmentStatus,
    toStatus: "cancelled",
    actorType: "customer",
    actorId: auth.customerId,
    note: `Unpaid order cancelled. Released ${released} reservation(s).`,
  });

  return { status: 200, body: { ok: true, releasedReservations: released } };
}

// ---------------------------------------------------------------------------
// 5. POST /api/v1/storefront/:tenant/checkout/orders/:orderNumber/retry
// ---------------------------------------------------------------------------
export async function retryCheckoutPayment(
  deps: CheckoutDeps,
  tenantSlug: string,
  orderNumber: string,
  payload: Record<string, unknown>
): Promise<PaymentServiceResult> {
  const ten = await resolveCheckoutTenant(deps, tenantSlug);
  if (!ten.ok) return ten.res;

  const guestToken = typeof payload.guestAccessToken === "string" ? payload.guestAccessToken : null;
  const auth = await authorizeOrderReadOrMutate(deps, ten.tenant.id, orderNumber, guestToken);
  if (!auth.ok) return { status: auth.status, body: { error: auth.error } };

  if (auth.order.paymentStatus !== "failed" && auth.order.paymentStatus !== "pending") {
    return {
      status: 409,
      body: { error: "Only unpaid or failed orders can be retried.", code: "RETRY_NOT_ELIGIBLE" },
    };
  }
  if (auth.order.fulfillmentStatus === "cancelled") {
    return {
      status: 409,
      body: { error: "Cancelled orders cannot be retried. Please start a new checkout.", code: "ORDER_CANCELLED" },
    };
  }

  const gateway = await loadTenantRazorpayCredentials(deps.db, ten.tenant.id, {
    encryptionKey: deps.encryptionKey,
  });
  if (!gateway.ok) return { status: gateway.status, body: { error: gateway.error, code: gateway.code } };

  const nowMs = deps.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  await releaseExpiredReservationsForTenant(deps.db, ten.tenant.id, nowIso);

  // Ensure reservations exist for this retry
  const items = await deps.db
    .select()
    .from(orderItems)
    .where(and(eq(orderItems.orderId, auth.order.id), eq(orderItems.tenantId, ten.tenant.id)));
  const existingRes = await deps.db
    .select()
    .from(inventoryReservations)
    .where(and(eq(inventoryReservations.orderId, auth.order.id), eq(inventoryReservations.tenantId, ten.tenant.id)));
  const newExp = new Date(nowMs + RESERVATION_TTL_MINUTES * 60 * 1000).toISOString();

  for (const item of items) {
    if (!item.variantId) continue;
    const prev = existingRes.find((r) => r.inventoryId === item.variantId);
    if (prev && prev.status === "active") {
      await deps.db
        .update(inventoryReservations)
        .set({ expiresAt: newExp })
        .where(eq(inventoryReservations.id, prev.id));
    } else {
      const updated = await deps.db
        .update(inventory)
        .set({
          reservedQuantity: sql`${inventory.reservedQuantity} + ${item.quantity}`,
          updatedAt: nowIso,
        })
        .where(
          and(
            eq(inventory.id, item.variantId),
            eq(inventory.tenantId, ten.tenant.id),
            eq(inventory.isActive, true),
            sql`(${inventory.quantity} - ${inventory.reservedQuantity}) >= ${item.quantity}`
          )
        )
        .returning({ id: inventory.id });
      if (updated.length !== 1) {
        return {
          status: 409,
          body: { error: `Stock no longer available for "${item.productNameSnapshot}".`, code: "INSUFFICIENT_STOCK" },
        };
      }
      if (prev) {
        await deps.db
          .update(inventoryReservations)
          .set({ status: "active", expiresAt: newExp, releasedAt: null })
          .where(eq(inventoryReservations.id, prev.id));
      } else {
        await deps.db.insert(inventoryReservations).values({
          id: `ires_${generateSecureToken(10)}`,
          tenantId: ten.tenant.id,
          orderId: auth.order.id,
          inventoryId: item.variantId,
          productId: item.productId,
          variantSku: item.variantSkuSnapshot,
          quantity: item.quantity,
          status: "active",
          expiresAt: newExp,
          createdAt: nowIso,
        });
      }
    }
  }

  return {
    status: 200,
    body: {
      ok: true,
      order: mapOrderRowToSummary(auth.order, items),
      razorpay: {
        keyId: gateway.creds.keyId,
        orderId: auth.order.razorpayOrderId,
        amountPaise: auth.order.totalPaise,
        currency: auth.order.currency,
        mode: gateway.config.mode === "live" ? "live" : "test",
      },
    },
  };
}

// ---------------------------------------------------------------------------
// 6. GET /api/v1/storefront/:tenant/checkout/orders/:orderNumber
// ---------------------------------------------------------------------------
export async function getAuthorizedOrderDetail(
  deps: CheckoutDeps,
  tenantSlug: string,
  orderNumber: string,
  guestToken?: string | null
): Promise<PaymentServiceResult> {
  const slug = tenantSlug.trim().toLowerCase();
  const tenantRows = await deps.db.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
  const tenant = tenantRows[0];
  if (!tenant) return { status: 404, body: { error: "Storefront not found." } };

  const auth = await authorizeOrderReadOrMutate(deps, tenant.id, orderNumber, guestToken);
  if (!auth.ok) return { status: auth.status, body: { error: auth.error } };

  const [items, hist, refRows] = await Promise.all([
    deps.db
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.orderId, auth.order.id), eq(orderItems.tenantId, tenant.id))),
    deps.db
      .select()
      .from(orderStatusHistory)
      .where(and(eq(orderStatusHistory.orderId, auth.order.id), eq(orderStatusHistory.tenantId, tenant.id)))
      .orderBy(desc(orderStatusHistory.createdAt)),
    deps.db
      .select()
      .from(refunds)
      .where(and(eq(refunds.orderId, auth.order.id), eq(refunds.tenantId, tenant.id))),
  ]);

  const detail: OrderDetailView = {
    ...mapOrderRowToSummary(auth.order, items),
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

// ---------------------------------------------------------------------------
// 7. GET /api/v1/storefront/:tenant/account/orders (authenticated customer only)
// ---------------------------------------------------------------------------
export async function listCustomerOrders(
  deps: CheckoutDeps,
  tenantSlug: string
): Promise<PaymentServiceResult> {
  const slug = tenantSlug.trim().toLowerCase();
  const tenantRows = await deps.db.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
  const tenant = tenantRows[0];
  if (!tenant) return { status: 404, body: { error: "Storefront not found." } };

  const authCustomer = await resolveOptionalCustomerSession(deps, tenant.id);
  if (!authCustomer) {
    return { status: 401, body: { error: "Please sign in to view your orders.", code: "UNAUTHENTICATED" } };
  }

  const orderRows = await deps.db
    .select()
    .from(orders)
    .where(and(eq(orders.tenantId, tenant.id), eq(orders.customerId, authCustomer.id)))
    .orderBy(desc(orders.createdAt));

  const results: OrderSummaryView[] = [];
  for (const ord of orderRows) {
    const items = await deps.db
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.orderId, ord.id), eq(orderItems.tenantId, tenant.id)));
    results.push(mapOrderRowToSummary(ord, items));
  }

  return { status: 200, body: { ok: true, items: results } };
}
