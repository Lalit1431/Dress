/**
 * Tenant-isolated Razorpay API client & Web Crypto HMAC verification utilities.
 * - Uses official Razorpay REST API v1 contracts (Basic Auth with tenant key_id:key_secret).
 * - Uses constant-time HMAC-SHA256 verification for Checkout callbacks and raw-body webhooks.
 * - Fails closed if PAYMENT_ENCRYPTION_KEY is absent or too short.
 * - Never logs secrets, payment credentials, or full webhook payloads.
 */

import { constantTimeEqualStrings, decryptSecret, encryptSecret } from "@/lib/auth/crypto";
import { getWorkerContext } from "@/utils/worker-context";

const textEncoder = new TextEncoder();

export interface RazorpayCredentials {
  keyId: string;
  keySecret: string;
}

export interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export interface RazorpayPaymentResponse {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string; // created | authorized | captured | refunded | failed
  method?: string;
  error_code?: string | null;
  error_description?: string | null;
  amount_refunded?: number;
}

export interface RazorpayRefundResponse {
  id: string;
  payment_id: string;
  amount: number;
  currency: string;
  status: string; // pending | processed | failed
}

export interface RazorpayApiClient {
  verifyCredentials(creds: RazorpayCredentials): Promise<{ ok: true } | { ok: false; error: string }>;
  createOrder(
    creds: RazorpayCredentials,
    params: { amountPaise: number; currency: "INR"; receipt: string; notes?: Record<string, string> }
  ): Promise<RazorpayOrderResponse>;
  fetchPayment(creds: RazorpayCredentials, paymentId: string): Promise<RazorpayPaymentResponse>;
  fetchOrderPayments(creds: RazorpayCredentials, orderId: string): Promise<RazorpayPaymentResponse[]>;
  createRefund(
    creds: RazorpayCredentials,
    params: { paymentId: string; amountPaise: number; notes?: Record<string, string>; speed?: "normal" | "optimum" }
  ): Promise<RazorpayRefundResponse>;
  fetchRefund(creds: RazorpayCredentials, paymentId: string, refundId: string): Promise<RazorpayRefundResponse>;
}

/**
 * Reads the dedicated server-side encryption key used for tenant Razorpay secrets.
 * Fails closed — NEVER falls back to hardcoded strings or client-accessible env vars.
 */
export function getPaymentEncryptionKey(explicitKey?: string): string {
  if (explicitKey && explicitKey.length >= 32) {
    return explicitKey;
  }
  const workerEnv = (getWorkerContext()?.env ?? {}) as Record<string, unknown>;
  const fromWorker =
    typeof workerEnv.PAYMENT_ENCRYPTION_KEY === "string"
      ? workerEnv.PAYMENT_ENCRYPTION_KEY.trim()
      : "";
  if (fromWorker.length >= 32) {
    return fromWorker;
  }
  const fromProcess = (process.env.PAYMENT_ENCRYPTION_KEY ?? "").trim();
  if (fromProcess.length >= 32) {
    return fromProcess;
  }
  throw new Error(
    "PAYMENT_ENCRYPTION_KEY is missing or too short (minimum 32 characters required)."
  );
}

export function isPaymentEncryptionConfigured(explicitKey?: string): boolean {
  try {
    getPaymentEncryptionKey(explicitKey);
    return true;
  } catch {
    return false;
  }
}

export async function encryptPaymentSecret(plaintext: string, explicitKey?: string): Promise<string> {
  const key = getPaymentEncryptionKey(explicitKey);
  return encryptSecret(plaintext, key);
}

export async function decryptPaymentSecret(ciphertext: string, explicitKey?: string): Promise<string> {
  const key = getPaymentEncryptionKey(explicitKey);
  return decryptSecret(ciphertext, key);
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

export async function computeHmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, textEncoder.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

/**
 * Official Razorpay Checkout signature verification:
 * HMAC-SHA256(key_secret, `${orderId}|${paymentId}`) compared in constant time.
 */
export async function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): Promise<boolean> {
  if (!params.orderId || !params.paymentId || !params.signature || !params.keySecret) {
    return false;
  }
  const expected = await computeHmacSha256Hex(
    params.keySecret,
    `${params.orderId}|${params.paymentId}`
  );
  return constantTimeEqualStrings(expected.toLowerCase(), params.signature.trim().toLowerCase());
}

