import assert from "node:assert/strict";
import test from "node:test";
import {
  TEST_PASSWORD,
  callAuthWorker,
  extractAuthCookies,
  setupAuthTestContext,
} from "./fixtures.ts";

test("AUTH-SEC-001: CORS preflight & response headers enforce strict origin allowlist", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const allowedPreflight = await callAuthWorker(ctx.env, "/api/auth/login", {
      method: "OPTIONS",
      origin: "https://admin.webbharari.in",
    });
    assert.equal(allowedPreflight.status, 204);
    assert.equal(
      allowedPreflight.headers.get("access-control-allow-origin"),
      "https://admin.webbharari.in"
    );
    assert.equal(allowedPreflight.headers.get("access-control-allow-credentials"), "true");

    const evilPreflight = await callAuthWorker(ctx.env, "/api/auth/login", {
      method: "OPTIONS",
      origin: "https://evil-phishing.example",
    });
    assert.equal(evilPreflight.headers.get("access-control-allow-origin"), null);
  } finally {
    ctx.close();
  }
});

test("AUTH-SEC-002: Host header manipulation, privilege escalation, and unauthenticated API access are blocked", async () => {
  const ctx = await setupAuthTestContext();
  try {
    // Untrusted Host header on login fails closed
    const spoofHost = await callAuthWorker(ctx.env, "/api/auth/login", {
      host: "evil-host.example",
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    assert.equal(spoofHost.status, 403);

    // Unauthenticated protected endpoints
    for (const p of ["/api/super-admin/overview", "/api/store-admin/context"]) {
      const r = await callAuthWorker(ctx.env, p, {
        method: "GET",
        origin: "https://admin.webbharari.in",
      });
      assert.equal(r.status, 401);
    }

    // Store Owner cannot call Super Admin endpoints
    const ownerLogin = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const ownerCookies = extractAuthCookies(ownerLogin);
    const escalRes = await callAuthWorker(ctx.env, "/api/super-admin/tenants", {
      method: "GET",
      origin: "https://admin.webbharari.in",
      sessionToken: ownerCookies.sessionToken,
    });
    assert.equal(escalRes.status, 401);
  } finally {
    ctx.close();
  }
});

test("AUTH-SEC-003: Email header injection, oversized payloads, and sensitive field exposure prevention", async () => {
  const ctx = await setupAuthTestContext();
  try {
    // Email header injection attempt via forgot-password
    const crlfEmail = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
      origin: "https://admin.webbharari.in",
      body: { email: "victim@test.example\r\nBcc: attacker@evil.example" },
    });
    assert.equal(crlfEmail.status, 200);
    const bodyText = await crlfEmail.text();
    assert.equal(bodyText.includes("Bcc:"), false);

    // Oversized / malformed password rejected
    const hugeRes = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "a@b.com", password: "x".repeat(50000), portal: "platform_admin" },
    });
    assert.ok(hugeRes.status === 400 || hugeRes.status === 401);

    // Login response never leaks passwordHash, mfaSecretEncrypted, or tokenHash
    const saLogin = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    const saText = await saLogin.text();
    assert.equal(saText.includes("passwordHash"), false);
    assert.equal(saText.includes("mfaSecret"), false);
    assert.equal(saText.includes("tokenHash"), false);
  } finally {
    ctx.close();
  }
});

test("AUTH-SEC-004: Missing CSRF header on authenticated mutations and unsupported HTTP methods are rejected", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const loginRes = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const cookies = extractAuthCookies(loginRes);

    // Authenticated POST without x-csrf-token rejected with 403
    for (const p of ["/api/auth/logout", "/api/auth/select-store"]) {
      const r = await callAuthWorker(ctx.env, p, {
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        body: p.endsWith("select-store") ? { tenantId: "ten_a" } : undefined,
      });
      assert.equal(r.status, 403);
    }

    // Unsupported GET on POST-only auth routes returns 405
    const getLogin = await callAuthWorker(ctx.env, "/api/auth/login", {
      method: "GET",
      origin: "https://admin.webbharari.in",
    });
    assert.equal(getLogin.status, 405);
  } finally {
    ctx.close();
  }
});
