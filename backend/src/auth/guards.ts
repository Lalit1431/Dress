import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { platformSettings } from "@/db/schema";
import {
  createTenantDb,
  resolveTenantMembership,
  validateHostScopedSession,
} from "@/db/tenant";
import {
  classifyHostAndRoute,
  type TenantHostResolver,
  type TrustedHostConfig,
} from "@/lib/routing/host-classifier";
import { extractSessionTokenFromHeaders } from "./cookies";
import { sha256Base64Url } from "./crypto";
import {
  CSRF_HEADER_NAME,
  isStateChangingMethod,
  verifySameOriginRequest,
  verifySessionCsrfToken,
} from "./csrf";
import { recordAuditLog } from "./session";

export interface AuthGuardInput {
  db: AppDatabase;
  requestUrl: string;
  hostHeader?: string | null;
  headers: Headers;
  method: string;
  hostConfig?: TrustedHostConfig;
  allowedMutationOrigins?: readonly string[];
  resolveTenantByHost: TenantHostResolver;
  requireCsrfOnMutation?: boolean;
  nowIso?: string;
}

export interface GuardFailure {
  ok: false;
  status: 400 | 401 | 403 | 404 | 409;
  code: string;
  message: string;
  mfaEnrolled?: boolean;
}

async function checkMutationSecurity(params: {
  method: string;
  trustedHostname: string;
  headers: Headers;
  storedCsrfTokenHash: string;
  requireCsrfOnMutation?: boolean;
  allowedOrigins?: readonly string[];
}): Promise<{ ok: true } | GuardFailure> {
  if (!isStateChangingMethod(params.method) || params.requireCsrfOnMutation === false) {
    return { ok: true };
  }

  const originCheck = verifySameOriginRequest({
    method: params.method,
    trustedHostname: params.trustedHostname,
    originHeader: params.headers.get("origin"),
    refererHeader: params.headers.get("referer"),
    allowedOrigins: params.allowedOrigins ? [...params.allowedOrigins] : undefined,
  });
  if (!originCheck.ok) {
    return {
      ok: false,
      status: 403,
      code: "CSRF_ORIGIN_MISMATCH",
      message: "Cross-origin state-changing request rejected.",
    };
  }

  const csrfOk = await verifySessionCsrfToken({
    submittedToken: params.headers.get(CSRF_HEADER_NAME),
    storedCsrfTokenHash: params.storedCsrfTokenHash,
  });
  if (!csrfOk) {
    return {
      ok: false,
      status: 403,
      code: "CSRF_TOKEN_INVALID",
      message: "Invalid or missing CSRF token.",
    };
  }

  return { ok: true };
}

/**
 * Reads whether Super Admin TOTP MFA is currently enforced in platform_settings.
 * Defaults to `true` (production-safe) if the settings row does not exist yet.
 */
export async function isSuperAdminMfaRequired(db: AppDatabase): Promise<boolean> {
  const settingsRows = await db
    .select({ mfaRequiredForSuperAdmin: platformSettings.mfaRequiredForSuperAdmin })
    .from(platformSettings)
    .where(eq(platformSettings.id, "default"))
    .limit(1);
  return settingsRows[0]?.mfaRequiredForSuperAdmin ?? true;
}

/**
 * Enforces Platform Super Admin authentication, strict host separation (`platform_primary`),
 * per-session CSRF on mutations, and TOTP MFA verification when enabled.
 */
export async function requirePlatformSuperAdmin(
  input: AuthGuardInput & { allowPendingMfa?: boolean }
) {
  const decision = await classifyHostAndRoute({
    requestUrl: input.requestUrl,
    hostHeader: input.hostHeader,
    pathname: "/admin",
    hostConfig: input.hostConfig,
    resolveTenantByHost: input.resolveTenantByHost,
  });

  if (decision.hostKind !== "platform_primary" || !decision.trustedHostname) {
    return {
      ok: false,
      status: 403,
      code: "PLATFORM_HOST_REQUIRED",
      message: "Platform Super Admin endpoints are restricted to the primary platform host.",
    } satisfies GuardFailure;
  }

  const sessionToken = extractSessionTokenFromHeaders(input.headers);
  if (!sessionToken) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHENTICATED",
      message: "Platform administrator sign-in required.",
    } satisfies GuardFailure;
  }

  const tokenHash = await sha256Base64Url(sessionToken);
  const validated = await validateHostScopedSession(input.db, {
    tokenHash,
    requestHost: decision.trustedHostname,
    expectedHostKind: "platform_admin",
    nowIso: input.nowIso,
  });

  if (!validated || !validated.user.isPlatformAdmin) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHENTICATED",
      message: "Valid Super Admin host session required.",
    } satisfies GuardFailure;
  }

  const csrfCheck = await checkMutationSecurity({
    method: input.method,
    trustedHostname: decision.trustedHostname,
    headers: input.headers,
    storedCsrfTokenHash: validated.session.csrfTokenHash,
    requireCsrfOnMutation: input.requireCsrfOnMutation,
    allowedOrigins: input.allowedMutationOrigins,
  });
  if (!csrfCheck.ok) return csrfCheck;

  const mfaRequired = await isSuperAdminMfaRequired(input.db);
  if (
    mfaRequired &&
    !input.allowPendingMfa &&
    (!validated.user.mfaEnabled || !validated.session.mfaVerified)
  ) {
    return {
      ok: false,
      status: 403,
      code: "MFA_REQUIRED",
      mfaEnrolled: validated.user.mfaEnabled,
      message: validated.user.mfaEnabled
        ? "Multi-factor authentication verification required."
        : "Super Admin TOTP MFA enrollment required.",
    } satisfies GuardFailure;
  }

  return {
    ok: true as const,
    user: validated.user,
    session: validated.session,
    trustedHostname: decision.trustedHostname,
  };
}