/**
 * Official Razorpay webhook signature verification against the EXACT raw request body.
 */
export async function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  signature: string;
  webhookSecret: string;
}): Promise<boolean> {
  if (!params.rawBody || !params.signature || !params.webhookSecret) {
    return false;
  }
  const expected = await computeHmacSha256Hex(params.webhookSecret, params.rawBody);
  return constantTimeEqualStrings(expected.toLowerCase(), params.signature.trim().toLowerCase());
}

export function validateRazorpayKeyIdFormat(keyId: string, mode: "test" | "live"): string | null {
  const trimmed = keyId.trim();
  if (!trimmed) return "Razorpay Key ID is required.";
  if (mode === "test" && !/^rzp_test_[A-Za-z0-9]{8,40}$/.test(trimmed)) {
    return "Test Mode Key ID must start with 'rzp_test_'.";
  }
  if (mode === "live" && !/^rzp_live_[A-Za-z0-9]{8,40}$/.test(trimmed)) {
    return "Live Mode Key ID must start with 'rzp_live_'.";
  }
  return null;
}

function buildBasicAuth(creds: RazorpayCredentials): string {
  return `Basic ${btoa(`${creds.keyId}:${creds.keySecret}`)}`;
}

async function rzpFetch<T>(
  creds: RazorpayCredentials,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("authorization", buildBasicAuth(creds));
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    ...init,
    headers,
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { description?: string; code?: string };
  } & T;
  if (!res.ok) {
    const desc =
      typeof data?.error?.description === "string" && data.error.description.trim()
        ? data.error.description.trim()
        : `Razorpay API returned HTTP ${res.status}.`;
    throw new Error(desc);
  }
  return data;
}

export const defaultRazorpayClient: RazorpayApiClient = {
  async verifyCredentials(creds) {
    try {
      await rzpFetch<{ items?: unknown[] }>(creds, "/orders?count=1", { method: "GET" });
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to verify Razorpay credentials.",
      };
    }
  },
  async createOrder(creds, params) {
    return rzpFetch<RazorpayOrderResponse>(creds, "/orders", {
      method: "POST",
      body: JSON.stringify({
        amount: params.amountPaise,
        currency: params.currency,
        receipt: params.receipt.slice(0, 40),
        notes: params.notes ?? {},
      }),
    });
  },
  async fetchPayment(creds, paymentId) {
    return rzpFetch<RazorpayPaymentResponse>(
      creds,
      `/payments/${encodeURIComponent(paymentId)}`,
      { method: "GET" }
    );
  },
  async fetchOrderPayments(creds, orderId) {
    const res = await rzpFetch<{ items?: RazorpayPaymentResponse[] }>(
      creds,
      `/orders/${encodeURIComponent(orderId)}/payments`,
      { method: "GET" }
    );
    return Array.isArray(res.items) ? res.items : [];
  },
  async createRefund(creds, params) {
    return rzpFetch<RazorpayRefundResponse>(
      creds,
      `/payments/${encodeURIComponent(params.paymentId)}/refund`,
      {
        method: "POST",
        body: JSON.stringify({
          amount: params.amountPaise,
          speed: params.speed ?? "normal",
          notes: params.notes ?? {},
        }),
      }
    );
  },
  async fetchRefund(creds, paymentId, refundId) {
    return rzpFetch<RazorpayRefundResponse>(
      creds,
      `/payments/${encodeURIComponent(paymentId)}/refunds/${encodeURIComponent(refundId)}`,
      { method: "GET" }
    );
  },
};

let overrideRazorpayClient: RazorpayApiClient | null = null;

export function setRazorpayClientForTests(client: RazorpayApiClient | null) {
  overrideRazorpayClient = client;
}

export function getRazorpayClient(explicit?: RazorpayApiClient): RazorpayApiClient {
  return explicit ?? overrideRazorpayClient ?? defaultRazorpayClient;
}
