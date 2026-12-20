import assert from "node:assert/strict";
import test from "node:test";
import { generateTotpCode } from "../../backend/src/auth/crypto.ts";
import {
  TEST_ALT_PASSWORD,
  TEST_PASSWORD,
  callAuthWorker,
  extractAuthCookies,
  setupAuthTestContext,
  withMockedGlobalFetch,
} from "./fixtures.ts";

test("AUTH-INT-001: End-to-end Super Admin login -> MFA enroll/verify -> authorized overview -> logout", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const login = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in", password: TEST_PASSWORD, portal: "platform_admin" },
    });
    assert.equal(login.status, 200);
    const cookies = extractAuthCookies(login);

    const enroll = await callAuthWorker(ctx.env, "/api/auth/mfa/enroll", {
      origin: "https://admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
    });
    assert.equal(enroll.status, 200);
    const { otpAuthUri } = (await enroll.json()) as { otpAuthUri: string };
    const secretBase32 = new URL(otpAuthUri).searchParams.get("secret") ?? "";

    const code = await generateTotpCode(secretBase32, Date.now());
    const verify = await callAuthWorker(ctx.env, "/api/auth/mfa/verify", {
      origin: "https://admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: { code },
    });
    assert.equal(verify.status, 200);
    const verifiedCookies = extractAuthCookies(verify);

    const overview = await callAuthWorker(ctx.env, "/api/super-admin/overview", {
      method: "GET",
      origin: "https://admin.webbharari.in",
      sessionToken: verifiedCookies.sessionToken,
    });
    assert.equal(overview.status, 200);

    const logout = await callAuthWorker(ctx.env, "/api/auth/logout", {
      origin: "https://admin.webbharari.in",
      sessionToken: verifiedCookies.sessionToken,
      csrfToken: verifiedCookies.csrfToken,
    });
    assert.equal(logout.status, 200);

    const afterLogout = await callAuthWorker(ctx.env, "/api/super-admin/overview", {
      method: "GET",
      origin: "https://admin.webbharari.in",
      sessionToken: cookies.sessionToken,
    });
    assert.equal(afterLogout.status, 401);
  } finally {
    ctx.close();
  }
});

test("AUTH-INT-002: End-to-end Store Owner forgot-password -> mocked Gmail -> reset-password -> new login & old session rejection", async () => {
  const ctx = await setupAuthTestContext({
    GMAIL_CLIENT_ID: "cid",
    GMAIL_CLIENT_SECRET: "csec",
    GMAIL_REFRESH_TOKEN: "rtok",
  });
  let extractedToken = "";

  try {
    // Active session prior to reset
    const preLogin = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const oldCookies = extractAuthCookies(preLogin);

    await withMockedGlobalFetch(
      async (input, init) => {
        const url = String(input);
        if (url.includes("oauth2.googleapis.com/token")) {
          return new Response(JSON.stringify({ access_token: "tok" }), { status: 200 });
        }
        if (url.includes("gmail.googleapis.com/gmail/v1/users/me/messages/send")) {
          const raw = (JSON.parse(String(init?.body ?? "{}")) as { raw: string }).raw;
          const decoded = Buffer.from(raw.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
          const match = decoded.match(/mode=reset&token=([A-Za-z0-9_-]+)/);
          if (match?.[1]) extractedToken = decodeURIComponent(match[1]);
          return new Response(JSON.stringify({ id: "msg_reset" }), { status: 200 });
        }
        return new Response("Not Found", { status: 404 });
      },
      async () => {
        const forgotRes = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
          origin: "https://store-admin.webbharari.in",
          body: { email: "ownera@test.example" },
        });
        assert.equal(forgotRes.status, 200);
      }
    );

    assert.ok(extractedToken.length > 16);

    const resetRes = await callAuthWorker(ctx.env, "/api/auth/reset-password", {
      origin: "https://store-admin.webbharari.in",
      body: { token: extractedToken, newPassword: TEST_ALT_PASSWORD },
    });
    assert.equal(resetRes.status, 200);

    // Old session rejected
    const oldSessionCheck = await callAuthWorker(ctx.env, "/api/store-admin/context", {
      method: "GET",
      origin: "https://store-admin.webbharari.in",
      sessionToken: oldCookies.sessionToken,
    });
    assert.equal(oldSessionCheck.status, 401);

    // New password login succeeds
    const newLogin = await callAuthWorker(ctx.env, "/api/auth/login", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "ownera@test.example", password: TEST_ALT_PASSWORD, portal: "store_admin" },
    });
    assert.equal(newLogin.status, 200);
  } finally {
    ctx.close();
  }
});

test("AUTH-INT-003: Cross-origin localhost ports (3001 & 3002 -> 8787) return expected CORS headers", async () => {
  const ctx = await setupAuthTestContext();
  try {
    for (const origin of ["http://localhost:3001", "http://localhost:3002"]) {
      const res = await callAuthWorker(ctx.env, "/api/auth/login", {
        host: "localhost:8787",
        origin,
        body: { email: "ownera@test.example", password: TEST_PASSWORD, portal: "store_admin" },
      });
      assert.equal(res.headers.get("access-control-allow-origin"), origin);
      assert.equal(res.headers.get("access-control-allow-credentials"), "true");
    }
  } finally {
    ctx.close();
  }
});
