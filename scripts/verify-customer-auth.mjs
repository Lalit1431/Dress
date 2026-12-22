/**
 * Read-only local runtime smoke check for WebBharari Customer Authentication endpoints.
 * Does NOT create any real customer records in local D1.
 *
 * Run with backend started on http://127.0.0.1:8787 (npm run dev:backend):
 *   node scripts/verify-customer-auth.mjs
 */
const API = process.env.API_URL || "http://127.0.0.1:8787";

async function checkTenant(slug, origin) {
  const preflight = await fetch(`${API}/api/v1/storefront/${slug}/auth/login`, {
    method: "OPTIONS",
    headers: {
      Origin: origin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "Content-Type, X-CSRF-Token",
    },
  });
  const sessRes = await fetch(`${API}/api/v1/storefront/${slug}/auth/session`, {
    headers: { Origin: origin },
  });
  const sess = await sessRes.json();
  const profRes = await fetch(`${API}/api/v1/storefront/${slug}/account/profile`);

  console.log(
    JSON.stringify({
      tenant: slug,
      origin,
      preflightStatus: preflight.status,
      allowOrigin: preflight.headers.get("access-control-allow-origin"),
      allowCredentials: preflight.headers.get("access-control-allow-credentials"),
      sessionStatus: sessRes.status,
      authenticated: sess.authenticated,
      unauthProfileStatus: profRes.status,
    })
  );

  if (
    preflight.status !== 204 ||
    preflight.headers.get("access-control-allow-origin") !== origin ||
    preflight.headers.get("access-control-allow-credentials") !== "true" ||
    sessRes.status !== 200 ||
    sess.authenticated !== false ||
    profRes.status !== 401
  ) {
    process.exitCode = 1;
  }
}

async function main() {
  const health = await fetch(`${API}/health`);
  console.log("HEALTH:", health.status);
  if (health.status !== 200) throw new Error(`Backend unhealthy: ${health.status}`);
  await checkTenant("vastra-udyof", "http://localhost:4003");
  await checkTenant("jwellary", "http://localhost:4001");
}

main().catch((err) => {
  console.error("VERIFY_FAILED:", err);
  process.exit(1);
});
