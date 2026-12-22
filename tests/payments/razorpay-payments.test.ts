import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { and, eq } from "drizzle-orm";
import {
  inventory,
  inventoryReservations,
  orders,
  payments,
  tenantPaymentConfigs,
} from "../../backend/src/database/schema.ts";
import {
  computeHmacSha256Hex,
  setRazorpayClientForTests,
  type RazorpayApiClient,
  type RazorpayPaymentResponse,
} from "../../backend/src/services/payments/razorpay.ts";
import {
  getPublicPaymentAvailability,
  getStoreAdminPaymentConfig,
  getSuperAdminPaymentStatus,
  saveStoreAdminPaymentConfig,
  testStoreAdminPaymentConnection,
} from "../../backend/src/services/payments/config.ts";
import {
  cancelCheckoutOrder,
  createCheckoutOrder,
  getAuthorizedOrderDetail,
  getCheckoutQuote,
  listCustomerOrders,
  verifyCheckoutPayment,
} from "../../backend/src/services/payments/checkout.ts";
import {
  processRazorpayWebhook,
  releaseExpiredReservationsForTenant,
} from "../../backend/src/services/payments/settlement.ts";
import {
  getAdminSalesSummary,
  issueAdminRefund,
  listAdminOrders,
  listAdminPayments,
  updateAdminOrderFulfillment,
} from "../../backend/src/services/payments/admin-orders.ts";
import { lookupTenantDomainOutcome } from "../../backend/src/database/tenant.ts";
import {
  TEST_PASSWORD,
  callStorefrontWorker,
  extractAuthCookies,
  setupStorefrontTestContext,
} from "../storefront/fixtures.ts";

const ENC_KEY = "unit-test-payment-encryption-key-0123456789abcdef";
const BETA_KEY_ID = "rzp_test_BetaKey12345";
const BETA_KEY_SECRET = "BetaSecretSuperLong987654321";
const BETA_WH_SECRET = "BetaWebhookSecretXYZ123456";

function createMockRazorpay() {
  const orderSeq = { n: 0 };
  const paymentsById = new Map<string, RazorpayPaymentResponse>();
  const refundsById = new Map<string, { id: string; payment_id: string; amount: number; currency: string; status: string }>();
  let refundSeq = 0;

  const client: RazorpayApiClient = {
    async verifyCredentials(creds) {
      if (creds.keySecret === "bad-secret") {
        return { ok: false, error: "Authentication failed" };
      }
      return { ok: true };
    },
    async createOrder(_creds, params) {
      orderSeq.n += 1;
      return {
        id: `order_mock_${orderSeq.n}`,
        amount: params.amountPaise,
        currency: params.currency,
        receipt: params.receipt,
        status: "created",
      };
    },
    async fetchPayment(_creds, paymentId) {
      const p = paymentsById.get(paymentId);
      if (!p) throw new Error("Payment not found");
      return p;
    },
    async fetchOrderPayments(_creds, orderId) {
      return Array.from(paymentsById.values()).filter((p) => p.order_id === orderId);
    },
    async createRefund(_creds, params) {
      refundSeq += 1;
      const rec = {
        id: `rfnd_mock_${refundSeq}`,
        payment_id: params.paymentId,
        amount: params.amountPaise,
        currency: "INR",
        status: "pending", // Real Razorpay returns pending until webhook/confirmation
      };
      refundsById.set(rec.id, rec);
      return rec;
    },
    async fetchRefund(_creds, _paymentId, refundId) {
      const r = refundsById.get(refundId);
      if (!r) throw new Error("Refund not found");
      return r;
    },
  };

  return { client, paymentsById, refundsById };
}

