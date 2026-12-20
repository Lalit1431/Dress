import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { users } from "../../backend/src/database/schema.ts";
import {
  TEST_PASSWORD,
  callAuthWorker,
  extractAuthCookies,
  setupAuthTestContext,
} from "./fixtures.ts";

test("AUTH-MFA-ENROLL-001: Super Admin enrolls TOTP MFA, persists encrypted secret, and blocks silent overwrite once enabled", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const loginRes = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    const cookies = extractAuthCookies(loginRes);

    const enrollRes = await callAuthWorker(ctx.env, "/api/auth/mfa/enroll", {
      origin: "https://admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
    });
    assert.equal(enrollRes.status, 200);
    const body = (await enrollRes.json()) as { ok: boolean; otpAuthUri: string };
    assert.equal(body.ok, true);
    assert.ok(body.otpAuthUri.startsWith("otpauth://totp/"));
    const secretBase32 = new URL(body.otpAuthUri).searchParams.get("secret") ?? "";
    assert.ok(secretBase32.length >= 16);

    const [sa] = await ctx.db.select().from(users).where(eq(users.id, "usr_sa")).limit(1);
    assert.ok(sa?.mfaSecretEncrypted);
    assert.notEqual(sa?.mfaSecretEncrypted, secretBase32);

    // Enable MFA flag and verify repeated enrollment is blocked
    await ctx.db.update(users).set({ mfaEnabled: true }).where(eq(users.id, "usr_sa"));
    const repeatEnroll = await callAuthWorker(ctx.env, "/api/auth/mfa/enroll", {
      origin: "https://admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
    });
    assert.equal(repeatEnroll.status, 403);
  } finally {
    ctx.close();
  }
});

test("AUTH-MFA-ENROLL-002: Rejects Store Owner, missing session, and invalid CSRF on MFA enroll", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const noSess = await callAuthWorker(ctx.env, "/api/auth/mfa/enroll", {
      origin: "https://admin.webbharari.in",
    });
    assert.equal(noSess.status, 401);

    const loginOwner = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const ownerCookies = extractAuthCookies(loginOwner);

    const storeOwnerEnroll = await callAuthWorker(ctx.env, "/api/auth/mfa/enroll", {
      origin: "https://admin.webbharari.in",
      sessionToken: ownerCookies.sessionToken,
      csrfToken: ownerCookies.csrfToken,
    });
    assert.equal(storeOwnerEnroll.status, 401);

    const loginSa = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    const saCookies = extractAuthCookies(loginSa);

    const badCsrf = await callAuthWorker(ctx.env, "/api/auth/mfa/enroll", {
      origin: "https://admin.webbharari.in",
      sessionToken: saCookies.sessionToken,
      csrfToken: "invalid_csrf",
    });
    assert.equal(badCsrf.status, 403);
  } finally {
    ctx.close();
  }
});

test("AUTH-MFA-ENROLL-003: Records audit log without secret leakage and enforces MFA enrollment rate limiting", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const { auditLogs } = await import("../../backend/src/database/schema.ts");
    const loginRes = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    const cookies = extractAuthCookies(loginRes);

    const enrollRes = await callAuthWorker(ctx.env, "/api/auth/mfa/enroll", {
      origin: "https://admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
    });
    assert.equal(enrollRes.status, 200);
    const { otpAuthUri } = (await enrollRes.json()) as { otpAuthUri: string };
    const secretBase32 = new URL(otpAuthUri).searchParams.get("secret") ?? "";

    const logs = await ctx.db.select().from(auditLogs);
    const enrollLog = logs.find((l) => l.action === "auth.mfa.enroll_initiated");
    assert.ok(enrollLog);
    assert.equal(JSON.stringify(enrollLog).includes(secretBase32), false);

    let hit429 = false;
    for (let i = 0; i < 12; i += 1) {
      const r = await callAuthWorker(ctx.env, "/api/auth/mfa/enroll", {
        origin: "https://admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
      });
      if (r.status === 429) {
        hit429 = true;
        break;
      }
    }
    assert.equal(hit429, true);
  } finally {
    ctx.close();
  }
});
