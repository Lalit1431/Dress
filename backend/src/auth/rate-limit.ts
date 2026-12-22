/**
 * Worker-compatible rate limiting & Cloudflare Turnstile anti-bot verification.
 * Uses KV storage when available in Workers, falling back to deterministic in-memory
 * tracking in tests and local non-KV runs.
 */

export interface RateLimitStore {
  getCount(key: string): Promise<{ count: number; resetAtMs: number } | null>;
  setCount(key: string, count: number, resetAtMs: number): Promise<void>;
}

export interface RateLimitPolicy {
  scope:
    | "login"
    | "forgot_password"
    | "reset_password"
    | "mfa_enroll"
    | "mfa_verify"
    | "media_upload"
    | "store_write"
    | "super_admin_write"
    | "public_enquiry"
    | "customer_register"
    | "customer_login"
    | "customer_forgot_password"
    | "customer_reset_password"
    | "customer_profile_update";
  limit: number;
  windowMs: number;
}

export const RATE_LIMIT_POLICIES: Record<RateLimitPolicy["scope"], RateLimitPolicy> = {
  login: { scope: "login", limit: 5, windowMs: 15 * 60 * 1000 },
  forgot_password: { scope: "forgot_password", limit: 3, windowMs: 15 * 60 * 1000 },
  reset_password: { scope: "reset_password", limit: 5, windowMs: 15 * 60 * 1000 },
  mfa_enroll: { scope: "mfa_enroll", limit: 5, windowMs: 10 * 60 * 1000 },
  mfa_verify: { scope: "mfa_verify", limit: 5, windowMs: 10 * 60 * 1000 },
  media_upload: { scope: "media_upload", limit: 30, windowMs: 5 * 60 * 1000 },
  store_write: { scope: "store_write", limit: 120, windowMs: 60 * 1000 },
  super_admin_write: { scope: "super_admin_write", limit: 180, windowMs: 60 * 1000 },
  public_enquiry: { scope: "public_enquiry", limit: 10, windowMs: 15 * 60 * 1000 },
  customer_register: { scope: "customer_register", limit: 5, windowMs: 15 * 60 * 1000 },
  customer_login: { scope: "customer_login", limit: 5, windowMs: 15 * 60 * 1000 },
  customer_forgot_password: { scope: "customer_forgot_password", limit: 3, windowMs: 15 * 60 * 1000 },
  customer_reset_password: { scope: "customer_reset_password", limit: 5, windowMs: 15 * 60 * 1000 },
  customer_profile_update: { scope: "customer_profile_update", limit: 20, windowMs: 5 * 60 * 1000 },
};

export function createInMemoryRateLimitStore(): RateLimitStore {
  const bucket = new Map<string, { count: number; resetAtMs: number }>();
  return {
    async getCount(key) {
      return bucket.get(key) ?? null;
    },
    async setCount(key, count, resetAtMs) {
      bucket.set(key, { count, resetAtMs });
    },
  };
}

export function createKvRateLimitStore(kv: KVNamespace): RateLimitStore {
  return {
    async getCount(key) {
      const raw = await kv.get(key);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw) as { count: number; resetAtMs: number };
        if (typeof parsed.count === "number" && typeof parsed.resetAtMs === "number") {
          return parsed;
        }
        return null;
      } catch {
        return null;
      }
    },
    async setCount(key, count, resetAtMs) {
      const ttlSeconds = Math.max(60, Math.ceil((resetAtMs - Date.now()) / 1000));
      await kv.put(key, JSON.stringify({ count, resetAtMs }), {
        expirationTtl: ttlSeconds,
      });
    },
  };
}

export const defaultInMemoryRateLimitStore = createInMemoryRateLimitStore();

export async function consumeRateLimit(params: {
  store?: RateLimitStore;
  policy: RateLimitPolicy;
  subjectKey: string;
  nowMs?: number;
}): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  const nowMs = params.nowMs ?? Date.now();
  const store = params.store ?? defaultInMemoryRateLimitStore;
  const key = `rl:${params.policy.scope}:${params.subjectKey}`;

  const existing = await store.getCount(key);
  if (!existing || existing.resetAtMs <= nowMs) {
    const resetAtMs = nowMs + params.policy.windowMs;
    await store.setCount(key, 1, resetAtMs);
    return {
      allowed: true,
      remaining: Math.max(0, params.policy.limit - 1),
      retryAfterSeconds: Math.ceil(params.policy.windowMs / 1000),
    };
  }

  if (existing.count >= params.policy.limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000)),
    };
  }

  const nextCount = existing.count + 1;
  await store.setCount(key, nextCount, existing.resetAtMs);
  return {
    allowed: true,
    remaining: Math.max(0, params.policy.limit - nextCount),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000)),
  };
}

export type TurnstileVerifier = (params: {
  token: string | null | undefined;
  remoteIp?: string | null;
}) => Promise<boolean>;

/**
 * Verifies Cloudflare Turnstile anti-bot token when TURNSTILE_SECRET_KEY is configured.
 */
export async function verifyTurnstileToken(params: {
  token: string | null | undefined;
  secretKey?: string;
  remoteIp?: string | null;
  verifier?: TurnstileVerifier;
}): Promise<boolean> {
  if (params.verifier) {
    return params.verifier({ token: params.token, remoteIp: params.remoteIp });
  }

  const secretKey = params.secretKey ?? process.env.TURNSTILE_SECRET_KEY;
  if (!secretKey) {
    // No Turnstile secret configured in local dev / unit test environment.
    return true;
  }

  if (!params.token || !params.token.trim()) {
    return false;
  }

  try {
    const form = new URLSearchParams();
    form.set("secret", secretKey);
    form.set("response", params.token.trim());
    if (params.remoteIp) {
      form.set("remoteip", params.remoteIp);
    }

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}
