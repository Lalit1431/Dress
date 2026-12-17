import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import { lookupTenantDomainOutcome } from "@/db/tenant";
import { requirePlatformSuperAdmin, requireTenantMembership } from "@/lib/auth/guards";
import { createKvRateLimitStore, type RateLimitStore } from "@/lib/auth/rate-limit";
import type { AuthServiceDeps, ServiceJsonResult } from "@/lib/auth/service";
import { getRuntimeHostConfig, getServerRoutingContext } from "@/lib/routing/server-context";

export interface WorkerRuntimeBindings {
  rateLimitStore?: RateLimitStore;
  turnstileSecretKey?: string;
  mfaEncryptionKey?: string;
  mediaSigningKey?: string;
  mediaBucket?: R2Bucket;
}

export async function getWorkerRuntimeBindings(): Promise<WorkerRuntimeBindings> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = await getCloudflareContext({ async: true });
    const typed = env as unknown as {
      TENANT_CACHE?: KVNamespace;
      MEDIA_BUCKET?: R2Bucket;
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
    };
  } catch {
    return {};
  }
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
      resolveTenantByHost: (hostname) => lookupTenantDomainOutcome(db, hostname),
      rateLimitStore: bindings.rateLimitStore,
      turnstileSecretKey: bindings.turnstileSecretKey,
      mfaEncryptionKey: bindings.mfaEncryptionKey,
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