async function loginAdmin(
  ctx: Awaited<ReturnType<typeof setupStorefrontTestContext>>,
  email: string
) {
  const res = await callStorefrontWorker(ctx.env, "/api/auth/login", {
    method: "POST",
    host: "store-admin.webbharari.in",
    origin: "https://store-admin.webbharari.in",
    body: { email, password: TEST_PASSWORD, portal: "store_admin" },
  });
  assert.equal(res.status, 200);
  const cookies = extractAuthCookies(res);
  return {
    db: ctx.db,
    requestUrl: "https://store-admin.webbharari.in/api/store-admin/payments/config",
    hostHeader: "store-admin.webbharari.in",
    headers: new Headers({
      cookie: `__Host-ddo_session=${cookies.sessionToken}; __Host-ddo_csrf=${cookies.csrfToken}`,
      "x-csrf-token": cookies.csrfToken,
      origin: "https://store-admin.webbharari.in",
    }),
    method: "PUT",
    hostConfig: {
      platformPrimaryHosts: new Set(["api.webbharari.in", "admin.webbharari.in", "store-admin.webbharari.in"]),
      platformDemoHosts: new Set<string>(),
      allowDemoOnPrimary: false,
    },
    allowedMutationOrigins: ["store-admin.webbharari.in"],
    resolveTenantByHost: (h: string) => lookupTenantDomainOutcome(ctx.db, h),
    requireCsrfOnMutation: false,
  };
}

async function setupConfiguredBeta(ctx: Awaited<ReturnType<typeof setupStorefrontTestContext>>) {
  const mock = createMockRazorpay();
  setRazorpayClientForTests(mock.client);
  const betaGuard = await loginAdmin(ctx, "beta-owner@test.example");
  const save = await saveStoreAdminPaymentConfig(
    betaGuard,
    {
      mode: "test",
      keyId: BETA_KEY_ID,
      keySecret: BETA_KEY_SECRET,
      webhookSecret: BETA_WH_SECRET,
      enabled: true,
    },
    ENC_KEY
  );
  assert.equal(save.status, 200);
  const cfg = save.body.config as {
    webhookEndpointId: string;
    keySecretMasked: string;
    webhookSecretMasked: string;
  };
  assert.equal(JSON.stringify(save.body).includes(BETA_KEY_SECRET), false);
  assert.equal(JSON.stringify(save.body).includes(BETA_WH_SECRET), false);
  assert.ok(cfg.keySecretMasked.includes("••••"));

  const verify = await testStoreAdminPaymentConnection(betaGuard, {
    client: mock.client,
    encryptionKey: ENC_KEY,
  });
  assert.equal(verify.status, 200);

  // Grab a seeded beta product + inventory row
  const invRows = await ctx.db
    .select()
    .from(inventory)
    .where(eq(inventory.tenantId, "ten_beta"));
  assert.ok(invRows.length > 0);
  return { mock, betaGuard, cfg, targetInv: invRows[0]! };
}

const VALID_ADDR = {
  fullName: "Aarti Sharma",
  email: "aarti@example.com",
  mobile: "9876543210",
  addressLine1: "12 MG Road, Camp",
  city: "Pune",
  state: "Maharashtra",
  postalCode: "411001",
  country: "India",
};

