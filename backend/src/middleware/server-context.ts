import { getCloudflareDb } from "@/db";
import { lookupTenantDomainOutcome } from "@/db/tenant";
import { getOrSetCached, TENANT_CACHE_KEYS, type TenantCacheBackend } from "@/lib/cache/tenant-cache";
import type { PackageType } from "@/types/platform";
import { getWorkerContext } from "@/utils/worker-context";
import {
  getHostConfigFromEnv,
  type HostClassificationKind,
  type RouteNamespace,
  type TenantLookupOutcome,
} from "./host-classifier";

export interface ServerRoutingContext {
  hostKind: HostClassificationKind;
  routeNamespace: RouteNamespace;
  trustedHostname: string | null;
  tenantId: string | null;
  tenantSlug: string | null;
  packageId: PackageType | null;
}

const DEFAULT_FALLBACK_CONTEXT: ServerRoutingContext = {
  hostKind: "platform_demo",
  routeNamespace: "demo",
  trustedHostname: null,
  tenantId: null,
  tenantSlug: null,
  packageId: null,
};

/**
 * Resolves verified tenant domain status from Cloudflare D1 when bound.
 * Fails closed (`unknown`) whenever D1 is absent so arbitrary hosts never fall back.
 */
async function getRuntimeTenantCacheKv(): Promise<TenantCacheBackend | undefined> {
  const typed = getWorkerContext()?.env as { TENANT_CACHE?: KVNamespace } | undefined;
  if (!typed?.TENANT_CACHE) return undefined;
  const kv = typed.TENANT_CACHE;
  return {
    get: (k) => kv.get(k),
    put: (k, v, opts) => kv.put(k, v, opts),
    delete: (k) => kv.delete(k),
  };
}

export async function resolveTenantHostFromRuntime(
  hostname: string
): Promise<TenantLookupOutcome> {
  if (process.env.STATIC_EXPORT === "true") {
    return { status: "unknown" };
  }

  try {
    const [db, kv] = await Promise.all([getCloudflareDb(), getRuntimeTenantCacheKv()]);
    if (!kv || (process.env.NODE_ENV === "development" && hostname.endsWith(".localhost"))) {
      return await lookupTenantDomainOutcome(db, hostname);
    }
    return await getOrSetCached({
      key: TENANT_CACHE_KEYS.domainOutcome(hostname),
      ttlSeconds: 60,
      kv,
      loader: () => lookupTenantDomainOutcome(db, hostname),
      shouldCache: (res) => res.status !== "unknown",
    });
  } catch {
    // No Cloudflare D1 context bound in plain `next dev` / static environments: fail closed.
    return { status: "unknown" };
  }
}

/**
 * Reads runtime host config dynamically from Cloudflare Worker env vars when available,
 * falling back to `process.env` cleanly in Node/dev environments.
 */
export async function getRuntimeHostConfig() {
  const vars = (getWorkerContext()?.env ?? {}) as Record<string, string | undefined>;
  return getHostConfigFromEnv({
    PLATFORM_PRIMARY_HOSTS: vars.PLATFORM_PRIMARY_HOSTS ?? process.env.PLATFORM_PRIMARY_HOSTS,
    PLATFORM_DEMO_HOSTS: vars.PLATFORM_DEMO_HOSTS ?? process.env.PLATFORM_DEMO_HOSTS,
    PLATFORM_ROOT_DOMAIN: vars.PLATFORM_ROOT_DOMAIN ?? process.env.PLATFORM_ROOT_DOMAIN,
    NEXT_PUBLIC_APP_MODE: process.env.NEXT_PUBLIC_APP_MODE,
  });
}

/**
 * Reads server-validated routing headers from the Worker request context.
 */
export async function getServerRoutingContext(): Promise<ServerRoutingContext> {
  const req = getWorkerContext()?.request;
  if (!req) return DEFAULT_FALLBACK_CONTEXT;
  const h = req.headers;
  const hostKind = h.get("x-resolved-host-kind") as HostClassificationKind | null;
  const routeNamespace = h.get("x-resolved-route-namespace") as RouteNamespace | null;
  if (!hostKind || !routeNamespace) {
    return DEFAULT_FALLBACK_CONTEXT;
  }

  const pkg = h.get("x-resolved-tenant-package");
  return {
    hostKind,
    routeNamespace,
    trustedHostname: h.get("x-resolved-trusted-host"),
    tenantId: h.get("x-resolved-tenant-id"),
    tenantSlug: h.get("x-resolved-tenant-slug"),
    packageId:
      pkg === "starter" || pkg === "business" || pkg === "premium" ? pkg : null,
  };
}
