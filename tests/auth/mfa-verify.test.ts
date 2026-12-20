import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { sessions, users } from "../../backend/src/database/schema.ts";
import { generateTotpCode } from "../../backend/src/auth/crypto.ts";
import {
  TEST_PASSWORD,
  callAuthWorker,
  extractAuthCookies,
  setupAuthTestContext,
} from "./fixtures.ts";

test("AUTH-MFA-VERIFY-001: Valid TOTP activates MFA, unlocks Super Admin APIs, and enforces MFA bypass prevention", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const loginRes = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    const cookies = extractAuthCookies(loginRes);

    // Super Admin API blocked before MFA verification
    const preMfaOverview = await callAuthWorker(ctx.env, "/api/super-admin/overview", {
      method: "GET",
      origin: "https://admin.webbharari.in",
      sessionToken: cookies.sessionToken,
    });
    assert.equal(preMfaOverview.status, 403);

    // Verify before enrollment fails
    const unEnrolledVerify = await callAuthWorker(ctx.env, "/api/auth/mfa/verify", {
      origin: "https://admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: { code: "123456" },
    });
    assert.equal(unEnrolledVerify.status, 400);

    // Enroll then verify with valid TOTP
    const enrollRes = await callAuthWorker(ctx.env, "/api/auth/mfa/enroll", {
      origin: "https://admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
    });
    const { otpAuthUri } = (await enrollRes.json()) as { otpAuthUri: string };
    const secretBase32 = new URL(otpAuthUri).searchParams.get("secret") ?? "";
    const code = await generateTotpCode(secretBase32, Date.now());

    // Malformed & wrong codes rejected
    const badCode = await callAuthWorker(ctx.env, "/api/auth/mfa/verify", {
      origin: "https://admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: { code: "000000" },
    });
    if (code !== "000000") {
      assert.equal(badCode.status, 401);
    }

    const malformed = await callAuthWorker(ctx.env, "/api/auth/mfa/verify", {
      origin: "https://admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: { code: "abc" },
    });
    assert.equal(malformed.status, 401);

    const verifyRes = await callAuthWorker(ctx.env, "/api/auth/mfa/verify", {
      origin: "https://admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: { code },
    });
    assert.equal(verifyRes.status, 200);
    const verifiedCookies = extractAuthCookies(verifyRes);

    const [sa] = await ctx.db.select().from(users).where(eq(users.id, "usr_sa")).limit(1);
    assert.equal(sa?.mfaEnabled, true);
    const [ses] = await ctx.db.select().from(sessions).where(eq(sessions.userId, "usr_sa")).limit(1);
    assert.equal(ses?.mfaVerified, true);

    // Super Admin API succeeds after MFA verification
    const postMfaOverview = await callAuthWorker(ctx.env, "/api/super-admin/overview", {
      method: "GET",
      origin: "https://admin.webbharari.in",
      sessionToken: verifiedCookies.sessionToken,
    });
    assert.equal(postMfaOverview.status, 200);
  } finally {
    ctx.close();
  }
});

