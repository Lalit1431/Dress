import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import test from "node:test";
import { createDb } from "../backend/src/database/index.ts";
import { evaluateMigrationThresholds, resolveTenantShardBucket } from "../backend/src/database/adapter.ts";
import {
  auditLogs,
  categories,
  customers,
  domains,
  orderItems,
  orders,
  products,
  tenants,
  users,
} from "../backend/src/database/schema.ts";
import { seedPackagesAndRoles } from "../backend/src/database/seed.ts";
import { createTenantDb, lookupTenantDomainOutcome } from "../backend/src/database/tenant.ts";
import { hashPassword } from "../backend/src/auth/crypto.ts";
import { consumeRateLimit, createInMemoryRateLimitStore, RATE_LIMIT_POLICIES } from "../backend/src/auth/rate-limit.ts";
import {
  getOrSetCached,
  getTenantCacheStats,
  invalidateTenantPrefix,
  resetTenantCacheForTests,
  TENANT_CACHE_KEYS,
} from "../backend/src/services/cache/tenant-cache.ts";
import {
  getDbTelemetrySummary,
  recordDbQueryMetric,
  resetDbTelemetryForTests,
} from "../backend/src/database/telemetry.ts";
import { getHostConfigFromEnv } from "../backend/src/middleware/host-classifier.ts";
import { listSuperAdminAuditLogs } from "../backend/src/services/super-admin/service.ts";
import { eq } from "drizzle-orm";

function normalizeBindValue(val: unknown): SQLInputValue {
  if (val === undefined || val === null) return null;
  if (typeof val === "boolean") return val ? 1 : 0;
  if (
    typeof val === "string" ||
    typeof val === "number" ||
    typeof val === "bigint" ||
    val instanceof Uint8Array
  ) {
    return val;
  }
  return String(val);
}

function setupScalabilityDb() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");
  sqlite.exec("PRAGMA journal_mode = WAL;");

  const migrationsDir = path.join(process.cwd(), "backend", "migrations");
  for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    const sqlText = fs
      .readFileSync(path.join(migrationsDir, file), "utf8")
      .replace(/--> statement-breakpoint/g, "");
    sqlite.exec(sqlText);
  }

  const d1 = {
    prepare(query: string) {
      const stmt = sqlite.prepare(query);
      const make = (params: SQLInputValue[] = []) => ({
        bind(...values: unknown[]) {
          return make(values.map(normalizeBindValue));
        },
        _execSync<T = Record<string, unknown>>(): D1Result<T> {
          if (stmt.columns().length > 0) {
            const rows = stmt.all(...params) as T[];
            return { success: true, results: rows, meta: { duration: 0, size_after: 0, rows_read: 0, rows_written: rows.length, last_row_id: 0, changed_db: false, changes: rows.length } };
          }
          const info = stmt.run(...params);
          return {
            success: true,
            results: [] as T[],
            meta: {
              duration: 0,
              size_after: 0,
              rows_read: 0,
              rows_written: Number(info.changes ?? 0),
              last_row_id: Number(info.lastInsertRowid ?? 0),
              changed_db: Number(info.changes ?? 0) > 0,
              changes: Number(info.changes ?? 0),
            },
          };
        },
        async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
          const row = stmt.get(...params) as Record<string, unknown> | undefined;
          if (!row) return null;
          if (colName) return (row[colName] as T) ?? null;
          return row as T;
        },
        async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
          if (stmt.columns().length > 0) {
            const rows = stmt.all(...params) as T[];
            return { success: true, results: rows, meta: { duration: 0, size_after: 0, rows_read: 0, rows_written: rows.length, last_row_id: 0, changed_db: false, changes: rows.length } };
          }
          const info = stmt.run(...params);
          return {
            success: true,
            results: [] as T[],
            meta: {
              duration: 0,
              size_after: 0,
              rows_read: 0,
              rows_written: Number(info.changes ?? 0),
              last_row_id: Number(info.lastInsertRowid ?? 0),
              changed_db: Number(info.changes ?? 0) > 0,
              changes: Number(info.changes ?? 0),
            },
          };
        },
        async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
          const rows = stmt.all(...params) as T[];
          return { success: true, results: rows, meta: { duration: 0, size_after: 0, rows_read: 0, rows_written: 0, last_row_id: 0, changed_db: false, changes: 0 } };
        },
        async raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[]> {
          const columns = stmt.columns().map((c: { column: string | null; name: string }) => c.column ?? c.name);
          stmt.setReturnArrays(true);
          try {
            const arrays = stmt.all(...params) as T[];
            if (options?.columnNames && arrays.length > 0) {
              return [columns as unknown as T, ...arrays];
            }
            return arrays;
          } finally {
            stmt.setReturnArrays(false);
          }
        },
      });
      return make();
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      sqlite.exec("BEGIN IMMEDIATE;");
      try {
        const results: D1Result<T>[] = [];
        for (const s of statements) {
          const syncFn = (s as unknown as { _execSync?: <R>() => D1Result<R> })._execSync;
          results.push(syncFn ? syncFn<T>() : await s.all<T>());
        }
        sqlite.exec("COMMIT;");
        return results;
      } catch (err) {
        sqlite.exec("ROLLBACK;");
        throw err;
      }
    },
    async exec(query: string): Promise<D1ExecResult> {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    async dump(): Promise<ArrayBuffer> {
      return new ArrayBuffer(0);
    },
  } as unknown as D1Database;

  return { sqlite, db: createDb(d1) };
}

