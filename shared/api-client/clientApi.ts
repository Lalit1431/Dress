"use client";

let inMemoryCsrfToken: string | null = null;

export function setInMemoryCsrfToken(token: string | null) {
  inMemoryCsrfToken = token;
}

export function getInMemoryCsrfToken(): string | null {
  return inMemoryCsrfToken;
}

/**
 * Resolves the centralized Backend API base URL.
 * - Independent deployments set NEXT_PUBLIC_API_URL (e.g. https://api.webbharari.in)
 * - Same-origin monolithic dev falls back to ""
 */
export function resolveApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!configured) return "";
  return configured.replace(/\/+$/, "");
}

export async function adminApiFetch<T = Record<string, unknown>>(
  path: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T }> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers ?? {});
  if (!headers.has("content-type") && !(init.body instanceof FormData)) {
    headers.set("content-type", "application/json");
  }
  if (method !== "GET" && method !== "HEAD" && inMemoryCsrfToken) {
    headers.set("x-csrf-token", inMemoryCsrfToken);
  }

  const base = resolveApiBaseUrl();
  const targetUrl = path.startsWith("http") ? path : `${base}${path}`;

  const res = await fetch(targetUrl, {
    ...init,
    credentials: "include",
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}
