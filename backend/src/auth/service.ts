import { and, eq, gt, isNull, lt, or } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { passwordResetTokens, sessions, users } from "@/db/schema";
import {
  resolveTenantMembership,
  resolveUserMemberships,
  validateHostScopedSession,
} from "@/db/tenant";
import {
  classifyHostAndRoute,
  type TenantHostResolver,
  type TrustedHostConfig,
} from "@/lib/routing/host-classifier";
import {
  buildClearSessionCookie,
  buildHostOnlySessionSetCookie,
  extractSessionTokenFromHeaders,
} from "./cookies";
import {
  buildTotpOtpAuthUri,
  decryptSecret,
  encryptSecret,
  generateSecureToken,
  generateTotpSecret,
  hashPassword,
  sha256Base64Url,
  verifyPassword,
  verifyTotpCodeAndGetStep,
} from "./crypto";
import {
  CSRF_HEADER_NAME,
  verifySameOriginRequest,
  verifySessionCsrfToken,
} from "./csrf";
import {
  isSuperAdminMfaRequired,
  requirePlatformSuperAdmin,
  requireTenantMembership,
} from "./guards";
import {
  consumeRateLimit,
  RATE_LIMIT_POLICIES,
  type RateLimitStore,
  type TurnstileVerifier,
  verifyTurnstileToken,
} from "./rate-limit";
import {
  createHostBoundSession,
  recordAuditLog,
  revokeAllUserSessions,
  revokeSessionById,
  rotateSession,
} from "./session";

// Precomputed dummy hash (`pbkdf2_sha256_v1$100000$...`) for constant-time missing-user login checks
const DUMMY_PASSWORD_HASH =
  "pbkdf2_sha256_v1$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export interface AuthServiceDeps {
  db: AppDatabase;
  requestUrl: string;
  hostHeader?: string | null;
  headers: Headers;
  hostConfig?: TrustedHostConfig;
  resolveTenantByHost: TenantHostResolver;
  rateLimitStore?: RateLimitStore;
  turnstileSecretKey?: string;
  turnstileVerifier?: TurnstileVerifier;
  mfaEncryptionKey?: string;
  allowedMutationOrigins?: string[];
  onResetTokenIssued?: (payload: {
    email: string;
    userId: string;
    token: string;
    expiresAt: string;
    isPlatformAdmin: boolean;
    storeNames: string[];
  }) => Promise<void> | void;
  nowMs?: number;
}

export interface ServiceJsonResult {
  status: number;
  body: Record<string, unknown>;
  setCookie?: string;
}

export function resolveManagedSecret(
  explicitValue: string | undefined,
  envKey: "AUTH_MFA_ENCRYPTION_KEY" | "AUTH_MEDIA_SIGNING_KEY",
  devFallback: string
): string {
  const fromEnv = explicitValue ?? process.env[envKey];
  if (fromEnv && fromEnv.length >= 16) {
    return fromEnv;
  }

  if (process.env.NODE_ENV === "production" && process.env.STATIC_EXPORT !== "true") {
    throw new Error(`Required security secret '${envKey}' is not configured.`);
  }

  return devFallback;
}

async function computeClientIpHash(headers: Headers): Promise<string> {
  const rawIp =
    headers.get("cf-connecting-ip") ??
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0] ??
    "local";
  return sha256Base64Url(rawIp.trim());
}