/**
 * Resolves and verifies active tenant membership for BOTH shared Store Admin access modes:
 * 1) Platform URL (/store-admin) using `session.activeTenantId` + active membership
 * 2) Customer Custom Domain (/admin) using verified hostname's tenant + active membership
 * Never accepts arbitrary tenantId parameters from client headers, query strings, or bodies.
 */
export async function requireTenantMembership(input: AuthGuardInput) {
  const decision = await classifyHostAndRoute({
    requestUrl: input.requestUrl,
    hostHeader: input.hostHeader,
    pathname: "/",
    hostConfig: input.hostConfig,
    resolveTenantByHost: input.resolveTenantByHost,
  });

  if (!decision.trustedHostname) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_HOST",
      message: "Trusted hostname could not be verified.",
    } satisfies GuardFailure;
  }

  const sessionToken = extractSessionTokenFromHeaders(input.headers);
  if (!sessionToken) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHENTICATED",
      message: "Authentication required.",
    } satisfies GuardFailure;
  }

  const tokenHash = await sha256Base64Url(sessionToken);

  if (decision.hostKind === "verified_tenant" && decision.tenantContext) {
    const validated = await validateHostScopedSession(input.db, {
      tokenHash,
      requestHost: decision.trustedHostname,
      expectedHostKind: "tenant_custom_domain",
      resolvedTenantId: decision.tenantContext.tenantId,
      nowIso: input.nowIso,
    });

    if (!validated || !validated.membership) {
      return {
        ok: false,
        status: 403,
        code: "MEMBERSHIP_FORBIDDEN",
        message: "Active store membership is required on this domain.",
      } satisfies GuardFailure;
    }

    const csrfCheck = await checkMutationSecurity({
      method: input.method,
      trustedHostname: decision.trustedHostname,
      headers: input.headers,
      storedCsrfTokenHash: validated.session.csrfTokenHash,
      requireCsrfOnMutation: input.requireCsrfOnMutation,
      allowedOrigins: input.allowedMutationOrigins,
    });
    if (!csrfCheck.ok) return csrfCheck;

    return {
      ok: true as const,
      accessMode: "tenant_custom_domain" as const,
      trustedHostname: decision.trustedHostname,
      user: validated.user,
      session: validated.session,
      tenant: validated.membership.tenant,
      membership: validated.membership.membership,
      role: validated.membership.role,
      permissions: validated.membership.permissions,
      tenantDb: createTenantDb(input.db, validated.membership.tenant.id),
    };
  }

  if (decision.hostKind === "platform_primary") {
    const validated = await validateHostScopedSession(input.db, {
      tokenHash,
      requestHost: decision.trustedHostname,
      expectedHostKind: "platform_store_admin",
      nowIso: input.nowIso,
    });

    if (!validated) {
      return {
        ok: false,
        status: 401,
        code: "UNAUTHENTICATED",
        message: "Valid platform store session required.",
      } satisfies GuardFailure;
    }

    const csrfCheck = await checkMutationSecurity({
      method: input.method,
      trustedHostname: decision.trustedHostname,
      headers: input.headers,
      storedCsrfTokenHash: validated.session.csrfTokenHash,
      requireCsrfOnMutation: input.requireCsrfOnMutation,
      allowedOrigins: input.allowedMutationOrigins,
    });
    if (!csrfCheck.ok) return csrfCheck;

    if (!validated.session.activeTenantId) {
      return {
        ok: false,
        status: 409,
        code: "STORE_SELECTION_REQUIRED",
        message: "Select an active store membership before continuing.",
      } satisfies GuardFailure;
    }

    const membership = await resolveTenantMembership(
      input.db,
      validated.user.id,
      validated.session.activeTenantId
    );
    if (!membership) {
      return {
        ok: false,
        status: 403,
        code: "MEMBERSHIP_FORBIDDEN",
        message: "Active store membership is required for the selected store.",
      } satisfies GuardFailure;
    }

    return {
      ok: true as const,
      accessMode: "platform_store_admin" as const,
      trustedHostname: decision.trustedHostname,
      user: validated.user,
      session: validated.session,
      tenant: membership.tenant,
      membership: membership.membership,
      role: membership.role,
      permissions: membership.permissions,
      tenantDb: createTenantDb(input.db, membership.tenant.id),
    };
  }

  return {
    ok: false,
    status: 403,
    code: "HOST_NOT_AUTHORIZED",
    message: "Host is not authorized for administrative access.",
  } satisfies GuardFailure;
}

/**
 * Resolves tenant membership AND verifies an explicit fine-grained store permission key
 * (e.g. `store:products:write`, `store:orders:write`, `store:memberships:manage`).
 */
export async function requireStoreMember(input: AuthGuardInput, permissionKey: string) {
  const membershipResult = await requireTenantMembership(input);
  if (!membershipResult.ok) return membershipResult;

  if (!membershipResult.permissions.has(permissionKey)) {
    await recordAuditLog(input.db, {
      actorUserId: membershipResult.user.id,
      tenantId: membershipResult.tenant.id,
      scope: "tenant",
      action: "auth.permission_denied",
      targetType: "permission",
      targetId: permissionKey,
      host: membershipResult.trustedHostname,
      metadata: { roleId: membershipResult.role.id },
    });

    return {
      ok: false,
      status: 403,
      code: "PERMISSION_DENIED",
      message: `Missing required permission: ${permissionKey}`,
    } satisfies GuardFailure;
  }

  return membershipResult;
}
