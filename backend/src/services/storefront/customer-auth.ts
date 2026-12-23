import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  customerPasswordResetTokens,
  customerSessions,
  customers,
  domains,
  packageFeatures,
  subscriptions,
  tenants,
  tenantSettings,
  type CustomerRow,
} from "@/db/schema";
import {
  buildClearCustomerCsrfCookie,
  buildClearCustomerSessionCookie,
  buildCustomerCsrfSetCookie,
  buildCustomerSessionSetCookie,
  extractCustomerSessionTokenFromHeaders,
  isSecureRequestUrl,
} from "@/lib/auth/cookies";
import {
  generateSecureToken,
  hashPassword,
  sha256Base64Url,
  verifyPassword,
} from "@/lib/auth/crypto";
import { CSRF_HEADER_NAME, verifySameOriginRequest, verifySessionCsrfToken } from "@/lib/auth/csrf";
import {
  consumeRateLimit,
  RATE_LIMIT_POLICIES,
  type RateLimitStore,
} from "@/lib/auth/rate-limit";
import { recordAuditLog } from "@/lib/auth/session";
import { normalizeStrictHostname } from "@/lib/routing/host-classifier";
import { sendCustomerPasswordResetEmail } from "@/services/email/gmail";
import { resolveTenantWebsiteConfiguration } from "@/services/super-admin/website-config";
import {
  isValidCustomerEmail,
  isValidCustomerMobile,
  normalizeCustomerEmail,
  normalizeCustomerMobile,
  validateCustomerPassword,
  validateFullName,
  type CustomerAccountStatus,
  type PublicCustomerProfile,
} from "@shared/contracts/customer-auth";

export const CUSTOMER_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
export const CUSTOMER_RESET_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes

const SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const DUMMY_PASSWORD_HASH =
  "pbkdf2_sha256_v1$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export interface CustomerAuthDeps {
  db: AppDatabase;
  requestUrl: string;
  hostHeader?: string | null;
  headers: Headers;
  allowedOrigins?: string[];
  rateLimitStore?: RateLimitStore;
  enforceEntitlement?: boolean;
  onResetTokenIssued?: (payload: {
    tenantId: string;
    tenantSlug: string;
    businessName: string;
    customerId: string;
    email: string;
    token: string;
    resetUrl: string;
    expiresAt: string;
  }) => Promise<void> | void;
  nowMs?: number;
}

export interface CustomerServiceResult {
  status: number;
  body: Record<string, unknown>;
  setCookies?: string[];
}

function projectPublicCustomer(row: CustomerRow): PublicCustomerProfile {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    mobile: row.phone ?? "",
    emailVerified: Boolean(row.emailVerified),
    accountStatus: row.accountStatus === "suspended" ? "suspended" : "active",
    lastLoginAt: row.lastLoginAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt ?? row.createdAt,
  };
}

function getClientIpKey(headers: Headers): string {
  const cfIp = headers.get("cf-connecting-ip");
  if (cfIp?.trim()) return cfIp.trim().slice(0, 64);
  const xff = headers.get("x-forwarded-for");
  if (xff?.trim()) return xff.split(",")[0].trim().slice(0, 64);
  return "local";
}

async function loadTenantWebsiteConfig(db: AppDatabase, tenantId: string) {
  const [settingsRows, domainRows] = await Promise.all([
    db
      .select({ homepageJson: tenantSettings.homepageJson })
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, tenantId))
      .limit(1),
    db
      .select({
        hostname: domains.hostname,
        domainType: domains.domainType,
        isPrimary: domains.isPrimary,
        verificationStatus: domains.verificationStatus,
      })
      .from(domains)
      .where(eq(domains.tenantId, tenantId)),
  ]);
  return resolveTenantWebsiteConfiguration({
    homepageJson: settingsRows[0]?.homepageJson,
    tenantDomains: domainRows,
  });
}

function clearCustomerCookies(isSecure: boolean): string[] {
  return [buildClearCustomerSessionCookie(isSecure), buildClearCustomerCsrfCookie(isSecure)];
}

export async function resolveActiveTenantForCustomerAuth(
  deps: CustomerAuthDeps,
  rawTenantSlug: string
): Promise<
  | { ok: true; tenant: typeof tenants.$inferSelect; allowedMutationOrigins: string[] }
  | { ok: false; res: CustomerServiceResult }
