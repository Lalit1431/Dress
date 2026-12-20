import { normalizeStrictHostname } from "@/lib/routing/host-classifier";
import { constantTimeEqualStrings, sha256Base64Url } from "./crypto";

export const CSRF_HEADER_NAME = "x-csrf-token";

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function isStateChangingMethod(method: string): boolean {
  return STATE_CHANGING_METHODS.has(method.toUpperCase());
}

/**
 * Verifies Origin / Referer host matches the server-trusted request hostname.
 * Blocks cross-origin unauthorized mutations.
 */
export function verifySameOriginRequest(params: {
  method: string;
  trustedHostname: string;
  originHeader?: string | null;
  refererHeader?: string | null;
  requireOriginOnMutation?: boolean;
  allowedOrigins?: string[];
}): { ok: true } | { ok: false; reason: string } {
  if (!isStateChangingMethod(params.method)) {
    return { ok: true };
  }

  const isAllowedOriginHost = (candidateHost: string): boolean => {
    if (candidateHost === params.trustedHostname) {
      return true;
    }
    if (!params.allowedOrigins || params.allowedOrigins.length === 0) {
      return false;
    }
    return params.allowedOrigins.some((allowed) => {
      const clean = allowed.trim().toLowerCase();
      if (!clean) return false;
      if (clean.startsWith("*.")) {
        const suffix = clean.slice(1);
        return candidateHost.endsWith(suffix);
      }
      return candidateHost === clean;
    });
  };

  if (params.originHeader) {
    try {
      const originUrl = new URL(params.originHeader);
      const originHost = normalizeStrictHostname(originUrl.hostname);
      if (!originHost || !isAllowedOriginHost(originHost)) {
        return { ok: false, reason: "origin_mismatch" };
      }
      return { ok: true };
    } catch {
      return { ok: false, reason: "invalid_origin" };
    }
  }

  if (params.refererHeader) {
    try {
      const refererUrl = new URL(params.refererHeader);
      const refererHost = normalizeStrictHostname(refererUrl.hostname);
      if (!refererHost || !isAllowedOriginHost(refererHost)) {
        return { ok: false, reason: "referer_mismatch" };
      }
      return { ok: true };
    } catch {
      return { ok: false, reason: "invalid_referer" };
    }
  }

  if (params.requireOriginOnMutation) {
    return { ok: false, reason: "missing_origin" };
  }

  return { ok: true };
}

/**
 * Validates per-session CSRF token against stored `sessions.csrfTokenHash`.
 */
export async function verifySessionCsrfToken(params: {
  submittedToken: string | null | undefined;
  storedCsrfTokenHash: string;
}): Promise<boolean> {
  const token = params.submittedToken?.trim();
  if (!token || !params.storedCsrfTokenHash) return false;
  const actualHash = await sha256Base64Url(token);
  return constantTimeEqualStrings(actualHash, params.storedCsrfTokenHash);
}