test("PAY-001 & PAY-002: entitlement gating, fail-closed encryption, masked config, rotation, and Super Admin read-only status", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    // Non-Premium (alpha-jewels on Business) blocked from enabling Razorpay
    const alphaGuard = await loginAdmin(ctx, "alpha-owner@test.example");
    const alphaRead = await getStoreAdminPaymentConfig(alphaGuard);
    assert.equal(alphaRead.status, 200);
    assert.equal((alphaRead.body.config as { eligible: boolean }).eligible, false);

    const alphaSave = await saveStoreAdminPaymentConfig(
      alphaGuard,
      { mode: "test", keyId: "rzp_test_AlphaKey1234", keySecret: "AlphaSecret999999", enabled: true },
      ENC_KEY
    );
    assert.equal(alphaSave.status, 403);

    const alphaAvail = await getPublicPaymentAvailability(ctx.db, "alpha-jewels");
    assert.equal(alphaAvail.body.available, false);

    // Fail-closed when PAYMENT_ENCRYPTION_KEY is missing
    const betaGuard = await loginAdmin(ctx, "beta-owner@test.example");
    const noKey = await saveStoreAdminPaymentConfig(
      betaGuard,
      { mode: "test", keyId: BETA_KEY_ID, keySecret: BETA_KEY_SECRET, enabled: true },
      "short"
    );
    assert.equal(noKey.status, 503);

    // Save with valid encryption key + verify DB stores ciphertext (not plaintext)
    const { cfg } = await setupConfiguredBeta(ctx);
    const dbRow = (
      await ctx.db
        .select()
        .from(tenantPaymentConfigs)
        .where(eq(tenantPaymentConfigs.tenantId, "ten_beta"))
        .limit(1)
    )[0]!;
    assert.ok(dbRow.keySecretEncrypted?.startsWith("aes256gcm_v1$"));
    assert.equal(dbRow.keySecretEncrypted?.includes(BETA_KEY_SECRET), false);
    assert.ok(dbRow.webhookSecretEncrypted?.startsWith("aes256gcm_v1$"));

    // Rotate secret preserves webhookEndpointId
    const rotated = await saveStoreAdminPaymentConfig(
      betaGuard,
      { mode: "test", keyId: BETA_KEY_ID, keySecret: "RotatedSecretXYZ999999", enabled: true },
      ENC_KEY
    );
    assert.equal(rotated.status, 200);
    assert.equal((rotated.body.config as { webhookEndpointId: string }).webhookEndpointId, cfg.webhookEndpointId);

    // Public availability returns ONLY keyId + mode (zero secrets)
    const pub = await getPublicPaymentAvailability(ctx.db, "beta-atelier");
    assert.equal(pub.body.available, true);
    assert.equal(pub.body.keyId, BETA_KEY_ID);
    assert.equal(JSON.stringify(pub.body).includes("RotatedSecret"), false);

    // Super Admin status is strictly read-only with zero secrets
    const sa = await getSuperAdminPaymentStatus(ctx.db, "ten_beta", "advanced");
    assert.equal(sa.eligible, true);
    assert.equal(sa.configured, true);
    assert.equal(sa.enabled, true);
    assert.equal(JSON.stringify(sa).includes("Secret"), false);
  } finally {
    setRazorpayClientForTests(null);
    ctx.close();
  }
});

