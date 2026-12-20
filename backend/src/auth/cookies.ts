/**
 * Strict Host-Only cookie utilities (`__Host-` prefix).
 * Guarantees cookies have Path=/, Secure, HttpOnly (for session), SameSite=Lax and NEVER set a Domain= attribute,
 * isolating customer domain cookies from platform domains and other customer domains.
 */

export const SESSION_COOKIE_NAME = "__Host-ddo_session";
export const CSRF_COOKIE_NAME = "__Host-ddo_csrf";

export function parseCookieHeader(cookieHeader: string | null | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!cookieHeader) return map;

  for (const part of cookieHeader.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawVal = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      map.set(key, decodeURIComponent(rawVal));
    } catch {
      map.set(key, rawVal);
    }
  }

  return map;
}

export function extractSessionTokenFromHeaders(headers: Headers): string | null {
  const cookies = parseCookieHeader(headers.get("cookie"));
  return cookies.get(SESSION_COOKIE_NAME) ?? null;
}

export function buildHostOnlySessionSetCookie(token: string, maxAgeSeconds: number): string {
  const safeMaxAge = Math.max(0, Math.floor(maxAgeSeconds));
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${safeMaxAge}; HttpOnly; Secure; SameSite=Lax`;
}

export function buildClearSessionCookie(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

export function buildHostOnlyCsrfCookie(csrfToken: string, maxAgeSeconds: number): string {
  const safeMaxAge = Math.max(0, Math.floor(maxAgeSeconds));
  return `${CSRF_COOKIE_NAME}=${encodeURIComponent(csrfToken)}; Path=/; Max-Age=${safeMaxAge}; Secure; SameSite=Lax`;
}

export function buildClearCsrfCookie(): string {
  return `${CSRF_COOKIE_NAME}=; Path=/; Max-Age=0; Secure; SameSite=Lax`;
}
