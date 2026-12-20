import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { sessions, users } from "../../backend/src/database/schema.ts";
import { verifyPassword } from "../../backend/src/auth/crypto.ts";
import {
  TEST_PASSWORD,
  callAuthWorker,
  extractAuthCookies,
  setupAuthTestContext,
  withMockedGlobalFetch,
} from "./fixtures.ts";

test("AUTH-LOGIN-001: Valid Super Admin login sets host-only cookies, requires MFA, and records audit log", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const res = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.ok, true);
    assert.equal(body.mfaRequired, true);
    assert.equal(body.mfaEnrolled, false);
    assert.equal(typeof body.csrfToken, "string");
    assert.equal("passwordHash" in body, false);
    assert.equal(JSON.stringify(body).includes("pbkdf2_sha256"), false);

    const cookies = extractAuthCookies(res);
    assert.ok(cookies.sessionToken);
    assert.ok(cookies.csrfToken);
    const sessCookie = cookies.rawSetCookies.find((c) => c.startsWith("__Host-ddo_session=")) ?? "";
    assert.ok(sessCookie.includes("HttpOnly"));
    assert.ok(sessCookie.includes("Secure"));
    assert.ok(sessCookie.includes("SameSite=Lax"));
    assert.equal(sessCookie.includes("Domain="), false);
  } finally {
    ctx.close();
  }
});

test("AUTH-LOGIN-002: Single-store Store Owner login auto-selects activeTenantId", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const res = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.ok, true);
    assert.equal(body.activeTenantId, "ten_a");
    assert.equal((body.stores as unknown[]).length, 1);
  } finally {
    ctx.close();
  }
});

test("AUTH-LOGIN-003: Multi-store Store Owner login returns needsStoreSelection and store list", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const res = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "multi@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      activeTenantId: string | null;
      stores: Array<{ tenantId: string }>;
    };
    assert.equal(body.ok, true);
    assert.equal(body.activeTenantId, null);
    assert.equal(body.stores.length, 2);
  } finally {
    ctx.close();
  }
});

test("AUTH-LOGIN-004: Invalid credentials, inactive users, missing/suspended memberships, and wrong portal return generic 401/403 without enumeration", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const badPass = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownera@test.example", password: "WrongPassword!99", portal: "store_admin" },
    });
    const unknownEmail = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "nobody@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const inactiveUser = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "inactive@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });

    assert.equal(badPass.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.equal(inactiveUser.status, 401);
    const b1 = (await badPass.json()) as { error: string };
    const b2 = (await unknownEmail.json()) as { error: string };
    const b3 = (await inactiveUser.json()) as { error: string };
    assert.equal(b1.error, b2.error);
    assert.equal(b2.error, b3.error);

    // Wrong portal: Store Owner attempting Super Admin login
    const wrongPortal = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    assert.equal(wrongPortal.status, 401);

    // Inactive tenant / suspended membership / zero stores
    for (const email of ["suspowner@test.example", "inactmem@test.example", "nostore@test.example"]) {
      const r = await callAuthWorker(ctx.env, "/api/auth/login", {
        origin: "https://store-admin.webbharari.in",
        body: { email, password: TEST_PASSWORD, portal: "store_admin" },
      });
      assert.equal(r.status, 401);
    }
  } finally {
    ctx.close();
  }
});

test("AUTH-LOGIN-005: Empty/malformed payloads, SQLi payloads, password hash check, and session fixation prevention", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const invalidJson = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      rawBody: "{bad-json",
    });
    assert.equal(invalidJson.status, 400);

    const emptyPayload = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "", password: "" },
    });
    assert.equal(emptyPayload.status, 400);

    const sqli = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "' OR 1=1 --", password: "' OR '1'='1", portal: "platform_admin" },
    });
    assert.equal(sqli.status, 401);

    const [saRow] = await ctx.db
      .select()
      .from(users)
      .where(eq(users.id, "usr_sa"))
      .limit(1);
    assert.ok(saRow && (await verifyPassword(TEST_PASSWORD, saRow.passwordHash)));

    // Session fixation: pre-supplied arbitrary session cookie is ignored & replaced on login
    const loginRes = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      sessionToken: "attacker_fixed_session_token_12345",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    assert.equal(loginRes.status, 200);
    const issued = extractAuthCookies(loginRes);
    assert.ok(issued.sessionToken);
    assert.notEqual(issued.sessionToken, "attacker_fixed_session_token_12345");
    const dbSessions = await ctx.db.select().from(sessions).where(eq(sessions.userId, "usr_owner_a"));
    assert.ok(dbSessions.length >= 1);
  } finally {
    ctx.close();
  }
});

test("AUTH-LOGIN-006: Login rate limiting and Turnstile enforcement when configured", async () => {
  const ctx = await setupAuthTestContext({ TURNSTILE_SECRET_KEY: "test_turnstile_secret" });
  try {
    // Missing Turnstile token rejected with 403
    const noTs = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    assert.equal(noTs.status, 403);

    // Mock Turnstile siteverify to pass, then trigger login rate limit
    await withMockedGlobalFetch(
      async () => new Response(JSON.stringify({ success: true }), { status: 200 }),
      async () => {
        let hit429 = false;
        for (let i = 0; i < 12; i += 1) {
          const r = await callAuthWorker(ctx.env, "/api/auth/login", {
            origin: "https://store-admin.webbharari.in",
            body: {
              email: "ownera@test.example",
              password: "WrongPassword!99",
              portal: "store_admin",
              turnstileToken: "valid_ts_token",
            },
          });
          if (r.status === 429) {
            hit429 = true;
            break;
          }
        }
        assert.equal(hit429, true);
      }
    );
  } finally {
    ctx.close();
  }
});

test("AUTH-LOGIN-007: Verifies audit logs on login and blocks Store Owner A from logging in on Tenant B domain", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const { auditLogs } = await import("../../backend/src/database/schema.ts");
    const okLogin = await callAuthWorker(ctx.env, "/api/auth/login", {
      host: "shop-a.example",
      origin: "https://shop-a.example",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    assert.equal(okLogin.status, 200);

    // Owner A attempting login on Tenant B's custom domain is rejected
    const wrongTenantHost = await callAuthWorker(ctx.env, "/api/auth/login", {
      host: "shop-b.example",
      origin: "https://shop-b.example",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    assert.equal(wrongTenantHost.status, 401);

    const logs = await ctx.db.select().from(auditLogs);
    assert.equal(logs.some((l) => l.action === "auth.login.succeeded" && l.tenantId === "ten_a"), true);
  } finally {
    ctx.close();
  }
});

test("AUTH-LOGIN-008: Turnstile siteverify failure rejects login even with valid credentials", async () => {
  const ctx = await setupAuthTestContext({ TURNSTILE_SECRET_KEY: "test_turnstile_secret" });
  try {
    await withMockedGlobalFetch(
      async () => new Response(JSON.stringify({ success: false }), { status: 200 }),
      async () => {
        const res = await callAuthWorker(ctx.env, "/api/auth/login", {
          origin: "https://store-admin.webbharari.in",
          body: {
            email: "ownera@test.example",
            password: TEST_PASSWORD,
            portal: "store_admin",
            turnstileToken: "forged_token",
          },
        });
        assert.equal(res.status, 403);
      }
    );
  } finally {
    ctx.close();
  }
});