test("PAY-003 to PAY-006: server quote, idempotent order creation, oversell block, signature verification, exact-once stock deduction", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const { mock, targetInv } = await setupConfiguredBeta(ctx);
    const startQty = targetInv.quantity;
    const startReserved = targetInv.reservedQuantity;
    assert.ok(startQty - startReserved >= 2);

    // Quote ignores fake client price and computes authoritative integer paise
    const quote = await getCheckoutQuote(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers(), encryptionKey: ENC_KEY },
      "beta-atelier",
      {
        items: [{ productId: targetInv.productId, variantId: targetInv.id, quantity: 1, priceInr: 1 }],
      }
    );
    assert.equal(quote.status, 200);
    const quotedTotal = quote.body.totalPaise as number;
    assert.ok(quotedTotal > 100);

    // Create order #1 with idempotency key
    const c1 = await createCheckoutOrder(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers(), razorpayClient: mock.client, encryptionKey: ENC_KEY },
      "beta-atelier",
      {
        items: [{ productId: targetInv.productId, variantId: targetInv.id, quantity: 2 }],
        shippingAddress: VALID_ADDR,
        idempotencyKey: "idem-order-1",
      }
    );
    assert.equal(c1.status, 201);
    const ord1 = c1.body.order as { id: string; orderNumber: string; totalPaise: number; razorpayOrderId: string };
    const guestTok = c1.body.guestAccessToken as string;
    assert.ok(guestTok);
    assert.equal(ord1.totalPaise, quotedTotal * 2);

    // Duplicate click with same idempotencyKey returns existing order without double-reserving
    const replay = await createCheckoutOrder(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers(), razorpayClient: mock.client, encryptionKey: ENC_KEY },
      "beta-atelier",
      {
        items: [{ productId: targetInv.productId, variantId: targetInv.id, quantity: 2 }],
        shippingAddress: VALID_ADDR,
        idempotencyKey: "idem-order-1",
      }
    );
    assert.equal(replay.status, 200);
    assert.equal(replay.body.idempotentReplay, true);

    const midInv = (await ctx.db.select().from(inventory).where(eq(inventory.id, targetInv.id)).limit(1))[0]!;
    assert.equal(midInv.quantity, startQty);
    assert.equal(midInv.reservedQuantity, startReserved + 2);

    // Oversell attempt rejected
    const oversell = await createCheckoutOrder(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers(), razorpayClient: mock.client, encryptionKey: ENC_KEY },
      "beta-atelier",
      {
        items: [{ productId: targetInv.productId, variantId: targetInv.id, quantity: startQty }],
        shippingAddress: VALID_ADDR,
        idempotencyKey: "idem-oversell",
      }
    );
    assert.equal(oversell.status, 409);

    // Guest order read requires valid scoped token
    const noTokRead = await getAuthorizedOrderDetail(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers() },
      "beta-atelier",
      ord1.orderNumber
    );
    assert.equal(noTokRead.status, 403);
    const okRead = await getAuthorizedOrderDetail(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers() },
      "beta-atelier",
      ord1.orderNumber,
      guestTok
    );
    assert.equal(okRead.status, 200);

    // Invalid signature rejected
    const badSig = await verifyCheckoutPayment(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers(), razorpayClient: mock.client, encryptionKey: ENC_KEY },
      "beta-atelier",
      ord1.orderNumber,
      {
        razorpay_order_id: ord1.razorpayOrderId,
        razorpay_payment_id: "pay_mock_1",
        razorpay_signature: "0000bad",
        guestAccessToken: guestTok,
      }
    );
    assert.equal(badSig.status, 400);

    // Authorized (not captured) stays 202 and does NOT deduct physical stock
    const validSig = await computeHmacSha256Hex(BETA_KEY_SECRET, `${ord1.razorpayOrderId}|pay_mock_1`);
    mock.paymentsById.set("pay_mock_1", {
      id: "pay_mock_1",
      order_id: ord1.razorpayOrderId,
      amount: ord1.totalPaise,
      currency: "INR",
      status: "authorized",
    });
    const authRes = await verifyCheckoutPayment(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers(), razorpayClient: mock.client, encryptionKey: ENC_KEY },
      "beta-atelier",
      ord1.orderNumber,
      {
        razorpay_order_id: ord1.razorpayOrderId,
        razorpay_payment_id: "pay_mock_1",
        razorpay_signature: validSig,
        guestAccessToken: guestTok,
      }
    );
    assert.equal(authRes.status, 202);

    // Wrong amount rejected
    mock.paymentsById.set("pay_mock_1", {
      id: "pay_mock_1",
      order_id: ord1.razorpayOrderId,
      amount: ord1.totalPaise - 100,
      currency: "INR",
      status: "captured",
    });
    const badAmt = await verifyCheckoutPayment(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers(), razorpayClient: mock.client, encryptionKey: ENC_KEY },
      "beta-atelier",
      ord1.orderNumber,
      {
        razorpay_order_id: ord1.razorpayOrderId,
        razorpay_payment_id: "pay_mock_1",
        razorpay_signature: validSig,
        guestAccessToken: guestTok,
      }
    );
    assert.equal(badAmt.status, 400);

    // Valid captured payment finalizes order & deducts stock EXACTLY ONCE
    mock.paymentsById.set("pay_mock_1", {
      id: "pay_mock_1",
      order_id: ord1.razorpayOrderId,
      amount: ord1.totalPaise,
      currency: "INR",
      status: "captured",
      method: "upi",
    });
    const capRes = await verifyCheckoutPayment(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers(), razorpayClient: mock.client, encryptionKey: ENC_KEY },
      "beta-atelier",
      ord1.orderNumber,
      {
        razorpay_order_id: ord1.razorpayOrderId,
        razorpay_payment_id: "pay_mock_1",
        razorpay_signature: validSig,
        guestAccessToken: guestTok,
      }
    );
    assert.equal(capRes.status, 200);

    // Re-calling verify is idempotent and does NOT double-deduct stock
    const capAgain = await verifyCheckoutPayment(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers(), razorpayClient: mock.client, encryptionKey: ENC_KEY },
      "beta-atelier",
      ord1.orderNumber,
      {
        razorpay_order_id: ord1.razorpayOrderId,
        razorpay_payment_id: "pay_mock_1",
        razorpay_signature: validSig,
        guestAccessToken: guestTok,
      }
    );
    assert.equal(capAgain.status, 200);
    assert.equal(capAgain.body.alreadyProcessed, true);

    const endInv = (await ctx.db.select().from(inventory).where(eq(inventory.id, targetInv.id)).limit(1))[0]!;
    assert.equal(endInv.quantity, startQty - 2);
    assert.equal(endInv.reservedQuantity, startReserved);
  } finally {
    setRazorpayClientForTests(null);
    ctx.close();
  }
});

