import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import test from "node:test";
import {
  createWebhookProxyServer,
  PROXY_HOST,
  PROXY_PORT,
} from "../../scripts/razorpay-webhook-proxy.mjs";

function listenServer(server, host = "127.0.0.1", port = 0) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const addr = server.address();
      resolve(addr);
    });
  });
}

function closeServer(server) {
  return new Promise((resolve) => server.close(() => resolve()));
}

test("WH-PROXY-001: forwards valid POST /api/webhooks/razorpay/:webhookId with exact raw body, HMAC signature, and status", async () => {
  const logs = [];
  let captured = null;
  const secret = "test_whsec_secret_123456";
  const rawPayload = '{\n  "event": "payment.captured",\n  "payload": { "payment": { "entity": { "id": "pay_test123" } } }\n}';
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(rawPayload, "utf8")
    .digest("hex");

  const mockBackend = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      captured = {
        method: req.method,
        url: req.url,
        signature: req.headers["x-razorpay-signature"],
        eventId: req.headers["x-razorpay-event-id"],
        contentType: req.headers["content-type"],
        rawBody: Buffer.concat(chunks).toString("utf8"),
      };
      res.writeHead(202, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, received: true }));
    });
  });

  const backendAddr = await listenServer(mockBackend);
  const proxy = createWebhookProxyServer({
    targetUrl: `http://127.0.0.1:${backendAddr.port}`,
    log: (m) => logs.push(m),
  });
  const proxyAddr = await listenServer(proxy);

  try {
    assert.equal(PROXY_HOST, "127.0.0.1");
    assert.equal(PROXY_PORT, 8788);

    const res = await fetch(
      `http://127.0.0.1:${proxyAddr.port}/api/webhooks/razorpay/wh_testEndpoint01`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-razorpay-signature": expectedSig,
          "x-razorpay-event-id": "evt_test_001",
        },
        body: rawPayload,
      }
    );

    assert.equal(res.status, 202);
    const body = await res.json();
    assert.deepEqual(body, { ok: true, received: true });

    assert.ok(captured);
    assert.equal(captured.method, "POST");
    assert.equal(captured.url, "/api/webhooks/razorpay/wh_testEndpoint01");
    assert.equal(captured.rawBody, rawPayload);
    assert.equal(captured.signature, expectedSig);
    assert.equal(captured.eventId, "evt_test_001");
    assert.equal(captured.contentType, "application/json");

    // Verify logs never expose signature, secret, eventId, endpointId, or payload
    const joinedLogs = logs.join("\n");
    assert.equal(joinedLogs.includes(expectedSig), false);
    assert.equal(joinedLogs.includes("evt_test_001"), false);
    assert.equal(joinedLogs.includes("wh_testEndpoint01"), false);
    assert.equal(joinedLogs.includes("pay_test123"), false);
  } finally {
    await closeServer(proxy);
    await closeServer(mockBackend);
  }
});

test("WH-PROXY-002: rejects non-webhook routes, extra path segments, query strings, and non-POST methods without hitting backend", async () => {
  let backendHits = 0;
  const mockBackend = http.createServer((_req, res) => {
    backendHits++;
    res.writeHead(200);
    res.end("ok");
  });

  const backendAddr = await listenServer(mockBackend);
  const proxy = createWebhookProxyServer({
    targetUrl: `http://127.0.0.1:${backendAddr.port}`,
    log: () => {},
  });
  const proxyAddr = await listenServer(proxy);

  try {
    const base = `http://127.0.0.1:${proxyAddr.port}`;

    // Non-POST on valid webhook path -> 405
    for (const method of ["GET", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      const res = await fetch(`${base}/api/webhooks/razorpay/wh_valid123456`, { method });
      assert.equal(res.status, 405, `Expected 405 for ${method}`);
      assert.equal(res.headers.get("allow"), "POST");
    }

    // Disallowed backend routes -> 404
    const blockedPaths = [
      "/",
      "/health",
      "/api/auth/login",
      "/api/store-admin/payments/config",
      "/api/super-admin/tenants",
      "/api/v1/storefront/vastra-udyof/checkout/orders",
      "/api/webhooks/razorpay/",
      "/api/webhooks/razorpay/short",
      "/api/webhooks/razorpay/wh_valid123456/extra",
      "/api/webhooks/razorpay/wh_valid123456?foo=bar",
      "/api/webhooks/razorpay/..%2F..%2Fauth",
    ];
    for (const p of blockedPaths) {
      const res = await fetch(`${base}${p}`, { method: "POST", body: "{}" });
      assert.equal(res.status, 404, `Expected 404 for ${p}`);
    }

    assert.equal(backendHits, 0, "Backend must never be called for rejected requests");
  } finally {
    await closeServer(proxy);
    await closeServer(mockBackend);
  }
});

test("WH-PROXY-003: enforces max payload size limit (413) and upstream timeout (504)", async () => {
  const mockBackend = http.createServer((_req, res) => {
    // Intentionally never respond to trigger timeout
    setTimeout(() => {
      if (!res.writableEnded) {
        res.writeHead(200);
        res.end("late");
      }
    }, 500);
  });

  const backendAddr = await listenServer(mockBackend);
  const proxy = createWebhookProxyServer({
    targetUrl: `http://127.0.0.1:${backendAddr.port}`,
    maxBodyBytes: 64,
    timeoutMs: 120,
    log: () => {},
  });
  const proxyAddr = await listenServer(proxy);

  try {
    const url = `http://127.0.0.1:${proxyAddr.port}/api/webhooks/razorpay/wh_valid123456`;

    const bigRes = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "x".repeat(128),
    });
    assert.equal(bigRes.status, 413);

    const timeoutRes = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"ok":true}',
    });
    assert.equal(timeoutRes.status, 504);
  } finally {
    await closeServer(proxy);
    await closeServer(mockBackend);
  }
});
