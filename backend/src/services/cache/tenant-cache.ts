/**
 * Tenant-aware two-tier read-through cache (Worker isolate L1 + optional Cloudflare KV L2).
 * Keys are strictly namespaced by scope and tenant/hostname to prevent cross-tenant leakage.
 * Only non-sensitive routing, entitlement, and public storefront metadata are cached.
 */

export interface TenantCacheBackend {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

interface L1Entry {
  json: string;
  expiresAtMs: number;
}

const MAX_L1_ENTRIES = 500;
const l1Cache = new Map<string, L1Entry>();
const inflightLoads = new Map<string, Promise<unknown>>();

let cacheHits = 0;
let cacheMisses = 0;
let cacheInvalidations = 0;

function setL1(key: string, json: string, ttlSeconds: number): void {
  if (l1Cache.size >= MAX_L1_ENTRIES) {
    const oldestKey = l1Cache.keys().next().value;
    if (oldestKey) {
      l1Cache.delete(oldestKey);
    }
  }
  l1Cache.set(key, {
    json,
    expiresAtMs: Date.now() + ttlSeconds * 1000,
  });
}

function getL1<T>(key: string): T | null {
  const entry = l1Cache.get(key);
  if (!entry) return null;
  if (entry.expiresAtMs <= Date.now()) {
    l1Cache.delete(key);
    return null;
  }
  return JSON.parse(entry.json) as T;
}

export const TENANT_CACHE_KEYS = {
  domainOutcome: (hostname: string) => `v1:domain:${hostname.trim().toLowerCase()}`,
  packageEntitlements: (packageId: string) => `v1:pkg-entitlements:${packageId.trim().toLowerCase()}`,
  storefrontPayload: (tenantId: string, hostname: string | null) =>
    `v1:storefront:${tenantId}:${(hostname ?? "internal").trim().toLowerCase()}`,
} as const;

export async function getOrSetCached<T>(params: {
  key: string;
  ttlSeconds: number;
  kv?: TenantCacheBackend;
  loader: () => Promise<T>;
  shouldCache?: (value: T) => boolean;
}): Promise<T> {
  const l1 = getL1<T>(params.key);
  if (l1 !== null) {
    cacheHits += 1;
    return l1;
  }

  if (params.kv) {
    try {
      const raw = await params.kv.get(params.key);
      if (raw) {
        cacheHits += 1;
        setL1(params.key, raw, Math.min(params.ttlSeconds, 60));
        return JSON.parse(raw) as T;
      }
    } catch {
      // Fall through cleanly to source loader on KV read failure
    }
  }

  // Coalesce concurrent cold-cache requests for the same tenant key to prevent D1 stampedes
  const inflight = inflightLoads.get(params.key) as Promise<T> | undefined;
  if (inflight) {
    cacheHits += 1;
    return inflight;
  }

  cacheMisses += 1;
  const loadPromise = (async () => {
    try {
      const fresh = await params.loader();
      const allowCache = params.shouldCache
        ? params.shouldCache(fresh)
        : fresh !== null && fresh !== undefined;
      if (!allowCache) {
        return fresh;
      }

      const serialized = JSON.stringify(fresh);
      setL1(params.key, serialized, Math.min(params.ttlSeconds, 60));

      if (params.kv) {
        try {
          await params.kv.put(params.key, serialized, {
            expirationTtl: Math.max(60, params.ttlSeconds),
          });
        } catch {
          // Non-fatal: L1 + D1 continue operating normally
        }
      }

      return fresh;
    } finally {
      inflightLoads.delete(params.key);
    }
  })();

  inflightLoads.set(params.key, loadPromise);
  return loadPromise;
}

export async function invalidateCacheKey(key: string, kv?: TenantCacheBackend): Promise<void> {
  cacheInvalidations += 1;
  l1Cache.delete(key);
  if (kv) {
    try {
      await kv.delete(key);
    } catch {
      // Ignore transient KV delete failure
    }
  }
}

export async function invalidateTenantPrefix(tenantId: string, kv?: TenantCacheBackend): Promise<void> {
  const prefix = `v1:storefront:${tenantId}:`;
  const matchingKeys = Array.from(l1Cache.keys()).filter((k) => k.startsWith(prefix));
  for (const k of matchingKeys) {
    cacheInvalidations += 1;
    l1Cache.delete(k);
    if (kv) {
      try {
        await kv.delete(k);
      } catch {
        // Ignore
      }
    }
  }
}

export function getTenantCacheStats() {
  const totalLookups = cacheHits + cacheMisses;
  return {
    hits: cacheHits,
    misses: cacheMisses,
    invalidations: cacheInvalidations,
    hitRatePct: totalLookups > 0 ? Math.round((cacheHits / totalLookups) * 100) : 0,
    l1Entries: l1Cache.size,
    l1MaxEntries: MAX_L1_ENTRIES,
  };
}

export function resetTenantCacheForTests(): void {
  l1Cache.clear();
  cacheHits = 0;
  cacheMisses = 0;
  cacheInvalidations = 0;
}
