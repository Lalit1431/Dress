"use client";

let inMemoryCsrfToken = "";

export function setInMemoryCsrfToken(token: string) {
  if (token) {
    inMemoryCsrfToken = token;
  }
}

export function getCsrfToken(): string {
  if (typeof document !== "undefined") {
    const match = document.cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith("__Host-ddo_csrf="));
    if (match) {
      const val = decodeURIComponent(match.slice("__Host-ddo_csrf=".length));
      if (val) return val;
    }
  }
  return inMemoryCsrfToken;
}

export function resolveApiUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const base = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");
  if (!base) {
    return pathOrUrl;
  }
  const normalizedPath = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${base}${normalizedPath}`;
}

export async function adminApiFetch<T = Record<string, unknown>>(
  url: string,
  options: RequestInit = {}
): Promise<{ status: number; ok: boolean; data: T }> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers(options.headers);
  if (method !== "GET" && method !== "HEAD") {
    const csrf = getCsrfToken();
    if (csrf && !headers.has("x-csrf-token")) {
      headers.set("x-csrf-token", csrf);
    }
    if (!headers.has("content-type") && typeof options.body === "string") {
      headers.set("content-type", "application/json");
    }
  }

  const res = await fetch(resolveApiUrl(url), {
    ...options,
    method,
    headers,
    credentials: "include",
  });

  const data = (await res.json().catch(() => ({}))) as T;
  return {
    status: res.status,
    ok: res.ok,
    data,
  };
}
