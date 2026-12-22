"use client";

import { getConfiguredTenantSlug, resolveApiUrl } from "@/lib/clientApi";

export type CustomerAccountStatus = "active" | "suspended";

export interface PublicCustomerProfile {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  emailVerified: boolean;
  accountStatus: CustomerAccountStatus;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerAuthApiResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T & {
    error?: string;
    code?: string;
    message?: string;
    fieldErrors?: Record<string, string>;
    csrfToken?: string;
  };
}

// Strictly in-memory CSRF token cache (never persisted to localStorage/sessionStorage).
let memoryCsrfToken: string | null = null;

export function setCustomerCsrfToken(token: string | null | undefined) {
  memoryCsrfToken = token && token.trim() ? token.trim() : null;
}

export function getCustomerCsrfToken(): string | null {
  return memoryCsrfToken;
}

function getTenantOrNull(): string | null {
  const slug = getConfiguredTenantSlug();
  return slug || null;
}

async function customerRequest<T>(
  path: string,
  options: RequestInit = {},
  includeCsrf = false
): Promise<CustomerAuthApiResult<T>> {
  const slug = getTenantOrNull();
  if (!slug) {
    return {
      ok: false,
      status: 400,
      data: { error: "Storefront tenant is not configured." } as T & { error: string },
    };
  }

  const headers = new Headers(options.headers);
  if (options.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  if (includeCsrf && memoryCsrfToken) {
    headers.set("x-csrf-token", memoryCsrfToken);
  }

  try {
    const res = await fetch(
      resolveApiUrl(`/api/v1/storefront/${encodeURIComponent(slug)}${path}`),
      {
        ...options,
        headers,
        credentials: "include",
        cache: "no-store",
      }
    );
    const data = (await res.json().catch(() => ({}))) as T & {
      error?: string;
      code?: string;
      message?: string;
      fieldErrors?: Record<string, string>;
      csrfToken?: string;
    };
    if (typeof data.csrfToken === "string" && data.csrfToken) {
      setCustomerCsrfToken(data.csrfToken);
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return {
      ok: false,
      status: 0,
      data: { error: "Unable to reach the server. Please try again." } as T & { error: string },
    };
  }
}

export function fetchCustomerSession() {
  return customerRequest<{
    ok: true;
    authenticated: boolean;
    customer: PublicCustomerProfile | null;
    csrfToken?: string;
  }>("/auth/session", { method: "GET" });
}

export function registerCustomer(payload: {
  fullName: string;
  email: string;
  mobile?: string;
  password: string;
  confirmPassword: string;
}) {
  return customerRequest<{
    ok: true;
    customer: PublicCustomerProfile;
    message?: string;
  }>("/auth/register", { method: "POST", body: JSON.stringify(payload) });
}

export function loginCustomer(payload: { email: string; password: string }) {
  return customerRequest<{
    ok: true;
    customer: PublicCustomerProfile;
    csrfToken?: string;
  }>("/auth/login", { method: "POST", body: JSON.stringify(payload) });
}

export async function logoutCustomer() {
  const res = await customerRequest<{ ok: true }>(
    "/auth/logout",
    { method: "POST" },
    true
  );
  if (res.ok) {
    setCustomerCsrfToken(null);
  }
  return res;
}

export function requestCustomerPasswordReset(payload: { email: string }) {
  return customerRequest<{ ok: true; message?: string }>(
    "/auth/forgot-password",
    { method: "POST", body: JSON.stringify(payload) }
  );
}

export function resetCustomerPassword(payload: {
  token: string;
  password: string;
  confirmPassword: string;
}) {
  return customerRequest<{ ok: true; message?: string }>(
    "/auth/reset-password",
    { method: "POST", body: JSON.stringify(payload) }
  );
}

export function fetchCustomerProfile() {
  return customerRequest<{ ok: true; customer: PublicCustomerProfile }>(
    "/account/profile",
    { method: "GET" }
  );
}

export function updateCustomerProfile(payload: { fullName: string; mobile: string }) {
  return customerRequest<{
    ok: true;
    customer: PublicCustomerProfile;
    message?: string;
  }>("/account/profile", { method: "PATCH", body: JSON.stringify(payload) }, true);
}
