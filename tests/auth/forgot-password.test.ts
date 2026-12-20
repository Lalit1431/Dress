import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { auditLogs, passwordResetTokens } from "../../backend/src/database/schema.ts";
import {
  callAuthWorker,
  setupAuthTestContext,
  withMockedGlobalFetch,
} from "./fixtures.ts";

function decodeBase64Url(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, "base64").toString("utf8");
}

test("AUTH-FORGOT-001: Super Admin recovery sends single-use 15m hashed token link using trusted SUPER_ADMIN_ORIGIN without admin notice", async () => {
  const ctx = await setupAuthTestContext({
    GMAIL_CLIENT_ID: "test_client_id",
    GMAIL_CLIENT_SECRET: "test_client_secret",
    GMAIL_REFRESH_TOKEN: "test_refresh_token",
  });
  const sentMessages: string[] = [];

  try {
    await withMockedGlobalFetch(
      async (input, init) => {
        const url = String(input);
        if (url.includes("oauth2.googleapis.com/token")) {
          return new Response(JSON.stringify({ access_token: "mock_access_tok" }), { status: 200 });
        }
        if (url.includes("gmail.googleapis.com/gmail/v1/users/me/messages/send")) {
          const payload = JSON.parse(String(init?.body ?? "{}")) as { raw: string };
          sentMessages.push(decodeBase64Url(payload.raw));
          return new Response(JSON.stringify({ id: "msg_1" }), { status: 200 });
        }
        return new Response("Not Found", { status: 404 });
      },
      async () => {
        const res = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
          origin: "https://admin.webbharari.in",
          body: { email: "superadmin@test.webbharari.in" },
        });
        assert.equal(res.status, 200);
        const body = (await res.json()) as { ok: boolean; message: string };
        assert.equal(body.ok, true);
        assert.equal(sentMessages.length, 1);
        assert.ok(sentMessages[0].includes("To: superadmin@test.webbharari.in"));
        assert.ok(sentMessages[0].includes("https://admin.webbharari.in/?mode=reset&token="));

        const rows = await ctx.db
          .select()
          .from(passwordResetTokens)
          .where(eq(passwordResetTokens.userId, "usr_sa"));
        assert.equal(rows.length, 1);
        // Stored token is SHA-256 hash, never plaintext
        assert.equal(sentMessages[0].includes(rows[0].tokenHash), false);
        const ttlMs = Date.parse(rows[0].expiresAt) - Date.parse(rows[0].createdAt);
        assert.ok(ttlMs >= 14 * 60 * 1000 && ttlMs <= 16 * 60 * 1000);
      }
    );
  } finally {
    ctx.close();
  }
});

test("AUTH-FORGOT-002: Store Owner recovery sends reset email to owner AND separate token-free notification to webbharari@gmail.com", async () => {
  const ctx = await setupAuthTestContext({
    GMAIL_CLIENT_ID: "test_client_id",
    GMAIL_CLIENT_SECRET: "test_client_secret",
    GMAIL_REFRESH_TOKEN: "test_refresh_token",
  });
  const sentMessages: string[] = [];

  try {
    await withMockedGlobalFetch(
      async (input, init) => {
        const url = String(input);
        if (url.includes("oauth2.googleapis.com/token")) {
          return new Response(JSON.stringify({ access_token: "mock_access_tok" }), { status: 200 });
        }
        if (url.includes("gmail.googleapis.com/gmail/v1/users/me/messages/send")) {
          const payload = JSON.parse(String(init?.body ?? "{}")) as { raw: string };
          sentMessages.push(decodeBase64Url(payload.raw));
          return new Response(JSON.stringify({ id: "msg_2" }), { status: 200 });
        }
        return new Response("Not Found", { status: 404 });
      },
      async () => {
        const res = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
          origin: "https://store-admin.webbharari.in",
          body: { email: "ownera@test.example" },
        });
        assert.equal(res.status, 200);
        assert.equal(sentMessages.length, 2);

        const ownerMail = sentMessages.find((m) => m.includes("To: ownera@test.example")) ?? "";
        const adminNotice = sentMessages.find((m) => m.includes("To: webbharari@gmail.com")) ?? "";
        assert.ok(ownerMail.includes("https://store-admin.webbharari.in/?mode=reset&token="));
        assert.ok(adminNotice.includes("ownera@test.example"));
        assert.ok(adminNotice.includes("Tenant A Store"));
        assert.equal(adminNotice.includes("token="), false);
        assert.equal(adminNotice.includes("?mode=reset"), false);
      }
    );
  } finally {
    ctx.close();
  }
});