> {
  const slug = rawTenantSlug.trim().toLowerCase();
  if (!SLUG_REGEX.test(slug)) {
    return {
      ok: false,
      res: { status: 400, body: { error: "Invalid storefront identifier.", code: "INVALID_TENANT" } },
    };
  }

  const rows = await deps.db
    .select()
    .from(tenants)
    .where(eq(tenants.slug, slug))
    .limit(1);

  const tenant = rows[0];
  if (!tenant) {
    return {
      ok: false,
      res: { status: 404, body: { error: "Storefront not found.", code: "TENANT_NOT_FOUND" } },
    };
  }

  if (tenant.status !== "active") {
    return {
      ok: false,
      res: {
        status: 403,
        body: { error: "This storefront is currently unavailable.", code: "TENANT_INACTIVE" },
      },
    };
  }

  const subRows = await deps.db
    .select({ status: subscriptions.status })
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, tenant.id))
    .limit(1);
  if (subRows[0]?.status === "cancelled") {
    return {
      ok: false,
      res: {
        status: 403,
        body: { error: "This storefront subscription is inactive.", code: "SUBSCRIPTION_CANCELLED" },
      },
    };
  }

  // Feature entitlement check:
  // - Never alters existing package allocations.
  // - Always respects an explicit disabled (`enabled = false`) row in `package_features`.
  // - When `enforceEntitlement === true` (e.g. ENFORCE_CUSTOMER_AUTH_ENTITLEMENT=true),
  //   requires an explicit enabled `customerAuth` row for the tenant's package.
  const pfRows = await deps.db
    .select({ enabled: packageFeatures.enabled })
    .from(packageFeatures)
    .where(
      and(
        eq(packageFeatures.packageId, tenant.packageId),
        eq(packageFeatures.featureKey, "customerAuth")
      )
    )
    .limit(1);

  if (pfRows[0] && !pfRows[0].enabled) {
    return {
      ok: false,
      res: {
        status: 403,
        body: {
          error: "Customer accounts are not enabled for this store.",
          code: "FEATURE_NOT_ENABLED",
        },
      },
    };
  }
  if (deps.enforceEntitlement && !pfRows[0]?.enabled) {
    return {
      ok: false,
      res: {
        status: 403,
        body: {
          error: "Customer accounts are not enabled for this store package.",
          code: "FEATURE_NOT_ENABLED",
        },
      },
    };
  }

  // Collect trusted mutation origins (base allowlist + tenant's configured URLs + verified custom domains)
  const originHosts = new Set<string>(deps.allowedOrigins ?? []);
  try {
    const reqHost = normalizeStrictHostname(new URL(deps.requestUrl).hostname);
    if (reqHost) originHosts.add(reqHost);
  } catch {
    // ignore malformed URL
  }
  const websiteConfig = await loadTenantWebsiteConfig(deps.db, tenant.id);
  for (const rawUrl of [websiteConfig.devWebsiteUrl, websiteConfig.prodWebsiteUrl]) {
    if (!rawUrl) continue;
    try {
      const h = normalizeStrictHostname(new URL(rawUrl).hostname);
      if (h) originHosts.add(h);
    } catch {
      // ignore invalid URL
    }
  }
  const domRows = await deps.db
    .select({ hostname: domains.hostname })
    .from(domains)
    .where(and(eq(domains.tenantId, tenant.id), eq(domains.verificationStatus, "verified")));
  for (const d of domRows) {
    const h = normalizeStrictHostname(d.hostname);
    if (h) originHosts.add(h);
  }

  return { ok: true, tenant, allowedMutationOrigins: Array.from(originHosts) };
}

function checkMutationOrigin(
  deps: CustomerAuthDeps,
  method: string,
  allowedOrigins: string[]
): CustomerServiceResult | null {
  let trustedHostname = "";
  try {
    trustedHostname = normalizeStrictHostname(new URL(deps.requestUrl).hostname) ?? "";
  } catch {
    trustedHostname = "";
  }
  const originCheck = verifySameOriginRequest({
    method,
    trustedHostname,
    originHeader: deps.headers.get("origin"),
    refererHeader: deps.headers.get("referer"),
    allowedOrigins,
  });
  if (!originCheck.ok) {
    return {
      status: 403,
      body: { error: "Cross-origin request rejected.", code: "CSRF_ORIGIN_MISMATCH" },
    };
  }
  return null;
}

async function createCustomerSession(
  db: AppDatabase,
  params: {
    tenantId: string;
    customerId: string;
    ipHash: string | null;
    userAgent: string | null;
    nowMs: number;
  }
) {
  const sessionId = `csess_${generateSecureToken(16)}`;
  const sessionToken = generateSecureToken(32);
  const tokenHash = await sha256Base64Url(sessionToken);
  const csrfToken = generateSecureToken(24);
  const csrfTokenHash = await sha256Base64Url(csrfToken);
  const expiresAt = new Date(params.nowMs + CUSTOMER_SESSION_TTL_SECONDS * 1000).toISOString();

  await db.insert(customerSessions).values({
    id: sessionId,
    tenantId: params.tenantId,
    customerId: params.customerId,
    tokenHash,
    csrfTokenHash,
    ipHash: params.ipHash,
    userAgent: params.userAgent ? params.userAgent.slice(0, 255) : null,
    expiresAt,
  });

  return { sessionId, sessionToken, csrfToken, expiresAt };
}

export async function revokeAllCustomerSessions(
  db: AppDatabase,
  tenantId: string,
  customerId: string,
  nowMs = Date.now()
): Promise<void> {
  await db
    .update(customerSessions)
    .set({ revokedAt: new Date(nowMs).toISOString() })
    .where(
      and(
        eq(customerSessions.tenantId, tenantId),
        eq(customerSessions.customerId, customerId),
        isNull(customerSessions.revokedAt)
      )
    );
}