export async function handleLogin(
  deps: AuthServiceDeps,
  payload: {
    email?: unknown;
    password?: unknown;
    portal?: unknown;
    selectedTenantId?: unknown;
    turnstileToken?: unknown;
  }
): Promise<ServiceJsonResult> {
  const decision = await classifyHostAndRoute({
    requestUrl: deps.requestUrl,
    hostHeader: deps.hostHeader,
    pathname: "/api/auth/login",
    hostConfig: deps.hostConfig,
    resolveTenantByHost: deps.resolveTenantByHost,
  });

  if (
    !decision.trustedHostname ||
    decision.hostKind === "rejected_unknown" ||
    decision.hostKind === "platform_demo"
  ) {
    return {
      status: 403,
      body: { error: "Authentication is not enabled on this hostname." },
    };
  }

  const originCheck = verifySameOriginRequest({
    method: "POST",
    trustedHostname: decision.trustedHostname,
    originHeader: deps.headers.get("origin"),
    refererHeader: deps.headers.get("referer"),
    allowedOrigins: deps.allowedMutationOrigins,
  });
  if (!originCheck.ok) {
    return {
      status: 403,
      body: { error: "Cross-origin authentication request rejected." },
    };
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const password = typeof payload.password === "string" ? payload.password : "";
  if (!email || !password) {
    return { status: 400, body: { error: "Email and password are required." } };
  }

  const ipHash = await computeClientIpHash(deps.headers);
  const rateCheck = await consumeRateLimit({
    store: deps.rateLimitStore,
    policy: RATE_LIMIT_POLICIES.login,
    subjectKey: `${decision.trustedHostname}:${ipHash}:${email}`,
    nowMs: deps.nowMs,
  });
  if (!rateCheck.allowed) {
    return {
      status: 429,
      body: {
        error: "Too many login attempts. Please try again later.",
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      },
    };
  }

  const turnstileOk = await verifyTurnstileToken({
    token: typeof payload.turnstileToken === "string" ? payload.turnstileToken : undefined,
    secretKey: deps.turnstileSecretKey,
    verifier: deps.turnstileVerifier,
  });
  if (!turnstileOk) {
    return { status: 403, body: { error: "Bot verification failed." } };
  }

  const userRows = await deps.db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  const user = userRows[0];

  const passwordValid = await verifyPassword(
    password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH
  );
  if (!user || !passwordValid || user.status !== "active") {
    await recordAuditLog(deps.db, {
      actorUserId: user?.id ?? null,
      tenantId: decision.tenantContext?.tenantId ?? null,
      scope: decision.hostKind === "verified_tenant" ? "tenant" : "platform",
      action: "auth.login.failed",
      targetType: "user",
      targetId: user?.id ?? null,
      host: decision.trustedHostname,
      ipHash,
      metadata: { reason: "invalid_credentials" },
    });
    return { status: 401, body: { error: "Invalid email or password." } };
  }

  // Revoke any pre-existing session on the same host before issuing a rotated session
  const previousToken = extractSessionTokenFromHeaders(deps.headers);
  if (previousToken) {
    const prevHash = await sha256Base64Url(previousToken);
    const existing = await deps.db
      .select({ id: sessions.id })
      .from(sessions)
      .where(eq(sessions.tokenHash, prevHash))
      .limit(1);
    if (existing[0]) {
      await revokeSessionById(deps.db, existing[0].id, deps.nowMs);
    }
  }

  const userAgent = deps.headers.get("user-agent");

  // 1. Custom domain login -> store_admin strictly locked to resolved domain tenant
  if (decision.hostKind === "verified_tenant" && decision.tenantContext) {
    if (payload.portal === "platform_admin") {
      return { status: 403, body: { error: "Platform admin login is not allowed on store domains." } };
    }

    const membership = await resolveTenantMembership(
      deps.db,
      user.id,
      decision.tenantContext.tenantId
    );
    if (!membership) {
      await recordAuditLog(deps.db, {
        actorUserId: user.id,
        tenantId: decision.tenantContext.tenantId,
        scope: "tenant",
        action: "auth.login.failed",
        targetType: "membership",
        host: decision.trustedHostname,
        ipHash,
        metadata: { reason: "not_tenant_member" },
      });
      // Generic message prevents membership/email enumeration on custom domains
      return { status: 401, body: { error: "Invalid email or password." } };
    }

    const created = await createHostBoundSession(deps.db, {
      userId: user.id,
      host: decision.trustedHostname,
      hostKind: "tenant_custom_domain",
      activeTenantId: membership.tenant.id,
      mfaVerified: false,
      ipHash,
      userAgent,
      nowMs: deps.nowMs,
    });

    await deps.db
      .update(users)
      .set({ lastLoginAt: new Date(deps.nowMs ?? Date.now()).toISOString() })
      .where(eq(users.id, user.id));

    await recordAuditLog(deps.db, {
      actorUserId: user.id,
      tenantId: membership.tenant.id,
      scope: "tenant",
      action: "auth.login.succeeded",
      targetType: "session",
      targetId: created.sessionId,
      host: decision.trustedHostname,
      ipHash,
      metadata: { portal: "tenant_custom_domain", roleId: membership.role.id },
    });

    return {
      status: 200,
      setCookie: buildHostOnlySessionSetCookie(created.sessionToken, created.ttlSeconds),
      body: {
        ok: true,
        portal: "store_admin",
        csrfToken: created.csrfToken,
        expiresAt: created.expiresAt,
        tenant: {
          id: membership.tenant.id,
          slug: membership.tenant.slug,
          businessName: membership.tenant.businessName,
        },
        roleId: membership.role.id,
      },
    };
  }

  // 2. Platform primary host: strict separation between `platform_admin` and `store_admin`
  const requestedPortal = payload.portal === "platform_admin" ? "platform_admin" : "store_admin";

  if (requestedPortal === "platform_admin") {
    if (!user.isPlatformAdmin) {
      await recordAuditLog(deps.db, {
        actorUserId: user.id,
        scope: "platform",
        action: "auth.login.failed",
        targetType: "platform_admin",
        host: decision.trustedHostname,
        ipHash,
        metadata: { reason: "not_platform_admin" },
      });
      return { status: 401, body: { error: "Invalid email or password." } };
    }

    const mfaRequired = await isSuperAdminMfaRequired(deps.db);

    const created = await createHostBoundSession(deps.db, {
      userId: user.id,
      host: decision.trustedHostname,
      hostKind: "platform_admin",
      activeTenantId: null,
      mfaVerified: !mfaRequired,
      ipHash,
      userAgent,
      nowMs: deps.nowMs,
    });

    await deps.db
      .update(users)
      .set({ lastLoginAt: new Date(deps.nowMs ?? Date.now()).toISOString() })
      .where(eq(users.id, user.id));

    await recordAuditLog(deps.db, {
      actorUserId: user.id,
      scope: "platform",
      action: "auth.login.succeeded",
      targetType: "session",
      targetId: created.sessionId,
      host: decision.trustedHostname,
      ipHash,
      metadata: { portal: "platform_admin", mfaRequired, mfaEnrolled: user.mfaEnabled },
    });

    return {
      status: 200,
      setCookie: buildHostOnlySessionSetCookie(created.sessionToken, created.ttlSeconds),
      body: {
        ok: true,
        portal: "platform_admin",
        mfaRequired,
        mfaEnrolled: user.mfaEnabled,
        csrfToken: created.csrfToken,
        expiresAt: created.expiresAt,
      },
    };
  }

  // 3. Platform primary host `/store-admin`: list ONLY active memberships for authenticated user
  const userMemberships = await resolveUserMemberships(deps.db, user.id);
  if (userMemberships.length === 0) {
    return { status: 401, body: { error: "Invalid email or password." } };
  }

  const requestedTenantId =
    typeof payload.selectedTenantId === "string" ? payload.selectedTenantId.trim() : null;

  let activeTenantId: string | null = null;
  if (requestedTenantId) {
    const allowed = userMemberships.find((m) => m.tenant.id === requestedTenantId);
    if (!allowed) {
      return { status: 403, body: { error: "Membership not found for selected store." } };
    }
    activeTenantId = allowed.tenant.id;
  } else if (userMemberships.length === 1) {
    activeTenantId = userMemberships[0].tenant.id;
  }

  const created = await createHostBoundSession(deps.db, {
    userId: user.id,
    host: decision.trustedHostname,
    hostKind: "platform_store_admin",
    activeTenantId,
    mfaVerified: false,
    ipHash,
    userAgent,
    nowMs: deps.nowMs,
  });

  await deps.db
    .update(users)
    .set({ lastLoginAt: new Date(deps.nowMs ?? Date.now()).toISOString() })
    .where(eq(users.id, user.id));

  await recordAuditLog(deps.db, {
    actorUserId: user.id,
    tenantId: activeTenantId,
    scope: "platform",
    action: "auth.login.succeeded",
    targetType: "session",
    targetId: created.sessionId,
    host: decision.trustedHostname,
    ipHash,
    metadata: { portal: "platform_store_admin", storeCount: userMemberships.length },
  });

  return {
    status: 200,
    setCookie: buildHostOnlySessionSetCookie(created.sessionToken, created.ttlSeconds),
    body: {
      ok: true,
      portal: "store_admin",
      csrfToken: created.csrfToken,
      expiresAt: created.expiresAt,
      activeTenantId,
      stores: userMemberships.map((m) => ({
        tenantId: m.tenant.id,
        slug: m.tenant.slug,
        businessName: m.tenant.businessName,
        roleId: m.role.id,
      })),
    },
  };
}

export async function handleSelectStore(
  deps: AuthServiceDeps,
  payload: { tenantId?: unknown }
): Promise<ServiceJsonResult> {
  const decision = await classifyHostAndRoute({
    requestUrl: deps.requestUrl,
    hostHeader: deps.hostHeader,
    pathname: "/store-admin",
    hostConfig: deps.hostConfig,
    resolveTenantByHost: deps.resolveTenantByHost,
  });

  if (decision.hostKind !== "platform_primary" || !decision.trustedHostname) {
    return { status: 403, body: { error: "Store switcher is available only on platform /store-admin." } };
  }

  const originCheck = verifySameOriginRequest({
    method: "POST",
    trustedHostname: decision.trustedHostname,
    originHeader: deps.headers.get("origin"),
    refererHeader: deps.headers.get("referer"),
    allowedOrigins: deps.allowedMutationOrigins,
  });
  if (!originCheck.ok) {
    return { status: 403, body: { error: "Cross-origin request rejected." } };
  }

  const sessionToken = extractSessionTokenFromHeaders(deps.headers);
  if (!sessionToken) {
    return { status: 401, body: { error: "Authentication required." } };
  }

  const tokenHash = await sha256Base64Url(sessionToken);
  const validated = await validateHostScopedSession(deps.db, {
    tokenHash,
    requestHost: decision.trustedHostname,
    expectedHostKind: "platform_store_admin",
    nowIso: deps.nowMs ? new Date(deps.nowMs).toISOString() : undefined,
  });
  if (!validated) {
    return { status: 401, body: { error: "Invalid or expired session." } };
  }

  const csrfValid = await verifySessionCsrfToken({
    submittedToken: deps.headers.get(CSRF_HEADER_NAME),
    storedCsrfTokenHash: validated.session.csrfTokenHash,
  });
  if (!csrfValid) {
    return { status: 403, body: { error: "Invalid or missing CSRF token." } };
  }

  const targetTenantId =
    typeof payload.tenantId === "string" ? payload.tenantId.trim() : "";
  if (!targetTenantId) {
    return { status: 400, body: { error: "tenantId is required." } };
  }

  const membership = await resolveTenantMembership(
    deps.db,
    validated.user.id,
    targetTenantId
  );
  if (!membership) {
    await recordAuditLog(deps.db, {
      actorUserId: validated.user.id,
      tenantId: null,
      scope: "platform",
      action: "auth.store_select.denied",
      targetType: "membership",
      targetId: targetTenantId,
      host: decision.trustedHostname,
      metadata: { requestedTenantId: targetTenantId },
    });
    return { status: 403, body: { error: "Active membership required for requested store." } };
  }

  const rotated = await rotateSession(deps.db, validated.session.id, {
    userId: validated.user.id,
    host: decision.trustedHostname,
    hostKind: "platform_store_admin",
    activeTenantId: membership.tenant.id,
    mfaVerified: false,
    userAgent: deps.headers.get("user-agent"),
    nowMs: deps.nowMs,
  });

  await recordAuditLog(deps.db, {
    actorUserId: validated.user.id,
    tenantId: membership.tenant.id,
    scope: "tenant",
    action: "auth.store_select.succeeded",
    targetType: "session",
    targetId: rotated.sessionId,
    host: decision.trustedHostname,
  });

  return {
    status: 200,
    setCookie: buildHostOnlySessionSetCookie(rotated.sessionToken, rotated.ttlSeconds),
    body: {
      ok: true,
      activeTenantId: membership.tenant.id,
      csrfToken: rotated.csrfToken,
      roleId: membership.role.id,
    },
  };
}

export async function handleLogout(deps: AuthServiceDeps): Promise<ServiceJsonResult> {
  const decision = await classifyHostAndRoute({
    requestUrl: deps.requestUrl,
    hostHeader: deps.hostHeader,
    pathname: "/api/auth/logout",
    hostConfig: deps.hostConfig,
    resolveTenantByHost: deps.resolveTenantByHost,
  });

  if (!decision.trustedHostname) {
    return { status: 400, body: { error: "Invalid hostname." } };
  }

  const originCheck = verifySameOriginRequest({
    method: "POST",
    trustedHostname: decision.trustedHostname,
    originHeader: deps.headers.get("origin"),
    refererHeader: deps.headers.get("referer"),
    allowedOrigins: deps.allowedMutationOrigins,
  });
  if (!originCheck.ok) {
    return { status: 403, body: { error: "Cross-origin logout rejected." } };
  }

  const token = extractSessionTokenFromHeaders(deps.headers);
  if (!token) {
    return { status: 401, body: { error: "No active session." }, setCookie: buildClearSessionCookie() };
  }

  const tokenHash = await sha256Base64Url(token);
  const nowIso = new Date(deps.nowMs ?? Date.now()).toISOString();
  const rows = await deps.db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        eq(sessions.host, decision.trustedHostname),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, nowIso)
      )
    )
    .limit(1);

  const session = rows[0];
  if (!session) {
    return { status: 401, body: { error: "Invalid session." }, setCookie: buildClearSessionCookie() };
  }

  const csrfValid = await verifySessionCsrfToken({
    submittedToken: deps.headers.get(CSRF_HEADER_NAME),
    storedCsrfTokenHash: session.csrfTokenHash,
  });
  if (!csrfValid) {
    return { status: 403, body: { error: "Invalid or missing CSRF token." } };
  }

  await revokeSessionById(deps.db, session.id, deps.nowMs);
  await recordAuditLog(deps.db, {
    actorUserId: session.userId,
    tenantId: session.activeTenantId,
    scope: session.hostKind === "tenant_custom_domain" ? "tenant" : "platform",
    action: "auth.logout",
    targetType: "session",
    targetId: session.id,
    host: decision.trustedHostname,
  });

  return {
    status: 200,
    setCookie: buildClearSessionCookie(),
    body: { ok: true },
  };
}

