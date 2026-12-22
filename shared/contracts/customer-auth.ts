/**
 * Shared Customer Authentication Contracts & Validation Helpers.
 * Strictly isolated from Super Admin / Store Admin (`users`, `memberships`, `sessions`).
 */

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

export interface AdminCustomerListItem {
  id: string;
  tenantId: string;
  fullName: string;
  email: string;
  mobile: string;
  city: string;
  country: string;
  emailVerified: boolean;
  accountStatus: CustomerAccountStatus;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerSessionResponse {
  ok: true;
  authenticated: boolean;
  customer: PublicCustomerProfile | null;
  csrfToken?: string;
}

export interface CustomerAuthSuccessResponse {
  ok: true;
  customer: PublicCustomerProfile;
  csrfToken?: string;
  message?: string;
}

export interface CustomerAuthErrorResponse {
  ok?: false;
  error: string;
  code?: string;
  fieldErrors?: Record<string, string>;
}

const CUSTOMER_EMAIL_REGEX =
  /^[^\s@<>()[\]\\,;:\x00-\x1f\x7f]+@[^\s@<>()[\]\\,;:\x00-\x1f\x7f]+\.[^\s@<>()[\]\\,;:\x00-\x1f\x7f]{2,}$/;

export function normalizeCustomerEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidCustomerEmail(raw: string): boolean {
  const email = normalizeCustomerEmail(raw);
  return email.length >= 5 && email.length <= 254 && CUSTOMER_EMAIL_REGEX.test(email);
}

export function normalizeCustomerMobile(raw: string | undefined | null): string {
  if (!raw) return "";
  return raw.trim().replace(/\s+/g, " ").slice(0, 24);
}

export function isValidCustomerMobile(raw: string): boolean {
  if (!raw) return true; // optional field
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15 && /^[+\d\s()-]+$/.test(raw);
}

/**
 * Shared customer password policy:
 * - 8 to 128 characters
 * - Must include at least one letter and one digit
 */
export function validateCustomerPassword(password: string): string | null {
  if (!password || password.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (password.length > 128) {
    return "Password must be 128 characters or fewer.";
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return "Password must contain at least one letter and one number.";
  }
  return null;
}

export function validateFullName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 2) {
    return "Full name must be at least 2 characters.";
  }
  if (trimmed.length > 120) {
    return "Full name must be 120 characters or fewer.";
  }
  return null;
}

export function getCustomerFirstName(fullName: string | undefined | null): string {
  const trimmed = (fullName ?? "").trim();
  if (!trimmed) return "Account";
  return trimmed.split(/\s+/)[0] ?? trimmed;
}
