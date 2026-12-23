import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import { lookupTenantDomainOutcome } from "@/db/tenant";
import { requirePlatformSuperAdmin, requireTenantMembership } from "@/lib/auth/guards";
import { createKvRateLimitStore, type RateLimitStore } from "@/lib/auth/rate-limit";
import type { AuthServiceDeps, ServiceJsonResult } from "@/lib/auth/service";
import { type TrustedHostConfig } from "@/lib/routing/host-classifier";
import { getRuntimeHostConfig, getServerRoutingContext } from "@/lib/routing/server-context";
import { getWorkerContext } from "@/utils/worker-context";
import {
  sendAdminResetNotificationEmail,
  sendPasswordResetEmail,
} from "@/services/email/gmail";
import { recordAuditLog } from "./session";

export interface WorkerRuntimeBindings {
  rateLimitStore?: RateLimitStore;
  turnstileSecretKey?: string;
  mfaEncryptionKey?: string;
  mediaSigningKey?: string;
  mediaBucket?: R2Bucket;
  privateDocsBucket?: R2Bucket;
}

export async function getWorkerRuntimeBindings(): Promise<WorkerRuntimeBindings> {
  const env = getWorkerContext()?.env;
  if (!env) return {};
  const typed = env as {
    TENANT_CACHE?: KVNamespace;
    MEDIA_BUCKET?: R2Bucket;
    PRIVATE_DOCS_BUCKET?: R2Bucket;
    TURNSTILE_SECRET_KEY?: string;
    AUTH_MFA_ENCRYPTION_KEY?: string;
    AUTH_MEDIA_SIGNING_KEY?: string;
  };
  return {
    rateLimitStore: typed.TENANT_CACHE ? createKvRateLimitStore(typed.TENANT_CACHE) : undefined,
    turnstileSecretKey: typed.TURNSTILE_SECRET_KEY,
    mfaEncryptionKey: typed.AUTH_MFA_ENCRYPTION_KEY,
    mediaSigningKey: typed.AUTH_MEDIA_SIGNING_KEY,
    mediaBucket: typed.MEDIA_BUCKET,
    privateDocsBucket: typed.PRIVATE_DOCS_BUCKET,
  };
}

function resolveAllowedMutationOrigins(hostConfig: TrustedHostConfig): string[] {
  const env = (getWorkerContext()?.env ?? {}) as Record<string, unknown>;
  const origins = new Set<string>([
    ...hostConfig.platformPrimaryHosts,
    "localhost",
    "127.0.0.1",
    "*.localhost",
    "webbharari.in",
    "*.webbharari.in",
  ]);
  for (const key of ["SUPER_ADMIN_ORIGIN", "STORE_ADMIN_ORIGIN", "ALLOWED_ORIGINS"]) {
    const raw = typeof env[key] === "string" ? String(env[key]) : process.env[key] ?? "";
    for (const part of raw.split(",")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      try {
        origins.add(new URL(trimmed).hostname.toLowerCase());
      } catch {
        origins.add(trimmed.toLowerCase());
      }
    }
  }
  return Array.from(origins);
}

function resolveConfiguredPortalOrigin(isPlatformAdmin: boolean, requestUrl: string): string {
  const env = (getWorkerContext()?.env ?? {}) as Record<string, unknown>;
  const envKey = isPlatformAdmin ? "SUPER_ADMIN_ORIGIN" : "STORE_ADMIN_ORIGIN";
  const configured =
    typeof env[envKey] === "string" && String(env[envKey]).trim()
      ? String(env[envKey]).trim().replace(/\/+$/, "")
      : (process.env[envKey] ?? "").trim().replace(/\/+$/, "");
  if (configured) {
    return configured;
  }
  const parsedHost = (() => {
    try {
      return new URL(requestUrl).hostname.toLowerCase();
    } catch {
      return "localhost";
    }
  })();
  const isLocal =
    parsedHost === "localhost" || parsedHost === "127.0.0.1" || parsedHost.endsWith(".localhost");
  if (isLocal) {
    return isPlatformAdmin ? "http://localhost:3001" : "http://localhost:3002";
  }
  return isPlatformAdmin ? "https://admin.webbharari.in" : "https://store-admin.webbharari.in";
}