export async function resolveAuthenticatedCustomerSession(
  deps: CustomerAuthDeps,
  tenantId: string
): Promise<
  | {
      ok: true;
      session: typeof customerSessions.$inferSelect;
      customer: CustomerRow;
    }
  | { ok: false; hadCookie: boolean; reason: string }
> {
  const isSecure = isSecureRequestUrl(deps.requestUrl);
  const rawToken = extractCustomerSessionTokenFromHeaders(deps.headers, isSecure);
  if (!rawToken) {
    return { ok: false, hadCookie: false, reason: "no_cookie" };
  }

  const nowIso = new Date(deps.nowMs ?? Date.now()).toISOString();
  const tokenHash = await sha256Base64Url(rawToken);
  const rows = await deps.db
    .select({
      session: customerSessions,
      customer: customers,
    })
    .from(customerSessions)
    .innerJoin(customers, eq(customerSessions.customerId, customers.id))
    .where(
      and(
        eq(customerSessions.tokenHash, tokenHash),
        eq(customerSessions.tenantId, tenantId),
        eq(customers.tenantId, tenantId),
        isNull(customerSessions.revokedAt),
        gt(customerSessions.expiresAt, nowIso)
      )
    )
    .limit(1);

  const match = rows[0];
  if (!match) {
    return { ok: false, hadCookie: true, reason: "invalid_or_expired" };
  }
  if (match.customer.accountStatus !== "active") {
    return { ok: false, hadCookie: true, reason: "suspended" };
  }

  return { ok: true, session: match.session, customer: match.customer };
}

/**
 * Resolves whether a given origin is allowed for credentialed CORS on a customer auth route.
 */
