/**
 * Read-only local runtime smoke check for WebBharari Razorpay Payment Gateway endpoints.
 * Creates zero orders, payments, or customer records in local D1.
 *
 * Run with backend started on http://127.0.0.1:8787 (npm run dev:backend):
 *   node scripts/verify-payments.mjs
 */
const API = process.env.API_URL || "http://127.0.0.1:8787";

async function main() {
  const health = await fetch(`${API}/health`);
  console.log("HEALTH:", health.status);
  if (health.status !== 200) throw new Error(`Backend unhealthy: ${health.status}`);

  const vastra = await fetch(`${API}/api/v1/storefront/vastra-udyof/payments/config`).then((r) => r.json());
  const jw = await fetch(`${API}/api/v1/storefront/jwellary/payments/config`).then((r) => r.json());
  const adminUnauth = await fetch(`${API}/api/store-admin/payments/config`);
  const ordersUnauth = await fetch(`${API}/api/store-admin/orders`);
  const whBad = await fetch(`${API}/api/webhooks/razorpay/nonexistent-endpoint`, {
    method: "POST",
    body: "{}",
  });

  console.log(
    JSON.stringify(
      {
        vastraPaymentConfig: vastra,
        jwellaryPaymentConfig: jw,
        adminPaymentConfigUnauthStatus: adminUnauth.status,
        adminOrdersUnauthStatus: ordersUnauth.status,
        unknownWebhookStatus: whBad.status,
      },
      null,
      2
    )
  );

  if (jw.available !== false || adminUnauth.status !== 401 || ordersUnauth.status !== 401 || whBad.status !== 404) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("VERIFY_FAILED:", err);
  process.exit(1);
});