export async function handleForgotPassword(
  deps: AuthServiceDeps,
  payload: { email?: unknown; turnstileToken?: unknown }
): Promise<ServiceJsonResult> {
  const decision = await classifyHostAndRoute({
    requestUrl: deps.requestUrl,
    hostHeader: deps.hostHeader,
    pathname: "/api/auth/forgot-password",
    hostConfig: deps.hostConfig,
    resolveTenantByHost: deps.resolveTenantByHost,
  });

  if (!decision.trustedHostname || decision.hostKind === "rejected_unknown") {
    return { status: 403, body: { error: "Password reset unavailable on this host." } };
  }

  const originCheck = verifySameOriginRequest({
    method: "POST",
    trustedHostname: decision.trustedHostname,
    originHeader: deps.headers.get("origin"),
    refererHeader: deps.headers.get("referer"),
    allowedOrigins: deps.allowedMutationOrigins,
  });
  if (!originCheck.ok) {
    return { status: 403, body: { error: "Cross-origin request rejected." } };
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  if (!email) {
    return { status: 400, body: { error: "Email is required." } };
  }

  const ipHash = await computeClientIpHash(deps.headers);
  const rateCheck = await consumeRateLimit({
    store: deps.rateLimitStore,
    policy: RATE_LIMIT_POLICIES.forgot_password,
    subjectKey: `${decision.trustedHostname}:${ipHash}:${email}`,
    nowMs: deps.nowMs,
  });
  if (!rateCheck.allowed) {
    return {
      status: 429,
      body: {
        error: "Too many password reset requests.",
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      },
    };
  }

  const turnstileOk = await verifyTurnstileToken({
    token: typeof payload.turnstileToken === "string" ? payload.turnstileToken : undefined,
    secretKey: deps.turnstileSecretKey,
    verifier: deps.turnstileVerifier,
  });
  if (!turnstileOk) {
    return { status: 403, body: { error: "Bot verification failed." } };
  }

  const userRows = await deps.db
    .select()
    .from(users)
    .where(and(eq(users.email, email), eq(users.status, "active")))
    .limit(1);
  const user = userRows[0];

  if (user) {
    const userStores = user.isPlatformAdmin
      ? []
      : await resolveUserMemberships(deps.db, user.id);
    const eligible = user.isPlatformAdmin || userStores.length > 0;

    if (eligible) {
      const rawToken = generateSecureToken(32);
      const tokenHash = await sha256Base64Url(rawToken);
      const nowMs = deps.nowMs ?? Date.now();
      const expiresAt = new Date(nowMs + 15 * 60 * 1000).toISOString();

      await deps.db.insert(passwordResetTokens).values({
        id: `prt_${generateSecureToken(12)}`,
        userId: user.id,
        tokenHash,
        expiresAt,
      });

      await recordAuditLog(deps.db, {
        actorUserId: user.id,
        tenantId: decision.tenantContext?.tenantId ?? null,
        scope: user.isPlatformAdmin ? "platform" : "tenant",
        action: "auth.password_reset.requested",
        targetType: "user",
        targetId: user.id,
        host: decision.trustedHostname,
        ipHash,
      });

      if (deps.onResetTokenIssued) {
        await deps.onResetTokenIssued({
          email: user.email,
          userId: user.id,
          token: rawToken,
          expiresAt,
          isPlatformAdmin: user.isPlatformAdmin,
          storeNames: userStores.map((s) => s.tenant.businessName),
        });
      }
    }
  }

  // Always generic to prevent user enumeration
  return {
    status: 200,
    body: {
      ok: true,
      message: "If an account exists for this email, password reset instructions have been sent.",
    },
  };
}

export async function handleResetPassword(
  deps: AuthServiceDeps,
  payload: { token?: unknown; newPassword?: unknown }
): Promise<ServiceJsonResult> {
  const decision = await classifyHostAndRoute({
    requestUrl: deps.requestUrl,
    hostHeader: deps.hostHeader,
    pathname: "/api/auth/reset-password",
    hostConfig: deps.hostConfig,
    resolveTenantByHost: deps.resolveTenantByHost,
  });

  if (!decision.trustedHostname || decision.hostKind === "rejected_unknown") {
    return { status: 403, body: { error: "Password reset unavailable on this host." } };
  }

  const originCheck = verifySameOriginRequest({
    method: "POST",
    trustedHostname: decision.trustedHostname,
    originHeader: deps.headers.get("origin"),
    refererHeader: deps.headers.get("referer"),
    allowedOrigins: deps.allowedMutationOrigins,
  });
  if (!originCheck.ok) {
    return { status: 403, body: { error: "Cross-origin request rejected." } };
  }

  const ipHash = await computeClientIpHash(deps.headers);
  const rateCheck = await consumeRateLimit({
    store: deps.rateLimitStore,
    policy: RATE_LIMIT_POLICIES.reset_password,
    subjectKey: `${decision.trustedHostname}:${ipHash}`,
    nowMs: deps.nowMs,
  });
  if (!rateCheck.allowed) {
    return {
      status: 429,
      body: {
        error: "Too many reset attempts.",
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      },
    };
  }

  const rawToken = typeof payload.token === "string" ? payload.token.trim() : "";
  const newPassword = typeof payload.newPassword === "string" ? payload.newPassword : "";
  if (!rawToken || newPassword.length < 8) {
    return {
      status: 400,
      body: { error: "Valid reset token and a new password (min 8 characters) are required." },
    };
  }

  const tokenHash = await sha256Base64Url(rawToken);
  const nowIso = new Date(deps.nowMs ?? Date.now()).toISOString();

  const tokenRows = await deps.db
    .select()
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, nowIso)
      )
    )
    .limit(1);

  const resetRecord = tokenRows[0];
  if (!resetRecord) {
    return { status: 400, body: { error: "Invalid or expired password reset token." } };
  }

  // Atomically consume this reset token and invalidate any other unused reset tokens for the user
  const consumedRows = await deps.db
    .update(passwordResetTokens)
    .set({ usedAt: nowIso })
    .where(and(eq(passwordResetTokens.id, resetRecord.id), isNull(passwordResetTokens.usedAt)))
    .returning({ id: passwordResetTokens.id });

  if (consumedRows.length === 0) {
    return { status: 400, body: { error: "Invalid or expired password reset token." } };
  }

  await deps.db
    .update(passwordResetTokens)
    .set({ usedAt: nowIso })
    .where(and(eq(passwordResetTokens.userId, resetRecord.userId), isNull(passwordResetTokens.usedAt)));

  const nextHash = await hashPassword(newPassword);

  const updatedUsers = await deps.db
    .update(users)
    .set({ passwordHash: nextHash, updatedAt: nowIso })
    .where(eq(users.id, resetRecord.userId))
    .returning({ isPlatformAdmin: users.isPlatformAdmin });

  // Revoke every active session across all hosts on password reset
  await revokeAllUserSessions(deps.db, resetRecord.userId, deps.nowMs);

  const isPlatformAdmin = Boolean(updatedUsers[0]?.isPlatformAdmin);
  await recordAuditLog(deps.db, {
    actorUserId: resetRecord.userId,
    scope: isPlatformAdmin ? "platform" : "tenant",
    action: "auth.password_reset.completed",
    targetType: "user",
    targetId: resetRecord.userId,
    host: decision.trustedHostname,
    ipHash,
  });

  return {
    status: 200,
    setCookie: buildClearSessionCookie(),
    body: {
      ok: true,
      accountScope: isPlatformAdmin ? "super_admin" : "store_admin",
      message: "Password updated and all active sessions revoked.",
    },
  };
}

