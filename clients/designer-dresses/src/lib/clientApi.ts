"use client";

export function getConfiguredTenantSlug(): string {
  return (process.env.NEXT_PUBLIC_TENANT_SLUG ?? "").trim();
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

export function resolvePublicMediaUrl(keyOrUrl: string): string {
  if (!keyOrUrl || /^https?:\/\//i.test(keyOrUrl) || keyOrUrl.startsWith("/")) {
    return keyOrUrl;
  }
  const params = new URLSearchParams({ key: keyOrUrl });
  const tenantSlug = getConfiguredTenantSlug();
  if (tenantSlug) {
    params.set("tenant", tenantSlug);
  }
  return resolveApiUrl(`/api/public/media?${params.toString()}`);
}

export async function storefrontApiFetch<T = Record<string, unknown>>(
  url: string,
  options: RequestInit = {}
): Promise<{ status: number; ok: boolean; data: T }> {
  const headers = new Headers(options.headers);
  const tenantSlug = getConfiguredTenantSlug();
  if (tenantSlug && !headers.has("x-tenant-slug")) {
    headers.set("x-tenant-slug", tenantSlug);
  }

  const res = await fetch(resolveApiUrl(url), {
    ...options,
    headers,
    credentials: "include",
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, ok: res.ok, data };
}
