import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import { lookupTenantDomainOutcome } from "@/db/tenant";
import { createKvRateLimitStore } from "@/lib/auth/rate-limit";
import { getRuntimeHostConfig } from "@/lib/routing/server-context";
import { getWorkerContext } from "@/utils/worker-context";
import type {
  CustomerAuthDeps,
  CustomerServiceResult,
} from "@/services/storefront/customer-auth";
import type {
  PublicServiceResult,
  PublicStorefrontDeps,
} from "@/lib/storefront/public";

export async function buildPublicStorefrontDeps(
  request: NextRequest
): Promise<PublicStorefrontDeps> {
  const [db, hostConfig] = await Promise.all([
    getCloudflareDb(),
    getRuntimeHostConfig(),
  ]);

  return {
    db,
    requestUrl: request.url,
    hostHeader: request.headers.get("host"),
    hostConfig,
    resolveTenantByHost: (hostname: string) => lookupTenantDomainOutcome(db, hostname),
  };
}

export function toPublicJsonResponse(result: PublicServiceResult): NextResponse {
  return NextResponse.json(result.body, {
    status: result.status,
    headers: {
      "cache-control": "no-store",
    },
  });
}

function resolveBaseAllowedOrigins(): string[] {
  const env = (getWorkerContext()?.env ?? {}) as Record<string, unknown>;
  const origins = new Set<string>([
    "localhost",
    "127.0.0.1",
    "*.localhost",
    "webbharari.in",
    "*.webbharari.in",
  ]);
  for (const key of ["ALLOWED_ORIGINS", "SUPER_ADMIN_ORIGIN", "STORE_ADMIN_ORIGIN"]) {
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

export async function buildCustomerAuthDeps(
  request: NextRequest
): Promise<CustomerAuthDeps> {
  const db = await getCloudflareDb();
  const env = (getWorkerContext()?.env ?? {}) as {
    TENANT_CACHE?: KVNamespace;
    ENFORCE_CUSTOMER_AUTH_ENTITLEMENT?: string;
  };
  const enforceRaw =
    env.ENFORCE_CUSTOMER_AUTH_ENTITLEMENT ?? process.env.ENFORCE_CUSTOMER_AUTH_ENTITLEMENT ?? "";

  return {
    db,
    requestUrl: request.url,
    hostHeader: request.headers.get("host"),
    headers: request.headers,
    allowedOrigins: resolveBaseAllowedOrigins(),
    rateLimitStore: env.TENANT_CACHE ? createKvRateLimitStore(env.TENANT_CACHE) : undefined,
    enforceEntitlement: enforceRaw.trim().toLowerCase() === "true",
  };
}

export function toCustomerJsonResponse(result: CustomerServiceResult): NextResponse {
  const res = NextResponse.json(result.body, {
    status: result.status,
    headers: {
      "cache-control": "no-store",
    },
  });
  if (result.setCookies) {
    for (const cookie of result.setCookies) {
      res.headers.append("set-cookie", cookie);
    }
  }
  return res;
}
