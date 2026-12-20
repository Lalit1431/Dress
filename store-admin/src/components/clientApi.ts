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
    headers,
    credentials: "include",
  });

  const data = (await res.json().catch(() => ({}))) as T;
  const possibleCsrf = (data as { csrfToken?: unknown }).csrfToken;
  if (typeof possibleCsrf === "string" && possibleCsrf) {
    setInMemoryCsrfToken(possibleCsrf);
  }

  return { status: res.status, ok: res.ok, data };
}

export async function uploadTenantMedia(
  folder: "products" | "categories" | "branding" | "hero",
  file: File
): Promise<{
  ok: boolean;
  error?: string;
  r2Key?: string;
  publicUrl?: string;
  previewUrl?: string;
}> {
  const grantRes = await adminApiFetch<{
    ok?: boolean;
    error?: string;
    uploadUrl?: string;
    r2Key?: string;
  }>("/api/media/upload-url", {
    method: "POST",
    body: JSON.stringify({
      folder,
      contentType: file.type,
      sizeBytes: file.size,
    }),
  });

  if (!grantRes.ok || !grantRes.data.uploadUrl || !grantRes.data.r2Key) {
    return { ok: false, error: grantRes.data.error ?? "Failed to get upload grant." };
  }

  const headers = new Headers({
    "content-type": file.type,
    "x-csrf-token": getCsrfToken(),
  });

  const putRes = await fetch(resolveApiUrl(grantRes.data.uploadUrl), {
    method: "PUT",
    headers,
    body: file,
    credentials: "include",
  });

  const putBody = (await putRes.json().catch(() => ({}))) as { error?: string; r2Key?: string };
  if (!putRes.ok || !putBody.r2Key) {
    return { ok: false, error: putBody.error ?? "Upload failed." };
  }

  return {
    ok: true,
    r2Key: putBody.r2Key,
    publicUrl: `/api/public/media?key=${encodeURIComponent(putBody.r2Key)}`,
    previewUrl: `/api/media/object?key=${encodeURIComponent(putBody.r2Key)}`,
  };
}
