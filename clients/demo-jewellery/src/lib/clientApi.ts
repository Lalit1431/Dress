"use client";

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

export async function storefrontApiFetch<T = Record<string, unknown>>(
  url: string,
  options: RequestInit = {}
): Promise<{ status: number; ok: boolean; data: T }> {
  const res = await fetch(resolveApiUrl(url), {
    ...options,
    credentials: "include",
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, ok: res.ok, data };
}