test("AUTH-MFA-VERIFY-002: Rejects unauthenticated, Store Owner, and brute-force TOTP attempts", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const noSess = await callAuthWorker(ctx.env, "/api/auth/mfa/verify", {
      origin: "https://admin.webbharari.in",
      body: { code: "123456" },
    });
    assert.equal(noSess.status, 401);

    const loginOwner = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const ownerCookies = extractAuthCookies(loginOwner);
    const ownerVerify = await callAuthWorker(ctx.env, "/api/auth/mfa/verify", {
      origin: "https://admin.webbharari.in",
      sessionToken: ownerCookies.sessionToken,
      csrfToken: ownerCookies.csrfToken,
      body: { code: "123456" },
    });
    assert.equal(ownerVerify.status, 401);

    // Brute-force TOTP verification triggers 429 rate limit
    const loginSa = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    const saCookies = extractAuthCookies(loginSa);
    await callAuthWorker(ctx.env, "/api/auth/mfa/enroll", {
      origin: "https://admin.webbharari.in",
      sessionToken: saCookies.sessionToken,
      csrfToken: saCookies.csrfToken,
    });

    let hit429 = false;
    for (let i = 0; i < 10; i += 1) {
      const r = await callAuthWorker(ctx.env, "/api/auth/mfa/verify", {
        origin: "https://admin.webbharari.in",
        sessionToken: saCookies.sessionToken,
        csrfToken: saCookies.csrfToken,
        body: { code: "999999" },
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

test("AUTH-MFA-VERIFY-003: Rejects expired TOTP codes outside the valid time window", async () => {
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
    const { otpAuthUri } = (await enrollRes.json()) as { otpAuthUri: string };
    const secretBase32 = new URL(otpAuthUri).searchParams.get("secret") ?? "";

    // Code generated 2 minutes ago is outside the +-30s TOTP window
    const expiredCode = await generateTotpCode(secretBase32, Date.now() - 120_000);
    const currentCode = await generateTotpCode(secretBase32, Date.now());
    if (expiredCode !== currentCode) {
      const res = await callAuthWorker(ctx.env, "/api/auth/mfa/verify", {
        origin: "https://admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: { code: expiredCode },
      });
      assert.equal(res.status, 401);
    }
  } finally {
    ctx.close();
  }
});

test("AUTH-MFA-VERIFY-004: Prevents same-window TOTP code replay across sessions and concurrent requests", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const login1 = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    const login2 = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    const c1 = extractAuthCookies(login1);
    const c2 = extractAuthCookies(login2);

    const enrollRes = await callAuthWorker(ctx.env, "/api/auth/mfa/enroll", {
      origin: "https://admin.webbharari.in",
      sessionToken: c1.sessionToken,
      csrfToken: c1.csrfToken,
    });
    const { otpAuthUri } = (await enrollRes.json()) as { otpAuthUri: string };
    const secretBase32 = new URL(otpAuthUri).searchParams.get("secret") ?? "";
    const code = await generateTotpCode(secretBase32, Date.now());

    // Concurrent verification across two sessions with the same TOTP code: only one may succeed
    const [r1, r2] = await Promise.all([
      callAuthWorker(ctx.env, "/api/auth/mfa/verify", {
        origin: "https://admin.webbharari.in",
        sessionToken: c1.sessionToken,
        csrfToken: c1.csrfToken,
        body: { code },
      }),
      callAuthWorker(ctx.env, "/api/auth/mfa/verify", {
        origin: "https://admin.webbharari.in",
        sessionToken: c2.sessionToken,
        csrfToken: c2.csrfToken,
        body: { code },
      }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 401]);
  } finally {
    ctx.close();
  }
});

test("AUTH-MFA-VERIFY-005: Rejects sequential same-window replay and previously accepted time-step, and keeps losing session unverified", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const login1 = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    const login2 = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    const c1 = extractAuthCookies(login1);
    const c2 = extractAuthCookies(login2);

    // Existing user starts with NULL replay state
    const [beforeEnroll] = await ctx.db.select().from(users).where(eq(users.id, "usr_sa")).limit(1);
    assert.equal(beforeEnroll?.mfaLastVerifiedStep, null);

    const enrollRes = await callAuthWorker(ctx.env, "/api/auth/mfa/enroll", {
      origin: "https://admin.webbharari.in",
      sessionToken: c1.sessionToken,
      csrfToken: c1.csrfToken,
    });
    const { otpAuthUri } = (await enrollRes.json()) as { otpAuthUri: string };
    const secretBase32 = new URL(otpAuthUri).searchParams.get("secret") ?? "";
    const nowMs = Date.now();
    const code = await generateTotpCode(secretBase32, nowMs);

    // First valid verification succeeds and records mfa_last_verified_step
    const first = await callAuthWorker(ctx.env, "/api/auth/mfa/verify", {
      origin: "https://admin.webbharari.in",
      sessionToken: c1.sessionToken,
      csrfToken: c1.csrfToken,
      body: { code },
    });
    assert.equal(first.status, 200);
    const [afterFirst] = await ctx.db.select().from(users).where(eq(users.id, "usr_sa")).limit(1);
    assert.equal(typeof afterFirst?.mfaLastVerifiedStep, "number");

    // Sequential same-window replay on session 2 fails with 401 and keeps session 2 unverified
    const replay = await callAuthWorker(ctx.env, "/api/auth/mfa/verify", {
      origin: "https://admin.webbharari.in",
      sessionToken: c2.sessionToken,
      csrfToken: c2.csrfToken,
      body: { code },
    });
    assert.equal(replay.status, 401);

    const c2Overview = await callAuthWorker(ctx.env, "/api/super-admin/overview", {
      method: "GET",
      origin: "https://admin.webbharari.in",
      sessionToken: c2.sessionToken,
    });
    assert.equal(c2Overview.status, 403);

    // Previously accepted (step - 1) code within +-1 tolerance window is also rejected
    const prevStepCode = await generateTotpCode(secretBase32, nowMs - 30_000);
    const prevStepRes = await callAuthWorker(ctx.env, "/api/auth/mfa/verify", {
      origin: "https://admin.webbharari.in",
      sessionToken: c2.sessionToken,
      csrfToken: c2.csrfToken,
      body: { code: prevStepCode },
    });
    assert.equal(prevStepRes.status, 401);
  } finally {
    ctx.close();
  }
});