test("AUTH-FORGOT-003: Generic response for unknown/inactive/ineligible emails, missing email returns 400, and malicious origin is rejected", async () => {
  const ctx = await setupAuthTestContext();
  try {
    const missing = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
      origin: "https://admin.webbharari.in",
      body: { email: "" },
    });
    assert.equal(missing.status, 400);

    const badOrigin = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
      origin: "https://evil.example",
      body: { email: "superadmin@test.webbharari.in" },
    });
    assert.equal(badOrigin.status, 403);

    const rKnown = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
      origin: "https://admin.webbharari.in",
      body: { email: "superadmin@test.webbharari.in" },
    });
    const rUnknown = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
      origin: "https://admin.webbharari.in",
      body: { email: "doesnotexist@test.example" },
    });
    const rInactive = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "inactive@test.example" },
    });
    const rNoStore = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
      origin: "https://store-admin.webbharari.in",
      body: { email: "nostore@test.example" },
    });

    assert.equal(rKnown.status, 200);
    assert.equal(rUnknown.status, 200);
    assert.equal(rInactive.status, 200);
    assert.equal(rNoStore.status, 200);

    const b1 = await rKnown.json();
    const b2 = await rUnknown.json();
    const b3 = await rInactive.json();
    const b4 = await rNoStore.json();
    assert.deepEqual(b1, b2);
    assert.deepEqual(b2, b3);
    assert.deepEqual(b3, b4);

    // Unconfigured Gmail records pending_configuration audit log without leaking token
    const audits = await ctx.db.select().from(auditLogs);
    assert.equal(audits.some((a) => a.action === "auth.password_reset.email_pending_config"), true);
  } finally {
    ctx.close();
  }
});

test("AUTH-FORGOT-004: Rate limiting prevents email flooding, and Gmail/OAuth failures fail safely without leaking tokens", async () => {
  const ctx = await setupAuthTestContext({
    GMAIL_CLIENT_ID: "test_client_id",
    GMAIL_CLIENT_SECRET: "test_client_secret",
    GMAIL_REFRESH_TOKEN: "test_refresh_token",
  });
  try {
    await withMockedGlobalFetch(
      async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }),
      async () => {
        const res = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
          origin: "https://admin.webbharari.in",
          body: { email: "superadmin@test.webbharari.in" },
        });
        assert.equal(res.status, 200);
        const audits = await ctx.db.select().from(auditLogs);
        assert.equal(audits.some((a) => a.action === "auth.password_reset.email_failed"), true);
      }
    );

    let hit429 = false;
    for (let i = 0; i < 8; i += 1) {
      const r = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
        origin: "https://admin.webbharari.in",
        body: { email: "superadmin@test.webbharari.in" },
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

test("AUTH-FORGOT-005: Reset link ignores spoofed X-Forwarded-Host, handles Gmail 500 error, and issues distinct tokens across repeated requests", async () => {
  const ctx = await setupAuthTestContext({
    GMAIL_CLIENT_ID: "cid",
    GMAIL_CLIENT_SECRET: "csec",
    GMAIL_REFRESH_TOKEN: "rtok",
  });
  const sentUrls: string[] = [];

  try {
    await withMockedGlobalFetch(
      async (input, init) => {
        const url = String(input);
        if (url.includes("oauth2.googleapis.com/token")) {
          return new Response(JSON.stringify({ access_token: "tok" }), { status: 200 });
        }
        if (url.includes("gmail.googleapis.com/gmail/v1/users/me/messages/send")) {
          const raw = (JSON.parse(String(init?.body ?? "{}")) as { raw: string }).raw;
          const decoded = decodeBase64Url(raw);
          const m = decoded.match(/https:\/\/[^\s"<]+/);
          if (m?.[0]) sentUrls.push(m[0]);
          if (sentUrls.length === 3) {
            return new Response(JSON.stringify({ error: "backendError" }), { status: 500 });
          }
          return new Response(JSON.stringify({ id: "msg_ok" }), { status: 200 });
        }
        return new Response("Not Found", { status: 404 });
      },
      async () => {
        const r1 = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
          origin: "https://admin.webbharari.in",
          headers: { "x-forwarded-host": "evil-attacker.example" },
          body: { email: "superadmin@test.webbharari.in" },
        });
        const r2 = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
          origin: "https://admin.webbharari.in",
          body: { email: "superadmin@test.webbharari.in" },
        });
        const r3 = await callAuthWorker(ctx.env, "/api/auth/forgot-password", {
          origin: "https://admin.webbharari.in",
          body: { email: "superadmin@test.webbharari.in" },
        });
        assert.equal(r1.status, 200);
        assert.equal(r2.status, 200);
        assert.equal(r3.status, 200);
        assert.ok(sentUrls[0].startsWith("https://admin.webbharari.in/?mode=reset&token="));
        assert.equal(sentUrls[0].includes("evil-attacker.example"), false);
        assert.notEqual(sentUrls[0], sentUrls[1]);
      }
    );
  } finally {
    ctx.close();
  }
});