export async function handleSuperAdminMfaEnroll(
  deps: AuthServiceDeps
): Promise<ServiceJsonResult> {
  const guard = await requirePlatformSuperAdmin({
    db: deps.db,
    requestUrl: deps.requestUrl,
    hostHeader: deps.hostHeader,
    headers: deps.headers,
    method: "POST",
    hostConfig: deps.hostConfig,
    allowedMutationOrigins: deps.allowedMutationOrigins,
    resolveTenantByHost: deps.resolveTenantByHost,
    allowPendingMfa: true,
    nowIso: deps.nowMs ? new Date(deps.nowMs).toISOString() : undefined,
  });

  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  if (guard.user.mfaEnabled && !guard.session.mfaVerified) {
    return {
      status: 403,
      body: { error: "Verify existing MFA before rotating your TOTP authenticator." },
    };
  }

  const rateCheck = await consumeRateLimit({
    store: deps.rateLimitStore,
    policy: RATE_LIMIT_POLICIES.mfa_enroll,
    subjectKey: `${guard.trustedHostname}:${guard.user.id}`,
    nowMs: deps.nowMs,
  });
  if (!rateCheck.allowed) {
    return {
      status: 429,
      body: {
        error: "Too many MFA enrollment attempts.",
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      },
    };
  }

  const mfaKey = resolveManagedSecret(
    deps.mfaEncryptionKey,
    "AUTH_MFA_ENCRYPTION_KEY",
    "dev_only_super_admin_mfa_encryption_key_32b!"
  );

  const secret = generateTotpSecret();
  const encrypted = await encryptSecret(secret, mfaKey);

  await deps.db
    .update(users)
    .set({
      mfaSecretEncrypted: encrypted,
      mfaLastVerifiedStep: null,
      updatedAt: new Date(deps.nowMs ?? Date.now()).toISOString(),
    })
    .where(eq(users.id, guard.user.id));

  await recordAuditLog(deps.db, {
    actorUserId: guard.user.id,
    scope: "platform",
    action: "auth.mfa.enroll_initiated",
    targetType: "user",
    targetId: guard.user.id,
    host: guard.trustedHostname,
  });

  return {
    status: 200,
    body: {
      ok: true,
      otpAuthUri: buildTotpOtpAuthUri({
        secret,
        accountEmail: guard.user.email,
      }),
    },
  };
}

