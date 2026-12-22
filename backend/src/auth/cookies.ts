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

// --- Customer Authentication Cookies (strictly isolated from admin cookies) ---
export const CUSTOMER_SESSION_COOKIE_SECURE = "__Host-wb_cust_session";
export const CUSTOMER_CSRF_COOKIE_SECURE = "__Host-wb_cust_csrf";
export const CUSTOMER_SESSION_COOKIE_LOCAL = "wb_cust_session";
export const CUSTOMER_CSRF_COOKIE_LOCAL = "wb_cust_csrf";

export function isSecureRequestUrl(requestUrl: string): boolean {
  try {
    return new URL(requestUrl).protocol === "https:";
  } catch {
    return true;
  }
}

export function extractCustomerSessionTokenFromHeaders(
  headers: Headers,
  isSecure: boolean
): string | null {
  const cookies = parseCookieHeader(headers.get("cookie"));
  const cookieName = isSecure ? CUSTOMER_SESSION_COOKIE_SECURE : CUSTOMER_SESSION_COOKIE_LOCAL;
  return cookies.get(cookieName) ?? null;
}

export function buildCustomerSessionSetCookie(
  token: string,
  maxAgeSeconds: number,
  isSecure: boolean
): string {
  const safeMaxAge = Math.max(0, Math.floor(maxAgeSeconds));
  if (isSecure) {
    return `${CUSTOMER_SESSION_COOKIE_SECURE}=${encodeURIComponent(token)}; Path=/; Max-Age=${safeMaxAge}; HttpOnly; Secure; SameSite=Lax`;
  }
  return `${CUSTOMER_SESSION_COOKIE_LOCAL}=${encodeURIComponent(token)}; Path=/; Max-Age=${safeMaxAge}; HttpOnly; SameSite=Lax`;
}

export function buildClearCustomerSessionCookie(isSecure: boolean): string {
  if (isSecure) {
    return `${CUSTOMER_SESSION_COOKIE_SECURE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
  }
  return `${CUSTOMER_SESSION_COOKIE_LOCAL}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`;
}

export function buildCustomerCsrfSetCookie(
  csrfToken: string,
  maxAgeSeconds: number,
  isSecure: boolean
): string {
  const safeMaxAge = Math.max(0, Math.floor(maxAgeSeconds));
  if (isSecure) {
    return `${CUSTOMER_CSRF_COOKIE_SECURE}=${encodeURIComponent(csrfToken)}; Path=/; Max-Age=${safeMaxAge}; Secure; SameSite=Lax`;
  }
  return `${CUSTOMER_CSRF_COOKIE_LOCAL}=${encodeURIComponent(csrfToken)}; Path=/; Max-Age=${safeMaxAge}; SameSite=Lax`;
}

export function buildClearCustomerCsrfCookie(isSecure: boolean): string {
  if (isSecure) {
    return `${CUSTOMER_CSRF_COOKIE_SECURE}=; Path=/; Max-Age=0; Secure; SameSite=Lax`;
  }
  return `${CUSTOMER_CSRF_COOKIE_LOCAL}=; Path=/; Max-Age=0; SameSite=Lax`;
}