export async function isTrustedTenantOrigin(
  db: AppDatabase,
  rawTenantSlug: string,
  origin: string
): Promise<boolean> {
  let originHost: string | null = null;
  try {
    originHost = normalizeStrictHostname(new URL(origin).hostname);
  } catch {
    return false;
  }
  if (!originHost) return false;

  const slug = rawTenantSlug.trim().toLowerCase();
  if (!SLUG_REGEX.test(slug)) return false;

  const tenantRows = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.slug, slug))
    .limit(1);
  const tenant = tenantRows[0];
  if (!tenant) return false;

  const domRows = await db
    .select({ hostname: domains.hostname })
    .from(domains)
    .where(and(eq(domains.tenantId, tenant.id), eq(domains.verificationStatus, "verified")));
  if (domRows.some((d) => normalizeStrictHostname(d.hostname) === originHost)) {
    return true;
  }

  const websiteConfig = await loadTenantWebsiteConfig(db, tenant.id);
  for (const rawUrl of [websiteConfig.devWebsiteUrl, websiteConfig.prodWebsiteUrl]) {
    if (!rawUrl) continue;
    try {
      if (normalizeStrictHostname(new URL(rawUrl).hostname) === originHost) {
        return true;
      }
    } catch {
      // ignore invalid URL
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// 1. POST /api/v1/storefront/:tenant/auth/register
// ---------------------------------------------------------------------------
export async function customerRegister(
  deps: CustomerAuthDeps,
  tenantSlug: string,
  payload: Record<string, unknown>
): Promise<CustomerServiceResult> {
  const tenantRes = await resolveActiveTenantForCustomerAuth(deps, tenantSlug);
  if (!tenantRes.ok) return tenantRes.res;
  const { tenant, allowedMutationOrigins } = tenantRes;

  const originFail = checkMutationOrigin(deps, "POST", allowedMutationOrigins);
  if (originFail) return originFail;

  const nowMs = deps.nowMs ?? Date.now();
  const ipHash = await sha256Base64Url(getClientIpKey(deps.headers));
  const rl = await consumeRateLimit({
    store: deps.rateLimitStore,
    policy: RATE_LIMIT_POLICIES.customer_register,
    subjectKey: `${tenant.id}:${ipHash}`,
    nowMs,
  });
  if (!rl.allowed) {
    return {
      status: 429,
      body: {
        error: "Too many registration attempts. Please try again later.",
        code: "RATE_LIMITED",
        retryAfterSeconds: rl.retryAfterSeconds,
      },
    };
  }

  const fullNameRaw = typeof payload.fullName === "string" ? payload.fullName.trim() : "";
  const emailRaw = typeof payload.email === "string" ? payload.email : "";
  const mobileRaw =
    typeof payload.mobile === "string"
      ? payload.mobile
      : typeof payload.phone === "string"
        ? payload.phone
        : "";
  const password = typeof payload.password === "string" ? payload.password : "";
  const confirmPassword = typeof payload.confirmPassword === "string" ? payload.confirmPassword : "";

  const fieldErrors: Record<string, string> = {};
  const nameErr = validateFullName(fullNameRaw);
  if (nameErr) fieldErrors.fullName = nameErr;

  const normalizedEmail = normalizeCustomerEmail(emailRaw);
  if (!isValidCustomerEmail(normalizedEmail)) {
    fieldErrors.email = "Please enter a valid email address.";
  }

  const normalizedMobile = normalizeCustomerMobile(mobileRaw);
  if (!isValidCustomerMobile(normalizedMobile)) {
    fieldErrors.mobile = "Please enter a valid mobile number.";
  }

  const pwErr = validateCustomerPassword(password);
  if (pwErr) fieldErrors.password = pwErr;

  if (!confirmPassword || password !== confirmPassword) {
    fieldErrors.confirmPassword = "Passwords do not match.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      status: 400,
      body: {
        error: Object.values(fieldErrors)[0] ?? "Invalid registration details.",
        code: "VALIDATION_ERROR",
        fieldErrors,
      },
    };
  }

  const existing = await deps.db
    .select({ id: customers.id, passwordHash: customers.passwordHash })
    .from(customers)
    .where(and(eq(customers.tenantId, tenant.id), sql`lower(${customers.email}) = ${normalizedEmail}`))
    .limit(1);

  if (existing[0]) {
    return {
      status: 409,
      body: {
        error: "An account with this email already exists for this store.",
        code: "EMAIL_EXISTS",
        fieldErrors: { email: "An account with this email already exists." },
      },
    };
  }

  const passwordHash = await hashPassword(password);
  const customerId = `cust_${generateSecureToken(12)}`;
  const nowIso = new Date(nowMs).toISOString();

  try {
    await deps.db.insert(customers).values({
      id: customerId,
      tenantId: tenant.id,
      userId: null, // Strictly never linked to admin `users`
      fullName: fullNameRaw,
      email: normalizedEmail,
      phone: normalizedMobile,
      city: "",
      country: "India",
      passwordHash,
      accountStatus: "active",
      emailVerified: false, // Never mark unverified email as verified
      lastLoginAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.toLowerCase().includes("unique")) {
      return {
        status: 409,
        body: {
          error: "An account with this email already exists for this store.",
          code: "EMAIL_EXISTS",
          fieldErrors: { email: "An account with this email already exists." },
        },
      };
    }
    throw err;
  }

  const createdRows = await deps.db
    .select()
    .from(customers)
    .where(and(eq(customers.id, customerId), eq(customers.tenantId, tenant.id)))
    .limit(1);

  await recordAuditLog(deps.db, {
    tenantId: tenant.id,
    scope: "tenant",
    action: "customer.registered",
    targetType: "customer",
    targetId: customerId,
    ipHash,
    metadata: { emailVerified: false },
  });

  return {
    status: 201,
    body: {
      ok: true,
      customer: projectPublicCustomer(createdRows[0]!),
      message: "Account created successfully. You can now sign in.",
    },
  };
}

// ---------------------------------------------------------------------------
// 2. POST /api/v1/storefront/:tenant/auth/login
// ---------------------------------------------------------------------------
export async function customerLogin(
  deps: CustomerAuthDeps,
  tenantSlug: string,
  payload: Record<string, unknown>
): Promise<CustomerServiceResult> {
  const tenantRes = await resolveActiveTenantForCustomerAuth(deps, tenantSlug);
  if (!tenantRes.ok) return tenantRes.res;
  const { tenant, allowedMutationOrigins } = tenantRes;

  const originFail = checkMutationOrigin(deps, "POST", allowedMutationOrigins);
  if (originFail) return originFail;

  const emailRaw = typeof payload.email === "string" ? payload.email : "";
  const password = typeof payload.password === "string" ? payload.password : "";
  const normalizedEmail = normalizeCustomerEmail(emailRaw);

  const nowMs = deps.nowMs ?? Date.now();
  const ipHash = await sha256Base64Url(getClientIpKey(deps.headers));
  const emailHash = await sha256Base64Url(`${tenant.id}:${normalizedEmail || "empty"}`);

  const rlIp = await consumeRateLimit({
    store: deps.rateLimitStore,
    policy: RATE_LIMIT_POLICIES.customer_login,
    subjectKey: `${tenant.id}:ip:${ipHash}`,
    nowMs,
  });
  const rlAcct = await consumeRateLimit({
    store: deps.rateLimitStore,
    policy: RATE_LIMIT_POLICIES.customer_login,
    subjectKey: `${tenant.id}:acct:${emailHash}`,
    nowMs,
  });
  if (!rlIp.allowed || !rlAcct.allowed) {
    return {
      status: 429,
      body: {
        error: "Too many sign-in attempts. Please wait and try again.",
        code: "RATE_LIMITED",
        retryAfterSeconds: Math.max(rlIp.retryAfterSeconds, rlAcct.retryAfterSeconds),
      },
    };
  }

  if (!isValidCustomerEmail(normalizedEmail) || !password) {
    await verifyPassword(password || "invalid-placeholder", DUMMY_PASSWORD_HASH);
    return {
      status: 401,
      body: { error: "Invalid email or password.", code: "INVALID_CREDENTIALS" },
    };
  }

  const rows = await deps.db
    .select()
    .from(customers)
    .where(and(eq(customers.tenantId, tenant.id), sql`lower(${customers.email}) = ${normalizedEmail}`))
    .limit(1);

  const customer = rows[0];
  if (!customer || !customer.passwordHash) {
    await verifyPassword(password, DUMMY_PASSWORD_HASH);
    return {
      status: 401,
      body: { error: "Invalid email or password.", code: "INVALID_CREDENTIALS" },
    };
  }

  const passwordOk = await verifyPassword(password, customer.passwordHash);
  if (!passwordOk) {
    return {
      status: 401,
      body: { error: "Invalid email or password.", code: "INVALID_CREDENTIALS" },
    };
  }

  if (customer.accountStatus !== "active") {
    return {
      status: 403,
      body: {
        error: "Your account has been suspended. Please contact the store for assistance.",
        code: "ACCOUNT_SUSPENDED",
      },
    };
  }

  // Rotate any existing customer session token to prevent session fixation
  const isSecure = isSecureRequestUrl(deps.requestUrl);
  const existingToken = extractCustomerSessionTokenFromHeaders(deps.headers, isSecure);
  if (existingToken) {
    const existingHash = await sha256Base64Url(existingToken);
    await deps.db
      .update(customerSessions)
      .set({ revokedAt: new Date(nowMs).toISOString() })
      .where(and(eq(customerSessions.tokenHash, existingHash), isNull(customerSessions.revokedAt)));
  }

  const session = await createCustomerSession(deps.db, {
    tenantId: tenant.id,
    customerId: customer.id,
    ipHash,
    userAgent: deps.headers.get("user-agent"),
    nowMs,
  });

  const nowIso = new Date(nowMs).toISOString();
  await deps.db
    .update(customers)
    .set({ lastLoginAt: nowIso, updatedAt: nowIso })
    .where(and(eq(customers.id, customer.id), eq(customers.tenantId, tenant.id)));

  await recordAuditLog(deps.db, {
    tenantId: tenant.id,
    scope: "tenant",
    action: "customer.login",
    targetType: "customer",
    targetId: customer.id,
    ipHash,
    metadata: {},
  });

  const updatedCustomer: CustomerRow = { ...customer, lastLoginAt: nowIso, updatedAt: nowIso };
  return {
    status: 200,
    body: {
      ok: true,
      customer: projectPublicCustomer(updatedCustomer),
      csrfToken: session.csrfToken,
    },
    setCookies: [
      buildCustomerSessionSetCookie(session.sessionToken, CUSTOMER_SESSION_TTL_SECONDS, isSecure),
      buildCustomerCsrfSetCookie(session.csrfToken, CUSTOMER_SESSION_TTL_SECONDS, isSecure),
    ],
  };
}

// ---------------------------------------------------------------------------
// 3. POST /api/v1/storefront/:tenant/auth/logout
// ---------------------------------------------------------------------------
export async function customerLogout(
  deps: CustomerAuthDeps,
  tenantSlug: string
): Promise<CustomerServiceResult> {
  const isSecure = isSecureRequestUrl(deps.requestUrl);
  const tenantRes = await resolveActiveTenantForCustomerAuth(deps, tenantSlug);
  if (!tenantRes.ok) {
    return {
      status: 200,
      body: { ok: true },
      setCookies: clearCustomerCookies(isSecure),
    };
  }
  const { tenant, allowedMutationOrigins } = tenantRes;

  const originFail = checkMutationOrigin(deps, "POST", allowedMutationOrigins);
  if (originFail) return originFail;

  const auth = await resolveAuthenticatedCustomerSession(deps, tenant.id);
  if (auth.ok) {
    const csrfOk = await verifySessionCsrfToken({
      submittedToken: deps.headers.get(CSRF_HEADER_NAME),
      storedCsrfTokenHash: auth.session.csrfTokenHash,
    });
    if (!csrfOk) {
      return {
        status: 403,
        body: { error: "Invalid or missing CSRF token.", code: "CSRF_TOKEN_INVALID" },
      };
    }

    const nowMs = deps.nowMs ?? Date.now();
    await deps.db
      .update(customerSessions)
      .set({ revokedAt: new Date(nowMs).toISOString() })
      .where(and(eq(customerSessions.id, auth.session.id), eq(customerSessions.tenantId, tenant.id)));

    await recordAuditLog(deps.db, {
      tenantId: tenant.id,
      scope: "tenant",
      action: "customer.logout",
      targetType: "customer",
      targetId: auth.customer.id,
      metadata: {},
    });
  }

  return {
    status: 200,
    body: { ok: true },
    setCookies: clearCustomerCookies(isSecure),
  };
}

// ---------------------------------------------------------------------------
// 4. GET /api/v1/storefront/:tenant/auth/session
// ---------------------------------------------------------------------------
export async function getCustomerSession(
  deps: CustomerAuthDeps,
  tenantSlug: string
): Promise<CustomerServiceResult> {
  const isSecure = isSecureRequestUrl(deps.requestUrl);
  const tenantRes = await resolveActiveTenantForCustomerAuth(deps, tenantSlug);
  if (!tenantRes.ok) return tenantRes.res;
  const { tenant } = tenantRes;

  const auth = await resolveAuthenticatedCustomerSession(deps, tenant.id);
  if (!auth.ok) {
    return {
      status: 200,
      body: { ok: true, authenticated: false, customer: null },
      setCookies: auth.hadCookie ? clearCustomerCookies(isSecure) : undefined,
    };
  }

  // Refresh CSRF token safely in response/cookie ONLY (does not rotate session ID on read)
  const freshCsrf = generateSecureToken(24);
  const freshCsrfHash = await sha256Base64Url(freshCsrf);
  const nowIso = new Date(deps.nowMs ?? Date.now()).toISOString();
  await deps.db
    .update(customerSessions)
    .set({ csrfTokenHash: freshCsrfHash, lastSeenAt: nowIso })
    .where(and(eq(customerSessions.id, auth.session.id), eq(customerSessions.tenantId, tenant.id)));

  return {
    status: 200,
    body: {
      ok: true,
      authenticated: true,
      customer: projectPublicCustomer(auth.customer),
      csrfToken: freshCsrf,
    },
    setCookies: [buildCustomerCsrfSetCookie(freshCsrf, CUSTOMER_SESSION_TTL_SECONDS, isSecure)],
  };
}

// ---------------------------------------------------------------------------
// 5. POST /api/v1/storefront/:tenant/auth/forgot-password
// ---------------------------------------------------------------------------
export async function customerForgotPassword(
  deps: CustomerAuthDeps,
  tenantSlug: string,
  payload: Record<string, unknown>
): Promise<CustomerServiceResult> {
  const tenantRes = await resolveActiveTenantForCustomerAuth(deps, tenantSlug);
  if (!tenantRes.ok) return tenantRes.res;
  const { tenant, allowedMutationOrigins } = tenantRes;

  const originFail = checkMutationOrigin(deps, "POST", allowedMutationOrigins);
  if (originFail) return originFail;

  const nowMs = deps.nowMs ?? Date.now();
  const ipHash = await sha256Base64Url(getClientIpKey(deps.headers));
  const emailRaw = typeof payload.email === "string" ? payload.email : "";
  const normalizedEmail = normalizeCustomerEmail(emailRaw);

  const rlIp = await consumeRateLimit({
    store: deps.rateLimitStore,
    policy: RATE_LIMIT_POLICIES.customer_forgot_password,
    subjectKey: `${tenant.id}:ip:${ipHash}`,
    nowMs,
  });
  const emailKey = await sha256Base64Url(`${tenant.id}:${normalizedEmail || "empty"}`);
  const rlEmail = await consumeRateLimit({
    store: deps.rateLimitStore,
    policy: RATE_LIMIT_POLICIES.customer_forgot_password,
    subjectKey: `${tenant.id}:email:${emailKey}`,
    nowMs,
  });
  if (!rlIp.allowed || !rlEmail.allowed) {
    return {
      status: 429,
      body: {
        error: "Too many password reset requests. Please try again later.",
        code: "RATE_LIMITED",
        retryAfterSeconds: Math.max(rlIp.retryAfterSeconds, rlEmail.retryAfterSeconds),
      },
    };
  }

  const genericOk: CustomerServiceResult = {
    status: 200,
    body: {
      ok: true,
      message: "If an account exists for that email, a password reset link has been sent.",
    },
  };

  if (!isValidCustomerEmail(normalizedEmail)) {
    return {
      status: 400,
      body: {
        error: "Please enter a valid email address.",
        code: "VALIDATION_ERROR",
        fieldErrors: { email: "Please enter a valid email address." },
      },
    };
  }

  const rows = await deps.db
    .select()
    .from(customers)
    .where(and(eq(customers.tenantId, tenant.id), sql`lower(${customers.email}) = ${normalizedEmail}`))
    .limit(1);

  const customer = rows[0];
  if (!customer || !customer.passwordHash || customer.accountStatus !== "active") {
    return genericOk;
  }

  // Strictly use database-driven trusted website URL configuration; NEVER trust Host/Origin/X-Forwarded-Host!
  const websiteConfig = await loadTenantWebsiteConfig(deps.db, tenant.id);
  const trustedWebsiteBase = websiteConfig.resolvedWebsiteUrl?.replace(/\/+$/, "") ?? null;
  if (!trustedWebsiteBase) {
    await recordAuditLog(deps.db, {
      tenantId: tenant.id,
      scope: "tenant",
      action: "customer.password_reset.website_unconfigured",
      targetType: "customer",
      targetId: customer.id,
      metadata: {},
    });
    return genericOk;
  }

  const rawToken = generateSecureToken(32);
  const tokenHash = await sha256Base64Url(rawToken);
  const expiresAt = new Date(nowMs + CUSTOMER_RESET_TOKEN_TTL_SECONDS * 1000).toISOString();

  await deps.db.insert(customerPasswordResetTokens).values({
    id: `crst_${generateSecureToken(12)}`,
    tenantId: tenant.id,
    customerId: customer.id,
    tokenHash,
    expiresAt,
  });

  const resetUrl = `${trustedWebsiteBase}/account?mode=reset&token=${encodeURIComponent(rawToken)}`;

  if (deps.onResetTokenIssued) {
    await deps.onResetTokenIssued({
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      businessName: tenant.businessName,
      customerId: customer.id,
      email: customer.email,
      token: rawToken,
      resetUrl,
      expiresAt,
    });
  } else {
    const emailResult = await sendCustomerPasswordResetEmail({
      toEmail: customer.email,
      businessName: tenant.businessName,
      resetUrl,
      expiresMinutes: 15,
    });
    if (!emailResult.ok) {
      await recordAuditLog(deps.db, {
        tenantId: tenant.id,
        scope: "tenant",
        action:
          emailResult.status === "pending_configuration"
            ? "customer.password_reset.email_pending_config"
            : "customer.password_reset.email_failed",
        targetType: "customer",
        targetId: customer.id,
        metadata: { status: emailResult.status },
      });
    }
  }

  await recordAuditLog(deps.db, {
    tenantId: tenant.id,
    scope: "tenant",
    action: "customer.password_reset.requested",
    targetType: "customer",
    targetId: customer.id,
    ipHash,
    metadata: {},
  });

  return genericOk;
}

// ---------------------------------------------------------------------------
// 6. POST /api/v1/storefront/:tenant/auth/reset-password
// ---------------------------------------------------------------------------
export async function customerResetPassword(
  deps: CustomerAuthDeps,
  tenantSlug: string,
  payload: Record<string, unknown>
): Promise<CustomerServiceResult> {
  const tenantRes = await resolveActiveTenantForCustomerAuth(deps, tenantSlug);
  if (!tenantRes.ok) return tenantRes.res;
  const { tenant, allowedMutationOrigins } = tenantRes;

  const originFail = checkMutationOrigin(deps, "POST", allowedMutationOrigins);
  if (originFail) return originFail;

  const nowMs = deps.nowMs ?? Date.now();
  const ipHash = await sha256Base64Url(getClientIpKey(deps.headers));
  const rl = await consumeRateLimit({
    store: deps.rateLimitStore,
    policy: RATE_LIMIT_POLICIES.customer_reset_password,
    subjectKey: `${tenant.id}:${ipHash}`,
    nowMs,
  });
  if (!rl.allowed) {
    return {
      status: 429,
      body: {
        error: "Too many password reset attempts. Please try again later.",
        code: "RATE_LIMITED",
        retryAfterSeconds: rl.retryAfterSeconds,
      },
    };
  }

  const token = typeof payload.token === "string" ? payload.token.trim() : "";
  const password = typeof payload.password === "string" ? payload.password : "";
  const confirmPassword =
    typeof payload.confirmPassword === "string" ? payload.confirmPassword : password;

  if (!token || token.length < 16) {
    return {
      status: 400,
      body: { error: "Invalid or expired password reset link.", code: "INVALID_RESET_TOKEN" },
    };
  }

  const pwErr = validateCustomerPassword(password);
  if (pwErr) {
    return {
      status: 400,
      body: { error: pwErr, code: "VALIDATION_ERROR", fieldErrors: { password: pwErr } },
    };
  }
  if (password !== confirmPassword) {
    return {
      status: 400,
      body: {
        error: "Passwords do not match.",
        code: "VALIDATION_ERROR",
        fieldErrors: { confirmPassword: "Passwords do not match." },
      },
    };
  }

  const tokenHash = await sha256Base64Url(token);
  const nowIso = new Date(nowMs).toISOString();

  // Atomic single-use consumption scoped strictly to the resolved tenant
  const consumed = await deps.db
    .update(customerPasswordResetTokens)
    .set({ usedAt: nowIso })
    .where(
      and(
        eq(customerPasswordResetTokens.tokenHash, tokenHash),
        eq(customerPasswordResetTokens.tenantId, tenant.id),
        isNull(customerPasswordResetTokens.usedAt),
        gt(customerPasswordResetTokens.expiresAt, nowIso)
      )
    )
    .returning({
      id: customerPasswordResetTokens.id,
      customerId: customerPasswordResetTokens.customerId,
    });

  const tokenRow = consumed[0];
  if (!tokenRow) {
    return {
      status: 400,
      body: { error: "Invalid or expired password reset link.", code: "INVALID_RESET_TOKEN" },
    };
  }

  const newPasswordHash = await hashPassword(password);
  await deps.db
    .update(customers)
    .set({ passwordHash: newPasswordHash, updatedAt: nowIso })
    .where(and(eq(customers.id, tokenRow.customerId), eq(customers.tenantId, tenant.id)));

  // Invalidate any other unused reset tokens for this customer
  await deps.db
    .update(customerPasswordResetTokens)
    .set({ usedAt: nowIso })
    .where(
      and(
        eq(customerPasswordResetTokens.tenantId, tenant.id),
        eq(customerPasswordResetTokens.customerId, tokenRow.customerId),
        isNull(customerPasswordResetTokens.usedAt)
      )
    );

  // Revoke all previous customer sessions on password reset
  await revokeAllCustomerSessions(deps.db, tenant.id, tokenRow.customerId, nowMs);

  await recordAuditLog(deps.db, {
    tenantId: tenant.id,
    scope: "tenant",
    action: "customer.password_reset.completed",
    targetType: "customer",
    targetId: tokenRow.customerId,
    ipHash,
    metadata: {},
  });

  const isSecure = isSecureRequestUrl(deps.requestUrl);
  return {
    status: 200,
    body: {
      ok: true,
      message: "Your password has been updated. Please sign in with your new password.",
    },
    setCookies: clearCustomerCookies(isSecure),
  };
}

// ---------------------------------------------------------------------------
// 7. GET /api/v1/storefront/:tenant/account/profile
// ---------------------------------------------------------------------------
export async function getCustomerProfile(
  deps: CustomerAuthDeps,
  tenantSlug: string
): Promise<CustomerServiceResult> {
  const tenantRes = await resolveActiveTenantForCustomerAuth(deps, tenantSlug);
  if (!tenantRes.ok) return tenantRes.res;
  const { tenant } = tenantRes;

  const auth = await resolveAuthenticatedCustomerSession(deps, tenant.id);
  if (!auth.ok) {
    return {
      status: 401,
      body: { error: "Please sign in to access your account.", code: "UNAUTHENTICATED" },
    };
  }

  return {
    status: 200,
    body: { ok: true, customer: projectPublicCustomer(auth.customer) },
  };
}

// ---------------------------------------------------------------------------
// 8. PATCH /api/v1/storefront/:tenant/account/profile
// ---------------------------------------------------------------------------
export async function updateCustomerProfile(
  deps: CustomerAuthDeps,
  tenantSlug: string,
  payload: Record<string, unknown>
): Promise<CustomerServiceResult> {
  const tenantRes = await resolveActiveTenantForCustomerAuth(deps, tenantSlug);
  if (!tenantRes.ok) return tenantRes.res;
  const { tenant, allowedMutationOrigins } = tenantRes;

  const originFail = checkMutationOrigin(deps, "PATCH", allowedMutationOrigins);
  if (originFail) return originFail;

  const auth = await resolveAuthenticatedCustomerSession(deps, tenant.id);
  if (!auth.ok) {
    return {
      status: 401,
      body: { error: "Please sign in to update your profile.", code: "UNAUTHENTICATED" },
    };
  }

  const csrfOk = await verifySessionCsrfToken({
    submittedToken: deps.headers.get(CSRF_HEADER_NAME),
    storedCsrfTokenHash: auth.session.csrfTokenHash,
  });
  if (!csrfOk) {
    return {
      status: 403,
      body: { error: "Invalid or missing CSRF token.", code: "CSRF_TOKEN_INVALID" },
    };
  }

  const nowMs = deps.nowMs ?? Date.now();
  const rl = await consumeRateLimit({
    store: deps.rateLimitStore,
    policy: RATE_LIMIT_POLICIES.customer_profile_update,
    subjectKey: `${tenant.id}:${auth.customer.id}`,
    nowMs,
  });
  if (!rl.allowed) {
    return {
      status: 429,
      body: { error: "Too many profile updates. Please try again shortly.", code: "RATE_LIMITED" },
    };
  }

  const fieldErrors: Record<string, string> = {};
  const nextName =
    typeof payload.fullName === "string" ? payload.fullName.trim() : auth.customer.fullName;
  const nameErr = validateFullName(nextName);
  if (nameErr) fieldErrors.fullName = nameErr;

  const nextMobileRaw =
    typeof payload.mobile === "string"
      ? payload.mobile
      : typeof payload.phone === "string"
        ? payload.phone
        : auth.customer.phone;
  const nextMobile = normalizeCustomerMobile(nextMobileRaw);
  if (!isValidCustomerMobile(nextMobile)) {
    fieldErrors.mobile = "Please enter a valid mobile number.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      status: 400,
      body: {
        error: Object.values(fieldErrors)[0] ?? "Invalid profile values.",
        code: "VALIDATION_ERROR",
        fieldErrors,
      },
    };
  }

  const nowIso = new Date(nowMs).toISOString();
  await deps.db
    .update(customers)
    .set({ fullName: nextName, phone: nextMobile, updatedAt: nowIso })
    .where(and(eq(customers.id, auth.customer.id), eq(customers.tenantId, tenant.id)));

  const updated: CustomerRow = {
    ...auth.customer,
    fullName: nextName,
    phone: nextMobile,
    updatedAt: nowIso,
  };

  await recordAuditLog(deps.db, {
    tenantId: tenant.id,
    scope: "tenant",
    action: "customer.profile_updated",
    targetType: "customer",
    targetId: auth.customer.id,
    metadata: {},
  });

  return {
    status: 200,
    body: {
      ok: true,
      customer: projectPublicCustomer(updated),
      message: "Profile updated successfully.",
    },
  };
}

export type { CustomerAccountStatus };