export async function handleSuperAdminMfaVerify(
  deps: AuthServiceDeps,
  payload: { code?: unknown }
): Promise<ServiceJsonResult> {
  const guard = await requirePlatformSuperAdmin({
    db: deps.db,
    requestUrl: deps.requestUrl,
    hostHeader: deps.hostHeader,
    headers: deps.headers,
    method: "POST",
    hostConfig: deps.hostConfig,
    allowedMutationOrigins: deps.allowedMutationOrigins,
    resolveTenantByHost: deps.resolveTenantByHost,
    allowPendingMfa: true,
    nowIso: deps.nowMs ? new Date(deps.nowMs).toISOString() : undefined,
  });

  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const rateCheck = await consumeRateLimit({
    store: deps.rateLimitStore,
    policy: RATE_LIMIT_POLICIES.mfa_verify,
    subjectKey: `${guard.trustedHostname}:${guard.user.id}`,
    nowMs: deps.nowMs,
  });
  if (!rateCheck.allowed) {
    return {
      status: 429,
      body: {
        error: "Too many MFA attempts.",
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      },
    };
  }

  const code = typeof payload.code === "string" ? payload.code.trim() : "";
  if (!guard.user.mfaSecretEncrypted) {
    return { status: 400, body: { error: "MFA enrollment not initiated." } };
  }

  const mfaKey = resolveManagedSecret(
    deps.mfaEncryptionKey,
    "AUTH_MFA_ENCRYPTION_KEY",
    "dev_only_super_admin_mfa_encryption_key_32b!"
  );

  const decryptedSecret = await decryptSecret(guard.user.mfaSecretEncrypted, mfaKey);
  const nowMs = deps.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const totpCheck = await verifyTotpCodeAndGetStep(decryptedSecret, code, nowMs);
  if (!totpCheck.valid || totpCheck.step === null) {
    await recordAuditLog(deps.db, {
      actorUserId: guard.user.id,
      scope: "platform",
      action: "auth.mfa.failed",
      targetType: "user",
      targetId: guard.user.id,
      host: guard.trustedHostname,
    });
    return { status: 401, body: { error: "Invalid verification code." } };
  }

  // Atomic conditional D1 update prevents TOTP replay across sessions and concurrent requests
  const claimed = await deps.db
    .update(users)
    .set({
      mfaEnabled: true,
      mfaLastVerifiedStep: totpCheck.step,
      updatedAt: nowIso,
    })
    .where(
      and(
        eq(users.id, guard.user.id),
        eq(users.status, "active"),
        eq(users.mfaSecretEncrypted, guard.user.mfaSecretEncrypted),
        or(
          isNull(users.mfaLastVerifiedStep),
          lt(users.mfaLastVerifiedStep, totpCheck.step)
        )
      )
    )
    .returning({ id: users.id });

  if (claimed.length === 0) {
    await recordAuditLog(deps.db, {
      actorUserId: guard.user.id,
      scope: "platform",
      action: "auth.mfa.replay_rejected",
      targetType: "user",
      targetId: guard.user.id,
      host: guard.trustedHostname,
    });
    return {
      status: 401,
      body: { error: "Verification code already used or expired. Please wait for the next code." },
    };
  }

  // Rotate session on privilege upgrade (MFA verification)
  const rotated = await rotateSession(deps.db, guard.session.id, {
    userId: guard.user.id,
    host: guard.trustedHostname,
    hostKind: "platform_admin",
    activeTenantId: null,
    mfaVerified: true,
    userAgent: deps.headers.get("user-agent"),
    nowMs: deps.nowMs,
  });

  await recordAuditLog(deps.db, {
    actorUserId: guard.user.id,
    scope: "platform",
    action: "auth.mfa.verified",
    targetType: "session",
    targetId: rotated.sessionId,
    host: guard.trustedHostname,
  });

  return {
    status: 200,
    setCookie: buildHostOnlySessionSetCookie(rotated.sessionToken, rotated.ttlSeconds),
    body: {
      ok: true,
      mfaVerified: true,
      csrfToken: rotated.csrfToken,
      expiresAt: rotated.expiresAt,
    },
  };
}

export { requirePlatformSuperAdmin, requireTenantMembership };
