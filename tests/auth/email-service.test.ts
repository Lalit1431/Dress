import assert from "node:assert/strict";
import test from "node:test";
import { runWithWorkerContext } from "../../backend/src/utils/worker-context.ts";
import {
  sendAdminResetNotificationEmail,
  sendGmailMessage,
  sendPasswordResetEmail,
} from "../../backend/src/services/email/gmail.ts";
import { withMockedGlobalFetch } from "./fixtures.ts";

test("AUTH-EMAIL-001: Missing Gmail OAuth credentials returns pending_configuration without simulating success", async () => {
  const res = await runWithWorkerContext(
    { env: { EMAIL_FROM: "webbharari@gmail.com" }, request: new Request("https://api.webbharari.in") },
    () =>
      sendPasswordResetEmail({
        toEmail: "owner@test.example",
        resetUrl: "https://store-admin.webbharari.in/?mode=reset&token=abc",
        accountLabel: "Store Admin",
      })
  );
  assert.equal(res.ok, false);
  assert.equal(res.status, "pending_configuration");
});

test("AUTH-EMAIL-002: Gmail OAuth refresh + message send succeeds with mocked API and admin notice excludes tokens", async () => {
  const payloads: string[] = [];
  await withMockedGlobalFetch(
    async (input, init) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "tok_123" }), { status: 200 });
      }
      if (url.includes("gmail.googleapis.com/gmail/v1/users/me/messages/send")) {
        payloads.push(String(init?.body ?? ""));
        return new Response(JSON.stringify({ id: "gmail_msg_99" }), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    },
    async () => {
      const env = {
        GMAIL_CLIENT_ID: "cid",
        GMAIL_CLIENT_SECRET: "csec",
        GMAIL_REFRESH_TOKEN: "rtok",
        EMAIL_FROM: "webbharari@gmail.com",
        ADMIN_NOTIFICATION_EMAIL: "webbharari@gmail.com",
      };
      const r1 = await runWithWorkerContext(
        { env, request: new Request("https://api.webbharari.in") },
        () =>
          sendAdminResetNotificationEmail({
            storeOwnerEmail: "owner@test.example",
            storeNames: ["Store One"],
            requestedAtIso: "2026-12-20T12:00:00.000Z",
          })
      );
      assert.equal(r1.ok, true);
      assert.equal(payloads.length, 1);
      const parsed = JSON.parse(payloads[0]) as { raw: string };
      const rawDecoded = Buffer.from(parsed.raw.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
      assert.ok(rawDecoded.includes("To: webbharari@gmail.com"));
      assert.ok(rawDecoded.includes("Subject: =?UTF-8?B?"));
      assert.equal(rawDecoded.includes("token="), false);
    }
  );
});

test("AUTH-EMAIL-003: Rejects CRLF/header injection & invalid recipients with zero Gmail API calls, and handles Gmail 500", async () => {
  let fetchCalls = 0;
  await withMockedGlobalFetch(
    async (input) => {
      fetchCalls += 1;
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "tok_123" }), { status: 200 });
      }
      if (url.includes("gmail.googleapis.com/gmail/v1/users/me/messages/send")) {
        return new Response(JSON.stringify({ error: "internal" }), { status: 500 });
      }
      return new Response("Not Found", { status: 404 });
    },
    async () => {
      const env = {
        GMAIL_CLIENT_ID: "cid",
        GMAIL_CLIENT_SECRET: "csec",
        GMAIL_REFRESH_TOKEN: "rtok",
      };

      // CRLF recipient injection triggers 0 fetch calls
      const badTo = await runWithWorkerContext(
        { env, request: new Request("https://api.webbharari.in") },
        () =>
          sendPasswordResetEmail({
            toEmail: "victim@test.example\r\nBcc: attacker@evil.example",
            resetUrl: "https://admin.webbharari.in/?mode=reset&token=t1",
            accountLabel: "Super Admin",
          })
      );
      assert.equal(badTo.ok, false);
      assert.equal(badTo.status, "failed");
      assert.equal(fetchCalls, 0);

      // CRLF subject injection triggers 0 fetch calls
      const badSubject = await runWithWorkerContext(
        { env, request: new Request("https://api.webbharari.in") },
        () =>
          sendGmailMessage({
            to: "valid@test.example",
            subject: "Reset\r\nCc: evil@attacker.example",
            htmlBody: "<p>Hi</p>",
            textBody: "Hi",
          })
      );
      assert.equal(badSubject.ok, false);
      assert.equal(badSubject.status, "failed");
      assert.equal(fetchCalls, 0);

      // Multi-recipient / comma injection triggers 0 fetch calls
      const multiTo = await runWithWorkerContext(
        { env, request: new Request("https://api.webbharari.in") },
        () =>
          sendGmailMessage({
            to: "a@test.example, b@evil.example",
            subject: "Valid Subject",
            htmlBody: "<p>Hi</p>",
            textBody: "Hi",
          })
      );
      assert.equal(multiTo.ok, false);
      assert.equal(fetchCalls, 0);

      // Valid input hitting Gmail 500 returns failed
      const gmailFail = await runWithWorkerContext(
        { env, request: new Request("https://api.webbharari.in") },
        () =>
          sendPasswordResetEmail({
            toEmail: "valid@test.example",
            resetUrl: "https://admin.webbharari.in/?mode=reset&token=t1",
            accountLabel: "Super Admin",
          })
      );
      assert.equal(gmailFail.ok, false);
      assert.equal(gmailFail.status, "failed");
      assert.equal(fetchCalls, 2);
    }
  );
});