test("AUTH-MFA-VERIFY-006: Accepts next valid time-step deterministically and resets replay state on MFA secret replacement", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const { handleSuperAdminMfaVerify } = await import("../../backend/src/auth/service.ts");
    const { getHostConfigFromEnv } = await import("../../backend/src/middleware/host-classifier.ts");
    const { lookupTenantDomainOutcome } = await import("../../backend/src/database/tenant.ts");

    const login1 = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    const login2 = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    const c1 = extractAuthCookies(login1);
    const c2 = extractAuthCookies(login2);

    const enrollRes = await callAuthWorker(ctx.env, "/api/auth/mfa/enroll", {
      origin: "https://admin.webbharari.in",
      sessionToken: c1.sessionToken,
      csrfToken: c1.csrfToken,
    });
    const { otpAuthUri } = (await enrollRes.json()) as { otpAuthUri: string };
    const secretBase32 = new URL(otpAuthUri).searchParams.get("secret") ?? "";

    // Replacing unenabled MFA secret resets mfaLastVerifiedStep to null
    await ctx.db.update(users).set({ mfaLastVerifiedStep: 12345 }).where(eq(users.id, "usr_sa"));
    const reEnroll = await callAuthWorker(ctx.env, "/api/auth/mfa/enroll", {
      origin: "https://admin.webbharari.in",
      sessionToken: c1.sessionToken,
      csrfToken: c1.csrfToken,
    });
    assert.equal(reEnroll.status, 200);
    const { otpAuthUri: otpAuthUri2 } = (await reEnroll.json()) as { otpAuthUri: string };
    const secret2 = new URL(otpAuthUri2).searchParams.get("secret") ?? "";
    const [afterReEnroll] = await ctx.db.select().from(users).where(eq(users.id, "usr_sa")).limit(1);
    assert.equal(afterReEnroll?.mfaLastVerifiedStep, null);

    // Deterministic step t0 succeeds, then step t0 + 30_000 (next time-step) succeeds on session 2
    const t0 = 1_700_000_000_000;
    const t1 = t0 + 30_000;
    const hostConfig = getHostConfigFromEnv({
      PLATFORM_PRIMARY_HOSTS: "api.webbharari.in,admin.webbharari.in",
    });

    const v0 = await handleSuperAdminMfaVerify(
      {
        db: ctx.db,
        requestUrl: "https://api.webbharari.in/api/auth/mfa/verify",
        hostHeader: "api.webbharari.in",
        headers: new Headers({
          cookie: `__Host-ddo_session=${encodeURIComponent(c1.sessionToken ?? "")}`,
          "x-csrf-token": c1.csrfToken ?? "",
        }),
        hostConfig,
        resolveTenantByHost: (h) => lookupTenantDomainOutcome(ctx.db, h),
        mfaEncryptionKey: String(ctx.env.AUTH_MFA_ENCRYPTION_KEY),
        nowMs: t0,
      },
      { code: await generateTotpCode(secret2, t0) }
    );
    assert.equal(v0.status, 200);

    const v1 = await handleSuperAdminMfaVerify(
      {
        db: ctx.db,
        requestUrl: "https://api.webbharari.in/api/auth/mfa/verify",
        hostHeader: "api.webbharari.in",
        headers: new Headers({
          cookie: `__Host-ddo_session=${encodeURIComponent(c2.sessionToken ?? "")}`,
          "x-csrf-token": c2.csrfToken ?? "",
        }),
        hostConfig,
        resolveTenantByHost: (h) => lookupTenantDomainOutcome(ctx.db, h),
        mfaEncryptionKey: String(ctx.env.AUTH_MFA_ENCRYPTION_KEY),
        nowMs: t1,
      },
      { code: await generateTotpCode(secret2, t1) }
    );
    assert.equal(v1.status, 200);
  } finally {
    ctx.close();
  }
});
