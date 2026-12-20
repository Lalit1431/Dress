import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { sessions } from "../../backend/src/database/schema.ts";
import {
  TEST_PASSWORD,
  callAuthWorker,
  extractAuthCookies,
  setupAuthTestContext,
} from "./fixtures.ts";

test("AUTH-LOGOUT-001: Authenticated logout revokes session, clears cookies, and blocks session reuse", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const loginRes = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const cookies = extractAuthCookies(loginRes);
    assert.ok(cookies.sessionToken && cookies.csrfToken);

    // Owner B logs in separately to verify isolation
    const loginB = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownerb@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const cookiesB = extractAuthCookies(loginB);
    assert.ok(cookiesB.sessionToken && cookiesB.csrfToken);

    const logoutRes = await callAuthWorker(ctx.env, "/api/auth/logout", {
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
    });
    assert.equal(logoutRes.status, 200);
    const cleared = extractAuthCookies(logoutRes);
    assert.ok(cleared.rawSetCookies.some((c) => c.includes("__Host-ddo_session=;") && c.includes("Max-Age=0")));
    assert.ok(cleared.rawSetCookies.some((c) => c.includes("__Host-ddo_csrf=;") && c.includes("Max-Age=0")));

    // Reusing Owner A's revoked session on protected endpoint fails
    const reuseRes = await callAuthWorker(ctx.env, "/api/store-admin/context", {
      method: "GET",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
    });
    assert.equal(reuseRes.status, 401);

    // Owner B's session remains active
    const ownerBContext = await callAuthWorker(ctx.env, "/api/store-admin/context", {
      method: "GET",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookiesB.sessionToken,
    });
    assert.equal(ownerBContext.status, 200);

    // Repeated logout with revoked session returns 401
    const repeatLogout = await callAuthWorker(ctx.env, "/api/auth/logout", {
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
    });
    assert.equal(repeatLogout.status, 401);

    const activeBSessions = await ctx.db.select().from(sessions).where(eq(sessions.userId, "usr_owner_b"));
    assert.equal(activeBSessions.some((s) => s.revokedAt === null), true);
  } finally {
    ctx.close();
  }
});

test("AUTH-LOGOUT-002: Logout rejects missing session, invalid CSRF token, and untrusted origin", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const loginRes = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const cookies = extractAuthCookies(loginRes);

    const noSess = await callAuthWorker(ctx.env, "/api/auth/logout", {
      origin: "https://store-admin.webbharari.in",
    });
    assert.equal(noSess.status, 401);

    const badCsrf = await callAuthWorker(ctx.env, "/api/auth/logout", {
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: "wrong_csrf_token",
    });
    assert.equal(badCsrf.status, 403);

    const badOrigin = await callAuthWorker(ctx.env, "/api/auth/logout", {
      origin: "https://evil-attacker.example",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
    });
    assert.equal(badOrigin.status, 403);
  } finally {
    ctx.close();
  }
});

test("AUTH-LOGOUT-003: Rejects expired/arbitrary session tokens and records auth.logout audit log on valid logout", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const { auditLogs } = await import("../../backend/src/database/schema.ts");
    const fakeExpiredRes = await callAuthWorker(ctx.env, "/api/auth/logout", {
      origin: "https://store-admin.webbharari.in",
      sessionToken: "nonexistent_expired_token",
      csrfToken: "csrf_exp",
    });
    assert.equal(fakeExpiredRes.status, 401);

    const loginRes = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const cookies = extractAuthCookies(loginRes);
    const logoutRes = await callAuthWorker(ctx.env, "/api/auth/logout", {
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
    });
    assert.equal(logoutRes.status, 200);

    const logs = await ctx.db.select().from(auditLogs);
    assert.equal(logs.some((l) => l.action === "auth.logout" && l.actorUserId === "usr_owner_a"), true);
  } finally {
    ctx.close();
  }
});
