"use client";

let inMemoryCsrfToken = "";
const unauthorizedListeners = new Set<() => void>();

export function subscribeUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function isAuthChallengeEndpoint(url: string): boolean {
  return (
    url.includes("/api/auth/login") ||
    url.includes("/api/auth/forgot-password") ||
    url.includes("/api/auth/reset-password") ||
    url.includes("/api/auth/mfa")
  );
}

function notifyUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

export function setInMemoryCsrfToken(token: string) {
  inMemoryCsrfToken = token;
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

const DEFAULT_API_TIMEOUT_MS = 15_000;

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

  const controller = new AbortController();
  let timedOut = false;
  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, DEFAULT_API_TIMEOUT_MS);

  try {
    const res = await fetch(resolveApiUrl(url), {
      cache: "no-store",
      ...options,
      method,
      headers,
      signal: controller.signal,
      credentials: "include",
    });

    const data = (await res.json().catch(() => ({}))) as T;
    if (res.status === 401 && !isAuthChallengeEndpoint(url)) {
      notifyUnauthorized();
    }
    return {
      status: res.status,
      ok: res.ok,
      data,
    };
  } catch (err) {
    const message = timedOut
      ? "Request timed out while waiting for the WebBharari backend server. Please verify the backend service is running and retry."
      : err instanceof Error && err.message
        ? err.message
        : "Unable to connect to the WebBharari backend server.";
    return {
      status: 0,
      ok: false,
      data: { error: message } as unknown as T,
    };
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}