export async function buildAuthDepsFromRequest(request: NextRequest): Promise<{
  deps: AuthServiceDeps;
  bindings: WorkerRuntimeBindings;
}> {
  const [db, hostConfig, bindings] = await Promise.all([
    getCloudflareDb(),
    getRuntimeHostConfig(),
    getWorkerRuntimeBindings(),
  ]);

  return {
    bindings,
    deps: {
      db,
      requestUrl: request.url,
      hostHeader: request.headers.get("host"),
      headers: request.headers,
      hostConfig,
      allowedMutationOrigins: resolveAllowedMutationOrigins(hostConfig),
      resolveTenantByHost: (hostname) => lookupTenantDomainOutcome(db, hostname),
      rateLimitStore: bindings.rateLimitStore,
      turnstileSecretKey: bindings.turnstileSecretKey,
      mfaEncryptionKey: bindings.mfaEncryptionKey,
      onResetTokenIssued: async ({
        email,
        userId,
        token,
        expiresAt,
        isPlatformAdmin,
        storeNames,
      }) => {
        const portalOrigin = resolveConfiguredPortalOrigin(isPlatformAdmin, request.url);
        const resetUrl = `${portalOrigin}/?mode=reset&token=${encodeURIComponent(token)}`;
        const emailResult = await sendPasswordResetEmail({
          toEmail: email,
          resetUrl,
          accountLabel: isPlatformAdmin ? "Super Admin" : "Store Admin",
          expiresMinutes: 15,
        });
        if (!emailResult.ok) {
          await recordAuditLog(db, {
            actorUserId: userId,
            scope: isPlatformAdmin ? "platform" : "tenant",
            action:
              emailResult.status === "pending_configuration"
                ? "auth.password_reset.email_pending_config"
                : "auth.password_reset.email_failed",
            targetType: "user",
            targetId: userId,
            metadata: { status: emailResult.status },
          });
        }
        if (!isPlatformAdmin) {
          await sendAdminResetNotificationEmail({
            storeOwnerEmail: email,
            storeNames,
            requestedAtIso: new Date().toISOString(),
          });
        }
      },
    },
  };
}

import {
  buildClearCsrfCookie,
  buildHostOnlyCsrfCookie,
} from "@/lib/auth/cookies";

export async function buildGuardInputFromRequest(request: NextRequest) {
  const [db, hostConfig, bindings] = await Promise.all([
    getCloudflareDb(),
    getRuntimeHostConfig(),
    getWorkerRuntimeBindings(),
  ]);

  return {
    bindings,
    guardInput: {
      db,
      requestUrl: request.url,
      hostHeader: request.headers.get("host"),
      headers: request.headers,
      method: request.method,
      hostConfig,
      allowedMutationOrigins: resolveAllowedMutationOrigins(hostConfig),
      resolveTenantByHost: (hostname: string) => lookupTenantDomainOutcome(db, hostname),
    },
  };
}

export function toServiceNextResponse(result: ServiceJsonResult): NextResponse {
  const res = NextResponse.json(result.body, {
    status: result.status,
    headers: { "cache-control": "no-store" },
  });
  if (result.setCookie) {
    res.headers.append("set-cookie", result.setCookie);
    if (result.setCookie.includes("Max-Age=0")) {
      res.headers.append("set-cookie", buildClearCsrfCookie());
    } else if (typeof result.body.csrfToken === "string" && result.body.csrfToken) {
      res.headers.append(
        "set-cookie",
        buildHostOnlyCsrfCookie(result.body.csrfToken, 60 * 60 * 24 * 7)
      );
    }
  }
  return res;
}

export async function evaluatePlatformAdminPageAccess() {
  const ctx = await getServerRoutingContext();
  if (ctx.routeNamespace !== "platform_admin" || !ctx.trustedHostname) {
    return { allowedNamespace: false as const, guard: null };
  }

  try {
    const { headers } = await import("next/headers");
    const h = await headers();
    const [db, hostConfig] = await Promise.all([getCloudflareDb(), getRuntimeHostConfig()]);
    const guard = await requirePlatformSuperAdmin({
      db,
      requestUrl: `https://${ctx.trustedHostname}/admin`,
      hostHeader: ctx.trustedHostname,
      headers: new Headers(h),
      method: "GET",
      hostConfig,
      resolveTenantByHost: (hostname) => lookupTenantDomainOutcome(db, hostname),
    });
    return { allowedNamespace: true as const, guard };
  } catch {
    return {
      allowedNamespace: true as const,
      guard: {
        ok: false as const,
        status: 401 as const,
        code: "UNAUTHENTICATED",
        message: "Platform administrator authentication service unavailable or sign-in required.",
      },
    };
  }
}

export async function evaluateStoreAdminPageAccess() {
  const ctx = await getServerRoutingContext();
  if (
    (ctx.routeNamespace !== "platform_store_admin" &&
      ctx.routeNamespace !== "tenant_store_admin") ||
    !ctx.trustedHostname
  ) {
    return { allowedNamespace: false as const, ctx, guard: null };
  }

  const pathname = ctx.routeNamespace === "tenant_store_admin" ? "/admin" : "/store-admin";

  try {
    const { headers } = await import("next/headers");
    const h = await headers();
    const [db, hostConfig] = await Promise.all([getCloudflareDb(), getRuntimeHostConfig()]);
    const guard = await requireTenantMembership({
      db,
      requestUrl: `https://${ctx.trustedHostname}${pathname}`,
      hostHeader: ctx.trustedHostname,
      headers: new Headers(h),
      method: "GET",
      hostConfig,
      resolveTenantByHost: (hostname) => lookupTenantDomainOutcome(db, hostname),
    });
    return { allowedNamespace: true as const, ctx, guard };
  } catch {
    return {
      allowedNamespace: true as const,
      ctx,
      guard: {
        ok: false as const,
        status: 401 as const,
        code: "UNAUTHENTICATED",
        message: "Store administrator authentication service unavailable or sign-in required.",
      },
    };
  }
}