test("Multi-tenant D1 scalability, indexes, cursor pagination, caching, and concurrent load", async () => {
  resetDbTelemetryForTests();
  resetTenantCacheForTests();

  const { sqlite, db } = setupScalabilityDb();
  await seedPackagesAndRoles(db);

  // 1. Seed 50 tenants + verified custom domains + 1,000 products (20 per tenant, with 150 on tenant 0)
  const tenantCount = 50;
  for (let t = 0; t < tenantCount; t += 1) {
    const tid = `ten_scale_${String(t).padStart(3, "0")}`;
    const pkgId = t % 3 === 0 ? "premium" : t % 2 === 0 ? "business" : "starter";
    await db.insert(tenants).values({
      id: tid,
      slug: `store-${t}`,
      businessName: `Scale Store ${t}`,
      industryType: t % 3 === 0 ? "jewellery" : t % 2 === 0 ? "saree" : "clothing",
      packageId: pkgId,
      status: "active",
    });
    await db.insert(domains).values({
      id: `dom_scale_${t}`,
      tenantId: tid,
      hostname: `store-${t}.example.com`,
      verificationStatus: "verified",
      sslStatus: "active",
    });
    await db.insert(categories).values({
      id: `cat_${t}_1`,
      tenantId: tid,
      slug: "featured",
      title: "Featured",
      imageUrl: "/images/cat.jpg",
    });
    await db.insert(customers).values({
      id: `cust_${t}_1`,
      tenantId: tid,
      fullName: `Buyer ${t}`,
      email: `buyer${t}@example.com`,
    });

    const prodPerTenant = t === 0 ? 150 : 18;
    const batchRows = [];
    for (let p = 0; p < prodPerTenant; p += 1) {
      // Deliberately reuse identical timestamp on some consecutive items to validate tie-breaker cursor `(createdAt, id)`
      const createdAt = `2026-12-${String(1 + (p % 17)).padStart(2, "0")}T10:00:${String(Math.floor(p / 3)).padStart(2, "0")}.000Z`;
      batchRows.push({
        id: `prod_${t}_${String(p).padStart(4, "0")}`,
        tenantId: tid,
        categoryId: `cat_${t}_1`,
        slug: `item-${p}`,
        code: `SKU-${t}-${p}`,
        name: `Product ${t}-${p}`,
        priceInr: 1500 + p * 50,
        isActive: true,
        createdAt,
      });
    }
    await db.insert(products).values(batchRows);
  }

  // Seed 250 audit logs for cursor traversal test
  const auditBatch = [];
  for (let i = 0; i < 250; i += 1) {
    auditBatch.push({
      id: `aud_${String(i).padStart(4, "0")}`,
      scope: i % 2 === 0 ? "platform" : "tenant",
      tenantId: i % 2 === 0 ? null : "ten_scale_000",
      action: `scale.event.${i % 5}`,
      targetType: "product",
      targetId: `p_${i}`,
      createdAt: `2026-12-17T12:${String(Math.floor(i / 6)).padStart(2, "0")}:00.000Z`,
    });
  }
  await db.insert(auditLogs).values(auditBatch);

  // 2. Verify SQLite EXPLAIN QUERY PLAN uses composite indexes (no table scan!)
  const productPlan = sqlite
    .prepare(
      "EXPLAIN QUERY PLAN SELECT id, created_at FROM products WHERE tenant_id = ? AND is_active = 1 ORDER BY created_at DESC, id DESC LIMIT 21"
    )
    .all("ten_scale_000") as Array<{ detail: string }>;
  assert.ok(
    productPlan.some((r) => r.detail.includes("idx_products_tenant_active")),
    `Expected product query plan to use composite tenant index, got: ${JSON.stringify(productPlan)}`
  );

  const auditPlan = sqlite
    .prepare("EXPLAIN QUERY PLAN SELECT id FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT 21")
    .all() as Array<{ detail: string }>;
  assert.ok(
    auditPlan.some((r) => r.detail.includes("idx_audit_logs")),
    `Expected audit query plan to use index, got: ${JSON.stringify(auditPlan)}`
  );

  // 3. Verify keyset cursor pagination on Tenant 0 (150 products, page size 35) has 0 duplicates & 0 gaps
  const t0Db = createTenantDb(db, "ten_scale_000");
  const seenIds = new Set<string>();
  let cursor: string | null = null;
  let pagesWalked = 0;
  do {
    const page = await t0Db.listProductsPage({ activeOnly: true, limit: 35, cursor });
    for (const item of page.items) {
      assert.equal(item.tenantId, "ten_scale_000");
      assert.equal(seenIds.has(item.id), false, `Duplicate cursor item ${item.id}`);
      seenIds.add(item.id);
    }
    cursor = page.pageInfo.nextCursor;
    pagesWalked += 1;
  } while (cursor);

  assert.equal(seenIds.size, 150);
  assert.equal(pagesWalked, 5); // 35 + 35 + 35 + 35 + 10

  // Verify audit_logs keyset cursor traversal for Super Admin API
  const superHash = await hashPassword("SuperSecret#2026!");
  await db.insert(users).values({
    id: "usr_super_scale",
    email: "super@scale.test",
    passwordHash: superHash,
    fullName: "Scale Admin",
    isPlatformAdmin: true,
    mfaEnabled: false,
    status: "active",
  });
  const { platformSettings } = await import("../backend/src/database/schema.ts");
  await db.update(platformSettings).set({ mfaRequiredForSuperAdmin: false });
  const hostCfg = getHostConfigFromEnv({
    PLATFORM_PRIMARY_HOSTS: "platform.scale.test",
    PLATFORM_DEMO_HOSTS: "demo.scale.test",
    PLATFORM_ROOT_DOMAIN: "platform.scale.test",
  });
  const { handleLogin } = await import("../backend/src/auth/service.ts");
  const loginRes = await handleLogin(
    {
      db,
      requestUrl: "https://platform.scale.test/api/auth/login",
      hostHeader: "platform.scale.test",
      headers: new Headers({ origin: "https://platform.scale.test" }),
      hostConfig: hostCfg,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    { email: "super@scale.test", password: "SuperSecret#2026!", portal: "platform_admin" }
  );
  assert.equal(loginRes.status, 200);
  const superCookie = loginRes.setCookie!.split(";")[0];

  const auditSeen = new Set<string>();
  let auditCursor: string | null = null;
  do {
    const res = await listSuperAdminAuditLogs(
      {
        db,
        requestUrl: "https://platform.scale.test/api/super-admin/audit-logs",
        headers: new Headers({ cookie: superCookie }),
        method: "GET",
        hostConfig: hostCfg,
        resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      },
      { cursor: auditCursor ?? undefined, pageSize: 80 }
    );
    assert.equal(res.status, 200);
    const rows = res.body.items as Array<{ id: string }>;
    for (const r of rows) {
      assert.equal(auditSeen.has(r.id), false);
      auditSeen.add(r.id);
    }
    auditCursor = (res.body.nextCursor as string | null) ?? null;
  } while (auditCursor);
  assert.ok(auditSeen.size >= 250);

  // 4. Concurrent Read Load Burst (250 parallel cached + uncached lookups across 50 tenants)
  const readStart = performance.now();
  await Promise.all(
    Array.from({ length: 250 }, (_, i) => {
      const idx = i % tenantCount;
      const tid = `ten_scale_${String(idx).padStart(3, "0")}`;
      const hostname = `store-${idx}.example.com`;
      return getOrSetCached({
        key: TENANT_CACHE_KEYS.domainOutcome(hostname),
        ttlSeconds: 60,
        loader: async () => {
          const outcome = await lookupTenantDomainOutcome(db, hostname);
          if (outcome.status === "verified_active") {
            assert.equal(outcome.tenant.tenantId, tid);
          }
          return outcome;
        },
      });
    })
  );
  const readElapsedMs = Math.round((performance.now() - readStart) * 100) / 100;
  const cacheStats = getTenantCacheStats();
  assert.equal(cacheStats.hits, 200); // First 50 miss -> warm L1 -> next 200 hit!
  assert.equal(cacheStats.misses, 50);
  assert.equal(cacheStats.hitRatePct, 80);

  await invalidateTenantPrefix("ten_scale_000");

  // 5. Concurrent Write Contention (40 concurrent atomic order + order_items batches across 20 tenants)
  const writeStart = performance.now();
  await Promise.all(
    Array.from({ length: 40 }, async (_, i) => {
      const t = i % 20;
      const tid = `ten_scale_${String(t).padStart(3, "0")}`;
      const tenantDb = createTenantDb(db, tid);
      const oid = `ord_conc_${i}`;
      await tenantDb.createOrder(
        {
          id: oid,
          customerId: `cust_${t}_1`,
          orderNumber: `ORD-${t}-${i}`,
          status: "confirmed",
          channel: "online_checkout",
          subtotalInr: 4000,
          discountInr: 0,
          totalInr: 4000,
        },
        [
          {
            id: `oi_${i}_a`,
            orderId: oid,
            productId: `prod_${t}_0000`,
            productNameSnapshot: "Product A",
            size: "M",
            colorName: "Gold",
            quantity: 1,
            unitPriceInr: 2500,
          },
          {
            id: `oi_${i}_b`,
            orderId: oid,
            productId: `prod_${t}_0001`,
            productNameSnapshot: "Product B",
            size: "L",
            colorName: "Rose",
            quantity: 1,
            unitPriceInr: 1500,
          },
        ]
      );
    })
  );
  const writeElapsedMs = Math.round((performance.now() - writeStart) * 100) / 100;

  const createdOrders = await db.select().from(orders);
  const createdItems = await db.select().from(orderItems);
  assert.equal(createdOrders.length, 40);
  assert.equal(createdItems.length, 80);

  // Ensure zero cross-tenant order access: ten_scale_000 sees only even orders assigned to it (indices 0 and 20)
  const t0Orders = await createTenantDb(db, "ten_scale_000").listOrders();
  assert.equal(t0Orders.length, 2);
  const foreignOrderFetch = await createTenantDb(db, "ten_scale_001").getOrderById("ord_conc_0");
  assert.equal(foreignOrderFetch, null);

  // 6. Rate limiting burst check + Sharding determinism + Telemetry + Migration thresholds
  const rlStore = createInMemoryRateLimitStore();
  for (let i = 0; i < RATE_LIMIT_POLICIES.public_enquiry.limit; i += 1) {
    const r = await consumeRateLimit({
      store: rlStore,
      policy: RATE_LIMIT_POLICIES.public_enquiry,
      subjectKey: "203.0.113.10",
      nowMs: 1_700_000_000_000,
    });
    assert.equal(r.allowed, true);
  }
  const blocked = await consumeRateLimit({
    store: rlStore,
    policy: RATE_LIMIT_POLICIES.public_enquiry,
    subjectKey: "203.0.113.10",
    nowMs: 1_700_000_000_000,
  });
  assert.equal(blocked.allowed, false);

  const shardA1 = resolveTenantShardBucket("ten_scale_000", 16);
  const shardA2 = resolveTenantShardBucket("ten_scale_000", 16);
  assert.equal(shardA1, shardA2);
  assert.ok(shardA1 >= 0 && shardA1 < 16);

  recordDbQueryMetric({
    operation: "synthetic.slowReport",
    scope: "platform",
    tenantId: null,
    durationMs: 74,
    rows: 100,
    ok: true,
    recordedAt: new Date().toISOString(),
  });
  const telemetry = getDbTelemetrySummary();
  assert.ok(telemetry.totalQueries >= 50);
  assert.ok(telemetry.slowQueryCount >= 1);

  const thresholds = evaluateMigrationThresholds({
    totalTenants: 50,
    totalRowsEstimate: 1290,
    p95QueryMs: telemetry.p95DurationMs,
    slowQueryCount: telemetry.slowQueryCount,
  });
  assert.equal(thresholds.length, 4);
  assert.equal(thresholds[0].status, "healthy");

  // Record load metrics cleanly for verification output
  const totalProdRow = await db.select().from(products).where(eq(products.tenantId, "ten_scale_000"));
  assert.equal(totalProdRow.length, 150);
  console.info(
    JSON.stringify({
      scalabilityBenchmark: {
        seededTenants: tenantCount,
        concurrentReads: 250,
        readBurstMs: readElapsedMs,
        cacheHitRatePct: cacheStats.hitRatePct,
        concurrentAtomicWrites: 40,
        writeBurstMs: writeElapsedMs,
        dbQueriesObserved: telemetry.totalQueries,
        dbAvgMs: telemetry.avgDurationMs,
        dbP95Ms: telemetry.p95DurationMs,
      },
    })
  );
});
