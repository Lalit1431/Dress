import { and, eq, isNull } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { auditLogs, sessions } from "@/db/schema";
import { normalizeHostname, type SessionHostKind } from "@/db/tenant";
import { generateSecureToken, sha256Base64Url } from "./crypto";

export const PLATFORM_ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours
export const STORE_ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface CreatedSessionResult {
  sessionId: string;
  sessionToken: string;
  tokenHash: string;
  csrfToken: string;
  csrfTokenHash: string;
  expiresAt: string;
  ttlSeconds: number;
}

export async function createHostBoundSession(
  db: AppDatabase,
  params: {
    userId: string;
    host: string;
    hostKind: SessionHostKind;
    activeTenantId?: string | null;
    mfaVerified?: boolean;
    ipHash?: string | null;
    userAgent?: string | null;
    ttlSeconds?: number;
    nowMs?: number;
  }
): Promise<CreatedSessionResult> {
  const host = normalizeHostname(params.host);
  if (!host) {
    throw new Error("Session creation requires a valid normalized host.");
  }

  const nowMs = params.nowMs ?? Date.now();
  const ttlSeconds =
    params.ttlSeconds ??
    (params.hostKind === "platform_admin"
      ? PLATFORM_ADMIN_SESSION_TTL_SECONDS
      : STORE_ADMIN_SESSION_TTL_SECONDS);

  const sessionId = `sess_${generateSecureToken(16)}`;
  const sessionToken = generateSecureToken(32);
  const tokenHash = await sha256Base64Url(sessionToken);
  const csrfToken = generateSecureToken(24);
  const csrfTokenHash = await sha256Base64Url(csrfToken);
  const expiresAt = new Date(nowMs + ttlSeconds * 1000).toISOString();

  await db.insert(sessions).values({
    id: sessionId,
    userId: params.userId,
    tokenHash,
    host,
    hostKind: params.hostKind,
    activeTenantId: params.activeTenantId ?? null,
    csrfTokenHash,
    ipHash: params.ipHash ?? null,
    userAgent: params.userAgent ? params.userAgent.slice(0, 255) : null,
    mfaVerified: params.mfaVerified ?? false,
    expiresAt,
  });

  return {
    sessionId,
    sessionToken,
    tokenHash,
    csrfToken,
    csrfTokenHash,
    expiresAt,
    ttlSeconds,
  };
}

export async function rotateSession(
  db: AppDatabase,
  oldSessionId: string,
  newParams: Parameters<typeof createHostBoundSession>[1]
): Promise<CreatedSessionResult> {
  await revokeSessionById(db, oldSessionId, newParams.nowMs);
  return createHostBoundSession(db, newParams);
}

export async function revokeSessionById(
  db: AppDatabase,
  sessionId: string,
  nowMs = Date.now()
) {
  await db
    .update(sessions)
    .set({ revokedAt: new Date(nowMs).toISOString() })
    .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
}

export async function revokeAllUserSessions(
  db: AppDatabase,
  userId: string,
  nowMs = Date.now()
) {
  await db
    .update(sessions)
    .set({ revokedAt: new Date(nowMs).toISOString() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}

export async function recordAuditLog(
  db: AppDatabase,
  params: {
    actorUserId?: string | null;
    tenantId?: string | null;
    scope: "platform" | "tenant";
    action: string;
    targetType: string;
    targetId?: string | null;
    host?: string;
    ipHash?: string | null;
    metadata?: Record<string, unknown>;
  }
) {
  await db.insert(auditLogs).values({
    id: `aud_${generateSecureToken(12)}`,
    actorUserId: params.actorUserId ?? null,
    tenantId: params.tenantId ?? null,
    scope: params.scope,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId ?? null,
    host: params.host ?? "",
    ipHash: params.ipHash ?? null,
    metadataJson: JSON.stringify(params.metadata ?? {}),
  });
}
