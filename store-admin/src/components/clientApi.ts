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

export async function adminApiFetch<T = Record<string, unknown>>(
  url: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<{ status: number; ok: boolean; aborted?: boolean; timedOut?: boolean; data: T }> {
  const { timeoutMs = 25_000, signal: externalSignal, ...fetchOptions } = options;
  const method = (fetchOptions.method ?? "GET").toUpperCase();
  const headers = new Headers(fetchOptions.headers);
  if (method !== "GET" && method !== "HEAD") {
    const csrf = getCsrfToken();
    if (csrf && !headers.has("x-csrf-token")) {
      headers.set("x-csrf-token", csrf);
    }
    if (!headers.has("content-type") && typeof fetchOptions.body === "string") {
      headers.set("content-type", "application/json");
    }
  }

  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timeoutHandle =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  try {
    const res = await fetch(resolveApiUrl(url), {
      cache: "no-store",
      ...fetchOptions,
      headers,
      signal: controller.signal,
      credentials: "include",
    });

    const data = (await res.json().catch(() => ({}))) as T;
    const possibleCsrf = (data as { csrfToken?: unknown }).csrfToken;
    if (typeof possibleCsrf === "string" && possibleCsrf) {
      setInMemoryCsrfToken(possibleCsrf);
    }
    if (res.status === 401 && !isAuthChallengeEndpoint(url)) {
      notifyUnauthorized();
    }

    return { status: res.status, ok: res.ok, data };
  } catch (err) {
    const isAbortError =
      controller.signal.aborted ||
      (err instanceof Error && err.name === "AbortError");
    if (isAbortError) {
      return {
        status: 0,
        ok: false,
        aborted: !timedOut,
        timedOut,
        data: {
          error: timedOut
            ? "Request timed out while waiting for the server. Please retry."
            : "Request cancelled.",
        } as T,
      };
    }
    return {
      status: 0,
      ok: false,
      data: {
        error: err instanceof Error ? err.message : "Network error while contacting server.",
      } as T,
    };
  } finally {
    if (timeoutHandle !== null) clearTimeout(timeoutHandle);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function uploadTenantMedia(
  folder: "products" | "categories" | "branding" | "hero",
  file: File,
  onProgress?: (pct: number) => void
): Promise<{
  ok: boolean;
  error?: string;
  r2Key?: string;
  publicUrl?: string;
  previewUrl?: string;
}> {
  const normalizedType =
    file.type && file.type.trim()
      ? file.type.trim().toLowerCase()
      : file.name.toLowerCase().endsWith(".ico")
        ? "image/x-icon"
        : "";

  const grantRes = await adminApiFetch<{
    ok?: boolean;
    error?: string;
    uploadUrl?: string;
    r2Key?: string;
  }>("/api/media/upload-url", {
    method: "POST",
    body: JSON.stringify({
      folder,
      contentType: normalizedType,
      sizeBytes: file.size,
    }),
  });

  if (!grantRes.ok || !grantRes.data.uploadUrl || !grantRes.data.r2Key) {
    return { ok: false, error: grantRes.data.error ?? "Failed to get upload grant." };
  }

  const targetUrl = resolveApiUrl(grantRes.data.uploadUrl);
  const csrfToken = getCsrfToken();

  let putOk = false;
  let putBody: { error?: string; r2Key?: string } = {};

  if (onProgress && typeof XMLHttpRequest !== "undefined") {
    onProgress(5);
    const xhrResult = await new Promise<{ ok: boolean; body: { error?: string; r2Key?: string } }>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", targetUrl, true);
      xhr.withCredentials = true;
      if (normalizedType) {
        xhr.setRequestHeader("content-type", normalizedType);
      }
      if (csrfToken) {
        xhr.setRequestHeader("x-csrf-token", csrfToken);
      }

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          const pct = Math.min(98, Math.max(5, Math.round((evt.loaded / evt.total) * 100)));
          onProgress(pct);
        }
      };

      xhr.onload = () => {
        let parsed: { error?: string; r2Key?: string } = {};
        try {
          parsed = JSON.parse(xhr.responseText || "{}") as { error?: string; r2Key?: string };
        } catch {
          parsed = {};
        }
        const ok = xhr.status >= 200 && xhr.status < 300;
        if (ok) {
          onProgress(100);
        }
        resolve({ ok, body: parsed });
      };

      xhr.onerror = () => {
        resolve({ ok: false, body: { error: "Network error during upload." } });
      };

      xhr.send(file);
    });

    putOk = xhrResult.ok;
    putBody = xhrResult.body;
  } else {
    const headers = new Headers({
      ...(normalizedType ? { "content-type": normalizedType } : {}),
      "x-csrf-token": csrfToken,
    });

    const putRes = await fetch(targetUrl, {
      method: "PUT",
      headers,
      body: file,
      credentials: "include",
    });

    putOk = putRes.ok;
    putBody = (await putRes.json().catch(() => ({}))) as { error?: string; r2Key?: string };
  }

  if (!putOk || !putBody.r2Key) {
    return { ok: false, error: putBody.error ?? "Upload failed." };
  }

  return {
    ok: true,
    r2Key: putBody.r2Key,
    publicUrl: `/api/public/media?key=${encodeURIComponent(putBody.r2Key)}`,
    previewUrl: `/api/media/object?key=${encodeURIComponent(putBody.r2Key)}`,
  };
}
