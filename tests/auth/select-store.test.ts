import assert from "node:assert/strict";
import test from "node:test";
import {
  TEST_PASSWORD,
  callAuthWorker,
  extractAuthCookies,
  setupAuthTestContext,
} from "./fixtures.ts";

test("AUTH-SELECT-001: Multi-store owner switches authorized stores and rotates session token", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const loginRes = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "multi@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const initialCookies = extractAuthCookies(loginRes);
    assert.ok(initialCookies.sessionToken && initialCookies.csrfToken);

    const selectRes = await callAuthWorker(ctx.env, "/api/auth/select-store", {
      origin: "https://store-admin.webbharari.in",
      sessionToken: initialCookies.sessionToken,
      csrfToken: initialCookies.csrfToken,
      body: { tenantId: "ten_b" },
    });
    assert.equal(selectRes.status, 200);
    const selectBody = (await selectRes.json()) as { ok: boolean; activeTenantId: string; csrfToken: string };
    assert.equal(selectBody.ok, true);
    assert.equal(selectBody.activeTenantId, "ten_b");

    const rotatedCookies = extractAuthCookies(selectRes);
    assert.ok(rotatedCookies.sessionToken);
    assert.notEqual(rotatedCookies.sessionToken, initialCookies.sessionToken);

    // Old pre-rotation session is revoked and rejected
    const oldReuse = await callAuthWorker(ctx.env, "/api/store-admin/context", {
      method: "GET",
      origin: "https://store-admin.webbharari.in",
      sessionToken: initialCookies.sessionToken,
    });
    assert.equal(oldReuse.status, 401);

    // Rotated session resolves to ten_b
    const newCtx = await callAuthWorker(ctx.env, "/api/store-admin/context", {
      method: "GET",
      origin: "https://store-admin.webbharari.in",
      sessionToken: rotatedCookies.sessionToken,
    });
    assert.equal(newCtx.status, 200);
    const ctxBody = (await newCtx.json()) as { tenant: { id: string } };
    assert.equal(ctxBody.tenant.id, "ten_b");
  } finally {
    ctx.close();
  }
});

test("AUTH-SELECT-002: Unauthorized, nonexistent, suspended tenant, missing session, and CSRF failures are rejected", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const loginA = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const cookiesA = extractAuthCookies(loginA);

    // Cross-tenant privilege escalation attempt (Owner A -> ten_b)
    const crossTenant = await callAuthWorker(ctx.env, "/api/auth/select-store", {
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookiesA.sessionToken,
      csrfToken: cookiesA.csrfToken,
      body: { tenantId: "ten_b" },
    });
    assert.equal(crossTenant.status, 403);

    // Nonexistent & suspended tenant
    for (const badId of ["ten_does_not_exist", "ten_suspended"]) {
      const r = await callAuthWorker(ctx.env, "/api/auth/select-store", {
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookiesA.sessionToken,
        csrfToken: cookiesA.csrfToken,
        body: { tenantId: badId },
      });
      assert.equal(r.status, 403);
    }

    // Empty tenantId
    const emptyId = await callAuthWorker(ctx.env, "/api/auth/select-store", {
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookiesA.sessionToken,
      csrfToken: cookiesA.csrfToken,
      body: { tenantId: "" },
    });
    assert.equal(emptyId.status, 400);

    // Missing session & bad CSRF
    const noSess = await callAuthWorker(ctx.env, "/api/auth/select-store", {
      origin: "https://store-admin.webbharari.in",
      body: { tenantId: "ten_a" },
    });
    assert.equal(noSess.status, 401);

    const badCsrf = await callAuthWorker(ctx.env, "/api/auth/select-store", {
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookiesA.sessionToken,
      csrfToken: "tampered_csrf",
      body: { tenantId: "ten_a" },
    });
    assert.equal(badCsrf.status, 403);
  } finally {
    ctx.close();
  }
});

test("AUTH-SELECT-003: Rejects malformed tenantId payloads and records audit log on authorized store switch", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const { auditLogs } = await import("../../backend/src/database/schema.ts");
    const loginRes = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "multi@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const cookies = extractAuthCookies(loginRes);

    for (const badPayload of [{ tenantId: null }, { tenantId: 12345 }, { tenantId: { $ne: "ten_a" } }]) {
      const r = await callAuthWorker(ctx.env, "/api/auth/select-store", {
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: badPayload,
      });
      assert.equal(r.status, 400);
    }

    const okSwitch = await callAuthWorker(ctx.env, "/api/auth/select-store", {
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: { tenantId: "ten_a" },
    });
    assert.equal(okSwitch.status, 200);

    const logs = await ctx.db.select().from(auditLogs);
    assert.equal(
      logs.some((l) => l.action === "auth.store_select.succeeded" && l.tenantId === "ten_a"),
      true
    );
  } finally {
    ctx.close();
  }
});
