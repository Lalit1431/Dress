import type { AppDatabase } from "./index";

export type DatabaseEngine = "sqlite_d1" | "postgres";

export interface DatabaseCapabilities {
  engine: DatabaseEngine;
  supportsBatchTransactions: boolean;
  supportsConcurrentWriters: boolean;
  maxRecommendedDbSizeMb: number;
  maxBindParamsPerQuery: number;
  shardKeyColumn: "tenant_id";
}

export const CURRENT_DB_CAPABILITIES: DatabaseCapabilities = {
  engine: "sqlite_d1",
  supportsBatchTransactions: true,
  supportsConcurrentWriters: false, // Single-writer queue per D1 database instance
  maxRecommendedDbSizeMb: 10_240, // 10 GB Cloudflare D1 soft/plan boundary before sharding
  maxBindParamsPerQuery: 100,
  shardKeyColumn: "tenant_id",
};

export interface MigrationThresholdMetric {
  id: string;
  label: string;
  currentValue: number;
  unit: string;
  warningThreshold: number;
  migrateThreshold: number;
  status: "healthy" | "watch" | "action_required";
}

/**
 * Deterministic 32-bit FNV-1a hash used to route `tenantId` consistently across
 * logical or physical shards without changing repository callers.
 */
export function resolveTenantShardBucket(tenantId: string, shardCount = 16): number {
  const clean = tenantId.trim();
  let hash = 0x811c9dc5;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % Math.max(1, shardCount);
}

/**
 * Executes multiple Drizzle write operations atomically via D1 `batch()` when supported
 * by the active driver, gracefully falling back to ordered execution when running against
 * a minimal unit-test SQLite shim.
 */
export async function runAtomicBatch(
  db: AppDatabase,
  operations: ReadonlyArray<() => Promise<unknown>>,
  batchableQueries?: ReadonlyArray<Parameters<AppDatabase["batch"]>[0][number]>
): Promise<void> {
  const rawClient = (db as unknown as { $client?: { batch?: unknown } }).$client;
  const maybeBatch = (db as unknown as { batch?: AppDatabase["batch"] }).batch;
  if (
    typeof rawClient?.batch === "function" &&
    typeof maybeBatch === "function" &&
    batchableQueries &&
    batchableQueries.length > 1
  ) {
    await maybeBatch.call(db, batchableQueries as [
      Parameters<AppDatabase["batch"]>[0][number],
      ...Parameters<AppDatabase["batch"]>[0][number][],
    ]);
    return;
  }

  for (const op of operations) {
    await op();
  }
}

export function evaluateMigrationThresholds(metrics: {
  totalTenants: number;
  totalRowsEstimate: number;
  p95QueryMs: number;
  slowQueryCount: number;
}): MigrationThresholdMetric[] {
  const assess = (
    val: number,
    warn: number,
    crit: number
  ): "healthy" | "watch" | "action_required" => {
    if (val >= crit) return "action_required";
    if (val >= warn) return "watch";
    return "healthy";
  };

  return [
    {
      id: "tenant_count",
      label: "Active Tenants on Primary D1",
      currentValue: metrics.totalTenants,
      unit: "tenants",
      warningThreshold: 500,
      migrateThreshold: 1500,
      status: assess(metrics.totalTenants, 500, 1500),
    },
    {
      id: "estimated_rows",
      label: "Total Indexed Rows (Primary D1)",
      currentValue: metrics.totalRowsEstimate,
      unit: "rows",
      warningThreshold: 1_000_000,
      migrateThreshold: 5_000_000,
      status: assess(metrics.totalRowsEstimate, 1_000_000, 5_000_000),
    },
    {
      id: "p95_latency",
      label: "Measured P95 Query Latency",
      currentValue: Math.round(metrics.p95QueryMs * 100) / 100,
      unit: "ms",
      warningThreshold: 50,
      migrateThreshold: 150,
      status: assess(metrics.p95QueryMs, 50, 150),
    },
    {
      id: "slow_queries",
      label: "Slow Queries (>= 50ms in Isolate)",
      currentValue: metrics.slowQueryCount,
      unit: "queries",
      warningThreshold: 10,
      migrateThreshold: 50,
      status: assess(metrics.slowQueryCount, 10, 50),
    },
  ];
}