test("PAY-007 to PAY-013: webhooks, replay/out-of-order, late capture reconciliation, cancel, refunds, sales summary & clone safety", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const { mock, betaGuard, cfg, targetInv } = await setupConfiguredBeta(ctx);
    const startQty = targetInv.quantity;

    // Create order & capture via webhook
    const c1 = await createCheckoutOrder(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers(), razorpayClient: mock.client, encryptionKey: ENC_KEY },
      "beta-atelier",
      {
        items: [{ productId: targetInv.productId, variantId: targetInv.id, quantity: 1 }],
        shippingAddress: VALID_ADDR,
        idempotencyKey: "idem-wh-1",
      }
    );
    const ord = c1.body.order as { id: string; orderNumber: string; totalPaise: number; razorpayOrderId: string };
    const guestTok = c1.body.guestAccessToken as string;

    // Invalid webhook signature rejected
    const capPayload = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_wh_1",
            order_id: ord.razorpayOrderId,
            amount: ord.totalPaise,
            currency: "INR",
            method: "card",
          },
        },
      },
    });
    const badWh = await processRazorpayWebhook({
      db: ctx.db,
      endpointId: cfg.webhookEndpointId,
      rawBody: capPayload,
      signatureHeader: "bad-sig",
      eventIdHeader: "ev_cap_1",
      encryptionKey: ENC_KEY,
    });
    assert.equal(badWh.status, 401);

    // Valid raw-body webhook captures order
    const capSig = await computeHmacSha256Hex(BETA_WH_SECRET, capPayload);
    const goodWh = await processRazorpayWebhook({
      db: ctx.db,
      endpointId: cfg.webhookEndpointId,
      rawBody: capPayload,
      signatureHeader: capSig,
      eventIdHeader: "ev_cap_1",
      encryptionKey: ENC_KEY,
    });
    assert.equal(goodWh.status, 200);

    // Replay returns duplicate=true safely
    const dupWh = await processRazorpayWebhook({
      db: ctx.db,
      endpointId: cfg.webhookEndpointId,
      rawBody: capPayload,
      signatureHeader: capSig,
      eventIdHeader: "ev_cap_1",
      encryptionKey: ENC_KEY,
    });
    assert.equal(dupWh.body.duplicate, true);

    // Out-of-order payment.failed MUST NOT overwrite captured state
    const failPayload = JSON.stringify({
      event: "payment.failed",
      payload: { payment: { entity: { id: "pay_wh_1", order_id: ord.razorpayOrderId, error_description: "Late fail" } } },
    });
    const failSig = await computeHmacSha256Hex(BETA_WH_SECRET, failPayload);
    await processRazorpayWebhook({
      db: ctx.db,
      endpointId: cfg.webhookEndpointId,
      rawBody: failPayload,
      signatureHeader: failSig,
      eventIdHeader: "ev_fail_old",
      encryptionKey: ENC_KEY,
    });
    const ordAfterFail = (await ctx.db.select().from(orders).where(eq(orders.id, ord.id)).limit(1))[0]!;
    assert.equal(ordAfterFail.paymentStatus, "captured");

    // Admin cannot manually override Razorpay paymentStatus
    const manualOverride = await updateAdminOrderFulfillment(betaGuard, ord.id, {
      fulfillmentStatus: "processing",
      paymentStatus: "captured",
    });
    assert.equal(manualOverride.status, 400);

    // Paid order cannot be cancelled by guest
    const cancelPaid = await cancelCheckoutOrder(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers() },
      "beta-atelier",
      ord.orderNumber,
      { guestAccessToken: guestTok }
    );
    assert.equal(cancelPaid.status, 409);

    // Valid fulfillment transition confirmed -> processing
    const fulOk = await updateAdminOrderFulfillment(betaGuard, ord.id, {
      fulfillmentStatus: "processing",
    });
    assert.equal(fulOk.status, 200);

    // Partial refund requires confirmation; stays created until refund.processed webhook
    const payRow = (await ctx.db.select().from(payments).where(eq(payments.orderId, ord.id)).limit(1))[0]!;
    const noConfirm = await issueAdminRefund(
      betaGuard,
      payRow.id,
      { amountPaise: 50000, confirmed: false },
      { client: mock.client, encryptionKey: ENC_KEY }
    );
    assert.equal(noConfirm.status, 400);

    const partRef = await issueAdminRefund(
      betaGuard,
      payRow.id,
      { amountPaise: 50000, reason: "Partial goodwill", confirmed: true, idempotencyKey: "ref-1" },
      { client: mock.client, encryptionKey: ENC_KEY }
    );
    assert.equal(partRef.status, 201);
    const rzpRefId = (partRef.body.refund as { razorpayRefundId: string }).razorpayRefundId;

    // Duplicate refund prevented by idempotency key
    const dupRef = await issueAdminRefund(
      betaGuard,
      payRow.id,
      { amountPaise: 50000, confirmed: true, idempotencyKey: "ref-1" },
      { client: mock.client, encryptionKey: ENC_KEY }
    );
    assert.equal(dupRef.body.duplicate, true);

    // Before webhook: order is still `captured` (not prematurely refunded!)
    const preWhOrd = (await ctx.db.select().from(orders).where(eq(orders.id, ord.id)).limit(1))[0]!;
    assert.equal(preWhOrd.paymentStatus, "captured");

    // Process refund.processed webhook -> transitions to partially_refunded & does NOT restock!
    const refWhBody = JSON.stringify({
      event: "refund.processed",
      payload: { refund: { entity: { id: rzpRefId, payment_id: "pay_wh_1", amount: 50000 } } },
    });
    const refWhSig = await computeHmacSha256Hex(BETA_WH_SECRET, refWhBody);
    await processRazorpayWebhook({
      db: ctx.db,
      endpointId: cfg.webhookEndpointId,
      rawBody: refWhBody,
      signatureHeader: refWhSig,
      eventIdHeader: "ev_ref_1",
      encryptionKey: ENC_KEY,
    });
    const postWhOrd = (await ctx.db.select().from(orders).where(eq(orders.id, ord.id)).limit(1))[0]!;
    assert.equal(postWhOrd.paymentStatus, "partially_refunded");

    const invNoRestock = (await ctx.db.select().from(inventory).where(eq(inventory.id, targetInv.id)).limit(1))[0]!;
    assert.equal(invNoRestock.quantity, startQty - 1);

    // Sales summary matches real DB captured minus confirmed refund
    const sum = await getAdminSalesSummary(betaGuard);
    assert.equal(sum.status, 200);
    const s = sum.body.summary as { capturedTotalPaise: number; confirmedRefundsPaise: number; netCapturedPaise: number };
    assert.equal(s.capturedTotalPaise, ord.totalPaise);
    assert.equal(s.confirmedRefundsPaise, 50000);
    assert.equal(s.netCapturedPaise, ord.totalPaise - 50000);

    // Late capture after reservation expiry when stock is gone -> reconciliation_required
    const c2 = await createCheckoutOrder(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers(), razorpayClient: mock.client, encryptionKey: ENC_KEY },
      "beta-atelier",
      {
        items: [{ productId: targetInv.productId, variantId: targetInv.id, quantity: 1 }],
        shippingAddress: VALID_ADDR,
        idempotencyKey: "idem-late-1",
      }
    );
    const ord2 = c2.body.order as { id: string; totalPaise: number; razorpayOrderId: string };
    await ctx.db
      .update(inventoryReservations)
      .set({ expiresAt: "2020-01-01T00:00:00.000Z" })
      .where(and(eq(inventoryReservations.orderId, ord2.id), eq(inventoryReservations.tenantId, "ten_beta")));
    const releasedExp = await releaseExpiredReservationsForTenant(ctx.db, "ten_beta");
    assert.equal(releasedExp, 1);

    // Simulate physical stock depleted to 0 before late webhook arrives
    await ctx.db.update(inventory).set({ quantity: 0 }).where(eq(inventory.id, targetInv.id));
    const latePayload = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_late_1", order_id: ord2.razorpayOrderId, amount: ord2.totalPaise, currency: "INR" } } },
    });
    const lateSig = await computeHmacSha256Hex(BETA_WH_SECRET, latePayload);
    await processRazorpayWebhook({
      db: ctx.db,
      endpointId: cfg.webhookEndpointId,
      rawBody: latePayload,
      signatureHeader: lateSig,
      eventIdHeader: "ev_late_1",
      encryptionKey: ENC_KEY,
    });
    const lateOrd = (await ctx.db.select().from(orders).where(eq(orders.id, ord2.id)).limit(1))[0]!;
    assert.equal(lateOrd.paymentStatus, "reconciliation_required");

    // Cross-tenant Store Admin isolation: Alpha cannot see Beta orders or payments
    const alphaGuard = await loginAdmin(ctx, "alpha-owner@test.example");
    const alphaOrders = await listAdminOrders(alphaGuard, {});
    assert.equal((alphaOrders.body.items as unknown[]).length, 0);
    const alphaPayments = await listAdminPayments(alphaGuard);
    assert.equal((alphaPayments.body.items as unknown[]).length, 0);

    // Unauthenticated customer My Orders rejected
    const unauthCustOrders = await listCustomerOrders(
      { db: ctx.db, requestUrl: "https://api.webbharari.in", headers: new Headers() },
      "beta-atelier"
    );
    assert.equal(unauthCustOrders.status, 401);

    // Client clone utility excludes all payment secrets, orders, payments, refunds, and webhooks
    const cloneSrc = fs.readFileSync(
      path.resolve(process.cwd(), "scripts/lib/clone-client-core.ts"),
      "utf8"
    );
    for (const forbiddenTable of [
      "tenant_payment_configs",
      "payment_attempts",
      "payment_webhook_events",
      "inventory_reservations",
      "FROM orders",
      "FROM order_items",
      "FROM payments",
      "FROM refunds",
    ]) {
      assert.equal(cloneSrc.includes(forbiddenTable), false, `Clone utility must not copy ${forbiddenTable}`);
    }
  } finally {
    setRazorpayClientForTests(null);
    ctx.close();
  }
});
