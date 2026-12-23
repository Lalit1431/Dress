import http from "node:http";
import { pathToFileURL } from "node:url";

export const PROXY_HOST = "127.0.0.1";
export const PROXY_PORT = 8788;
export const DEFAULT_TARGET_URL = "http://127.0.0.1:8787";
export const DEFAULT_MAX_BODY_BYTES = 1024 * 1024; // 1 MiB
export const DEFAULT_TIMEOUT_MS = 10_000; // 10s

const WEBHOOK_PATH_REGEX = /^\/api\/webhooks\/razorpay\/([A-Za-z0-9_-]{6,80})$/;

function sendJsonError(res, status, error, extraHeaders = {}) {
  if (res.headersSent || res.writableEnded) return;
  const body = JSON.stringify({ error });
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...extraHeaders,
  });
  res.end(body);
}

/**
 * Validates incoming proxy requests strictly:
 * - Only POST allowed
 * - Only exact /api/webhooks/razorpay/:webhookId path (no extra segments, query strings, or encoded slashes)
 */
export function validateWebhookRequest(method, rawUrl) {
  if (typeof rawUrl !== "string") {
    return { ok: false, status: 404, error: "Not found" };
  }

  // Reject query strings, fragments, or encoded characters outright
  if (rawUrl.includes("?") || rawUrl.includes("#") || rawUrl.includes("%")) {
    return { ok: false, status: 404, error: "Not found" };
  }

  const match = WEBHOOK_PATH_REGEX.exec(rawUrl);
  if (!match) {
    return { ok: false, status: 404, error: "Not found" };
  }

  if (method !== "POST") {
    return {
      ok: false,
      status: 405,
      error: "Method not allowed",
      headers: { allow: "POST" },
    };
  }

  return { ok: true, webhookId: match[1], pathname: rawUrl };
}

function readRawBody(req, maxBodyBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    req.on("data", (chunk) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBodyBytes) {
        const err = new Error("Payload too large");
        err.code = "PAYLOAD_TOO_LARGE";
        req.pause();
        fail(err);
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });

    req.on("error", fail);
    req.on("aborted", () => fail(new Error("Request aborted")));
  });
}

function forwardRawWebhook({
  targetUrl,
  pathname,
  rawBody,
  incomingHeaders,
  timeoutMs,
}) {
  return new Promise((resolve, reject) => {
    const target = new URL(pathname, targetUrl);
    const forwardHeaders = {
      "content-length": String(rawBody.length),
    };

    if (typeof incomingHeaders["content-type"] === "string") {
      forwardHeaders["content-type"] = incomingHeaders["content-type"];
    }
    if (typeof incomingHeaders["x-razorpay-signature"] === "string") {
      forwardHeaders["x-razorpay-signature"] = incomingHeaders["x-razorpay-signature"];
    }
    if (typeof incomingHeaders["x-razorpay-event-id"] === "string") {
      forwardHeaders["x-razorpay-event-id"] = incomingHeaders["x-razorpay-event-id"];
    }

    const upstreamReq = http.request(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port,
        path: target.pathname,
        method: "POST",
        headers: forwardHeaders,
        timeout: timeoutMs,
      },
      (upstreamRes) => {
        const chunks = [];
        let resBytes = 0;
        upstreamRes.on("data", (chunk) => {
          resBytes += chunk.length;
          if (resBytes <= 1024 * 1024) {
            chunks.push(chunk);
          }
        });
        upstreamRes.on("end", () => {
          resolve({
            status: upstreamRes.statusCode ?? 502,
            headers: upstreamRes.headers,
            body: Buffer.concat(chunks),
          });
        });
        upstreamRes.on("error", reject);
      }
    );

    upstreamReq.on("timeout", () => {
      const err = new Error("Upstream timeout");
      err.code = "UPSTREAM_TIMEOUT";
      upstreamReq.destroy(err);
    });

    upstreamReq.on("error", reject);
    upstreamReq.end(rawBody);
  });
}

export function createWebhookProxyServer(options = {}) {
  const targetUrl = options.targetUrl ?? DEFAULT_TARGET_URL;
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const log = options.log ?? ((msg) => console.log(msg));

  const server = http.createServer(async (req, res) => {
    req.setTimeout(timeoutMs + 2000, () => {
      sendJsonError(res, 408, "Request timeout", { connection: "close" });
    });

    const validation = validateWebhookRequest(req.method, req.url);
    if (!validation.ok) {
      log(`[webhook-proxy] rejected ${req.method ?? "UNKNOWN"} -> ${validation.status}`);
      sendJsonError(res, validation.status, validation.error, validation.headers);
      return;
    }

    let rawBody;
    try {
      rawBody = await readRawBody(req, maxBodyBytes);
    } catch (err) {
      if (err && err.code === "PAYLOAD_TOO_LARGE") {
        log("[webhook-proxy] rejected oversized payload -> 413");
        sendJsonError(res, 413, "Payload too large", { connection: "close" });
        return;
      }
      log("[webhook-proxy] failed reading request body -> 400");
      sendJsonError(res, 400, "Invalid request body");
      return;
    }

    try {
      const upstream = await forwardRawWebhook({
        targetUrl,
        pathname: validation.pathname,
        rawBody,
        incomingHeaders: req.headers,
        timeoutMs,
      });

      const responseHeaders = {
        "cache-control": "no-store",
      };
      if (typeof upstream.headers["content-type"] === "string") {
        responseHeaders["content-type"] = upstream.headers["content-type"];
      }

      res.writeHead(upstream.status, responseHeaders);
      res.end(upstream.body);
      // Never log webhookId, signature, eventId, or payload contents
      log(`[webhook-proxy] forwarded POST /api/webhooks/razorpay/[id] -> ${upstream.status}`);
    } catch (err) {
      if (err && err.code === "UPSTREAM_TIMEOUT") {
        log("[webhook-proxy] upstream timeout -> 504");
        sendJsonError(res, 504, "Upstream gateway timeout");
        return;
      }
      log("[webhook-proxy] upstream unreachable -> 502");
      sendJsonError(res, 502, "Upstream gateway error");
    }
  });

  return server;
}

export function startWebhookProxy(options = {}) {
  const host = options.host ?? PROXY_HOST;
  const port = options.port ?? PROXY_PORT;
  const targetUrl = options.targetUrl ?? DEFAULT_TARGET_URL;
  const server = createWebhookProxyServer(options);

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      console.log(
        `[webhook-proxy] listening on http://${host}:${port} -> forwarding POST /api/webhooks/razorpay/:webhookId to ${targetUrl}`
      );
      resolve(server);
    });
  });
}

const isDirectRun =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  startWebhookProxy().catch((err) => {
    console.error("[webhook-proxy] failed to start:", err?.message ?? "unknown error");
    process.exit(1);
  });
}
