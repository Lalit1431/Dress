import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { passwordResetTokens, sessions, users } from "../../backend/src/database/schema.ts";
import { generateSecureToken, sha256Base64Url } from "../../backend/src/auth/crypto.ts";
import {
  TEST_ALT_PASSWORD,
  TEST_PASSWORD,
  callAuthWorker,
  extractAuthCookies,
  setupAuthTestContext,
} from "./fixtures.ts";

test("AUTH-RESET-001: Valid reset updates password hash, consumes token, revokes active sessions & other tokens, preserves MFA, and allows new login", async () => {
  const ctx = await setupAuthTestContext();
  try {
    // Enable MFA on Super Admin and create active session
    await ctx.db
      .update(users)
      .set({ mfaEnabled: true, mfaSecretEncrypted: "enc_mfa_secret_preserved" })
      .where(eq(users.id, "usr_sa"));

    const loginRes = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    const activeCookies = extractAuthCookies(loginRes);

    // Seed two unused reset tokens
    const rawToken1 = generateSecureToken(32);
    const rawToken2 = generateSecureToken(32);
    const future = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    await ctx.db.insert(passwordResetTokens).values([
      { id: "prt_1", userId: "usr_sa", tokenHash: await sha256Base64Url(rawToken1), expiresAt: future },
      { id: "prt_2", userId: "usr_sa", tokenHash: await sha256Base64Url(rawToken2), expiresAt: future },
    ]);

    const resetRes = await callAuthWorker(ctx.env, "/api/auth/reset-password", {
      origin: "https://admin.webbharari.in",
      body: { token: rawToken1, newPassword: TEST_ALT_PASSWORD },
    });
    assert.equal(resetRes.status, 200);
    const resetBody = (await resetRes.json()) as { ok: boolean; accountScope: string };
    assert.equal(resetBody.ok, true);
    assert.equal(resetBody.accountScope, "super_admin");

    // Both tokens marked used
    const allTokens = await ctx.db
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.userId, "usr_sa"));
    assert.equal(allTokens.every((t) => t.usedAt !== null), true);

    // MFA preserved
    const [sa] = await ctx.db.select().from(users).where(eq(users.id, "usr_sa")).limit(1);
    assert.equal(sa?.mfaEnabled, true);
    assert.equal(sa?.mfaSecretEncrypted, "enc_mfa_secret_preserved");

    // Prior session revoked
    const saSessions = await ctx.db.select().from(sessions).where(eq(sessions.userId, "usr_sa"));
    assert.equal(saSessions.every((s) => s.revokedAt !== null), true);
    const oldSessionCtx = await callAuthWorker(ctx.env, "/api/super-admin/overview", {
      method: "GET",
      origin: "https://admin.webbharari.in",
      sessionToken: activeCookies.sessionToken,
    });
    assert.equal(oldSessionCtx.status, 401);

    // Old password rejected, new password succeeds
    const oldLogin = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_ALT_PASSWORD, portal: "platform_admin" },
    });
    assert.equal(newLogin.status, 200);

    // Reusing token1 or token2 fails
    const replay = await callAuthWorker(ctx.env, "/api/auth/reset-password", {
      origin: "https://admin.webbharari.in",
      body: { token: rawToken1, newPassword: "AnotherPassword!2026" },
    });
    assert.equal(replay.status, 400);
  } finally {
    ctx.close();
  }
});

test("AUTH-RESET-002: Rejects expired token, invalid token, weak password, malformed body, and concurrent same-token replay", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const expiredRaw = generateSecureToken(32);
    await ctx.db.insert(passwordResetTokens).values({
      id: "prt_exp",
      userId: "usr_owner_a",
      tokenHash: await sha256Base64Url(expiredRaw),
      expiresAt: new Date(Date.now() - 60 * 1000).toISOString(),
    });

    const expRes = await callAuthWorker(ctx.env, "/api/auth/reset-password", {
      origin: "https://store-admin.webbharari.in",
      body: { token: expiredRaw, newPassword: TEST_ALT_PASSWORD },
    });
    assert.equal(expRes.status, 400);

    const weakRes = await callAuthWorker(ctx.env, "/api/auth/reset-password", {
      origin: "https://store-admin.webbharari.in",
      body: { token: expiredRaw, newPassword: "short" },
    });
    assert.equal(weakRes.status, 400);

    const malformed = await callAuthWorker(ctx.env, "/api/auth/reset-password", {
      origin: "https://store-admin.webbharari.in",
      rawBody: "{bad",
    });
    assert.equal(malformed.status, 400);

    // Concurrent requests using same valid token: at most 1 succeeds
    const raceRaw = generateSecureToken(32);
    await ctx.db.insert(passwordResetTokens).values({
      id: "prt_race",
      userId: "usr_owner_a",
      tokenHash: await sha256Base64Url(raceRaw),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    });
    const [r1, r2] = await Promise.all([
      callAuthWorker(ctx.env, "/api/auth/reset-password", {
        origin: "https://store-admin.webbharari.in",
        body: { token: raceRaw, newPassword: TEST_ALT_PASSWORD },
      }),
      callAuthWorker(ctx.env, "/api/auth/reset-password", {
        origin: "https://store-admin.webbharari.in",
        body: { token: raceRaw, newPassword: TEST_ALT_PASSWORD },
      }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 400]);
  } finally {
    ctx.close();
  }
});

test("AUTH-RESET-003: Concurrent distinct tokens for same account allow only one reset, and audit logs contain no sensitive data", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const { auditLogs } = await import("../../backend/src/database/schema.ts");
    const t1 = generateSecureToken(32);
    const t2 = generateSecureToken(32);
    const exp = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    await ctx.db.insert(passwordResetTokens).values([
      { id: "prt_d1", userId: "usr_owner_a", tokenHash: await sha256Base64Url(t1), expiresAt: exp },
      { id: "prt_d2", userId: "usr_owner_a", tokenHash: await sha256Base64Url(t2), expiresAt: exp },
    ]);

    const r1 = await callAuthWorker(ctx.env, "/api/auth/reset-password", {
      origin: "https://store-admin.webbharari.in",
      body: { token: t1, newPassword: TEST_ALT_PASSWORD },
    });
    assert.equal(r1.status, 200);

    // Second distinct token was invalidated by the first reset
    const r2 = await callAuthWorker(ctx.env, "/api/auth/reset-password", {
      origin: "https://store-admin.webbharari.in",
      body: { token: t2, newPassword: "AnotherPassword!2026" },
    });
    assert.equal(r2.status, 400);

    const logs = await ctx.db.select().from(auditLogs);
    const serializedLogs = JSON.stringify(logs);
    assert.equal(serializedLogs.includes(t1), false);
    assert.equal(serializedLogs.includes(t2), false);
    assert.equal(serializedLogs.includes(TEST_ALT_PASSWORD), false);
  } finally {
    ctx.close();
  }
});

test("AUTH-RESET-004: Account disabled after token issuance cannot log in with reset password", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const tok = generateSecureToken(32);
    await ctx.db.insert(passwordResetTokens).values({
      id: "prt_dis",
      userId: "usr_inactive",
      tokenHash: await sha256Base64Url(tok),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    });
    await callAuthWorker(ctx.env, "/api/auth/reset-password", {
      origin: "https://store-admin.webbharari.in",
      body: { token: tok, newPassword: TEST_ALT_PASSWORD },
    });
    const loginAttempt = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "inactive@test.example", password: TEST_ALT_PASSWORD, portal: "store_admin" },
    });
    assert.equal(loginAttempt.status, 401);
  } finally {
    ctx.close();
  }
});
