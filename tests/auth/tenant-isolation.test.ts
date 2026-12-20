import assert from "node:assert/strict";
import test from "node:test";
import {
  TEST_PASSWORD,
  callAuthWorker,
  extractAuthCookies,
  setupAuthTestContext,
} from "./fixtures.ts";

test("AUTH-ISO-001: Store Owner A is strictly isolated from Tenant B across select-store and Store Admin APIs", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const loginA = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    assert.equal(loginA.status, 200);
    const cookiesA = extractAuthCookies(loginA);

    const ctxA = await callAuthWorker(ctx.env, "/api/store-admin/context", {
      method: "GET",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookiesA.sessionToken,
    });
    assert.equal(ctxA.status, 200);
    const bodyA = (await ctxA.json()) as { tenant: { id: string } };
    assert.equal(bodyA.tenant.id, "ten_a");

    // Owner A cannot switch to Tenant B
    const switchB = await callAuthWorker(ctx.env, "/api/auth/select-store", {
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookiesA.sessionToken,
      csrfToken: cookiesA.csrfToken,
      body: { tenantId: "ten_b" },
    });
    assert.equal(switchB.status, 403);

    // Owner A context remains ten_a
    const ctxAfter = await callAuthWorker(ctx.env, "/api/store-admin/context", {
      method: "GET",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookiesA.sessionToken,
    });
    assert.equal(ctxAfter.status, 200);
    assert.equal(((await ctxAfter.json()) as { tenant: { id: string } }).tenant.id, "ten_a");
  } finally {
    ctx.close();
  }
});

test("AUTH-ISO-002: Customer-domain session cannot be replayed against another tenant domain", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const loginA = await callAuthWorker(ctx.env, "/api/auth/login", {
      host: "shop-a.example",
      origin: "https://shop-a.example",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    assert.equal(loginA.status, 200);
    const cookiesA = extractAuthCookies(loginA);

    // Replaying shop-a.example session against shop-b.example fails closed
    const replayOnB = await callAuthWorker(ctx.env, "/api/store-admin/context", {
      method: "GET",
      host: "shop-b.example",
      origin: "https://shop-b.example",
      sessionToken: cookiesA.sessionToken,
    });
    assert.ok(replayOnB.status === 401 || replayOnB.status === 403);
  } finally {
    ctx.close();
  }
});
