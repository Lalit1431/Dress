import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import test from "node:test";
import { eq } from "drizzle-orm";
import { getTableName, is } from "drizzle-orm";
import { SQLiteTable } from "drizzle-orm/sqlite-core";
import * as schema from "../backend/src/database/schema.ts";
import { createDb } from "../backend/src/database/index.ts";
import { domains, memberships, sessions, tenants, users } from "../backend/src/database/schema.ts";
import { seedPackagesAndRoles } from "../backend/src/database/seed.ts";
import {
  createTenantDb,
  getPackageEntitlements,
  resolveTenantByHostname,
  resolveTenantMembership,
  resolveUserMemberships,
  validateHostScopedSession,
} from "../backend/src/database/tenant.ts";

/**
 * Lightweight Cloudflare D1Database shim backed by Node 24 built-in node:sqlite (:memory:)
 * so Drizzle D1 queries, SQL migrations, constraints, and tenant isolation execute locally in tests.
 */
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

function createInMemoryD1(): { d1: D1Database; rawDb: DatabaseSync } {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");

  const makePrepared = (query: string, boundParams: unknown[] = []) => {
    const stmt = sqlite.prepare(query);
    const params = boundParams.map(normalizeBindValue);

    const buildMeta = (changes = 0, lastRowId = 0) => ({
      duration: 0,
      size_after: 0,
      rows_read: 0,
      rows_written: changes,
      last_row_id: lastRowId,
      changed_db: changes > 0,
      changes,
    });

    const api = {
      bind(...values: unknown[]) {
        return makePrepared(query, values);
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
          return {
            success: true,
            results: rows,
            meta: buildMeta(rows.length, 0),
          };
        }
        const info = stmt.run(...params);
        return {
          success: true,
          results: [] as T[],
          meta: buildMeta(Number(info.changes ?? 0), Number(info.lastInsertRowid ?? 0)),
        };
      },
      async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const rows = stmt.all(...params) as T[];
        return {
          success: true,
          results: rows,
          meta: buildMeta(0, 0),
        };
      },
      async raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[]> {
        const columns = stmt
          .columns()
          .map((c: { column: string | null; name: string }) => c.column ?? c.name);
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
    };

    return api;
  };

  const d1 = {
    prepare(query: string) {
      return makePrepared(query);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const results: D1Result<T>[] = [];
      for (const s of statements) {
        results.push(await s.all<T>());
      }
      return results;
    },
    async exec(query: string): Promise<D1ExecResult> {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    async dump(): Promise<ArrayBuffer> {
      return new ArrayBuffer(0);
    },
    withSession() {
      return d1;
    },
  } as unknown as D1Database;

  return { d1, rawDb: sqlite };
}

function applyAllMigrations(sqlite: DatabaseSync) {
  const migrationsDir = path.join(process.cwd(), "backend", "migrations");
  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  assert.ok(sqlFiles.length >= 2, "Expected initial schema and seed SQL migrations in backend/migrations/");

  for (const file of sqlFiles) {
    const content = fs
      .readFileSync(path.join(migrationsDir, file), "utf8")
      .replace(/--> statement-breakpoint/g, "");
    sqlite.exec(content);
  }
}

test("All D1 migrations create all schema-defined application tables and normalized package/role/permission seeds", async () => {
  const { d1, rawDb } = createInMemoryD1();
  applyAllMigrations(rawDb);
  const db = createDb(d1);

  const tableRows = rawDb
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
    )
    .all() as Array<{ name: string }>;

  const expectedTables = Object.values(schema)
    .filter((entry): entry is SQLiteTable => is(entry, SQLiteTable))
    .map((table) => getTableName(table))
    .sort();

  assert.ok(expectedTables.includes("customer_sessions"));
  assert.ok(expectedTables.includes("customer_password_reset_tokens"));
  assert.ok(expectedTables.includes("tenant_payment_configs"));
  assert.ok(expectedTables.includes("payment_webhook_events"));
  assert.ok(expectedTables.includes("tenant_media_objects"));

  assert.deepEqual(
    tableRows.map((r) => r.name),
    expectedTables
  );

  // Verify idempotent seed helper over normalized package_features, roles & permissions
  await seedPackagesAndRoles(db);

  const basicEntitlements = await getPackageEntitlements(db, "starter");
  const premiumEntitlements = await getPackageEntitlements(db, "business");
  const advancedEntitlements = await getPackageEntitlements(db, "premium");

  assert.equal(basicEntitlements.has("whatsappEnquiry"), true);
  assert.equal(basicEntitlements.has("adminDashboard"), true);
  assert.equal(basicEntitlements.has("productManagement"), true);
  assert.equal(basicEntitlements.has("websiteManagement"), true);
  assert.equal(basicEntitlements.has("wishlist"), false);
  assert.equal(basicEntitlements.has("paymentGateway"), false);

  assert.equal(premiumEntitlements.has("wishlist"), true);
  assert.equal(premiumEntitlements.has("gsapAnimations"), true);
  assert.equal(premiumEntitlements.has("adminDashboard"), true);
  assert.equal(premiumEntitlements.has("paymentGateway"), false);

  assert.equal(advancedEntitlements.has("adminDashboard"), true);
  assert.equal(advancedEntitlements.has("paymentGateway"), true);
  assert.equal(advancedEntitlements.has("customerAuth"), true);
});

test("Domain verification security, multi-store memberships, host-only sessions, and Super Admin separation", async () => {
  const { d1, rawDb } = createInMemoryD1();
  applyAllMigrations(rawDb);
  const db = createDb(d1);

  await db.insert(tenants).values([
    {
      id: "tenant_a",
      slug: "shop-a",
      businessName: "Aanya Silk Couture",
      industryType: "clothing",
      packageId: "starter",
      status: "active",
    },
    {
      id: "tenant_b",
      slug: "shop-b",
      businessName: "Zaveri Royal Jewels",
      industryType: "jewellery",
      packageId: "business",
      status: "active",
    },
    {
      id: "tenant_c_suspended",
      slug: "shop-c",
      businessName: "Suspended Boutique",
      industryType: "clothing",
      packageId: "premium",
      status: "suspended",
    },
  ]);

  await db.insert(domains).values([
    {
      id: "dom_a",
      tenantId: "tenant_a",
      hostname: "shop-a.com",
      domainType: "custom_domain",
      isPrimary: true,
      verificationStatus: "verified",
      sslStatus: "active",
    },
    {
      id: "dom_b",
      tenantId: "tenant_b",
      hostname: "shop-b.com",
      domainType: "custom_domain",
      isPrimary: true,
      verificationStatus: "pending", // Unverified domain must NOT resolve
      sslStatus: "pending",
    },
    {
      id: "dom_c",
      tenantId: "tenant_c_suspended",
      hostname: "shop-c.com",
      domainType: "custom_domain",
      isPrimary: true,
      verificationStatus: "verified", // Suspended tenant must NOT resolve
      sslStatus: "active",
    },
  ]);

  // Only verified domain + active tenant resolves
  const resolvedA = await resolveTenantByHostname(db, "SHOP-A.COM:8787");
  assert.equal(resolvedA?.tenant.id, "tenant_a");
  assert.equal(resolvedA?.pkg.id, "starter");

  // Unverified domain & suspended tenant & unknown domain are strictly rejected
  assert.equal(await resolveTenantByHostname(db, "shop-b.com"), null);
  assert.equal(await resolveTenantByHostname(db, "shop-c.com"), null);
  assert.equal(await resolveTenantByHostname(db, "evil-spoof.example"), null);

  // Shared user belonging to multiple stores (tenant_a as store_owner, tenant_b as configurable store_manager)
  await db.insert(users).values([
    {
      id: "usr_merchant",
      email: "merchant@example.com",
      passwordHash: "pbkdf2$placeholder",
      fullName: "Kavya Shah",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_superadmin",
      email: "founder@platform.example",
      passwordHash: "pbkdf2$placeholder",
      fullName: "Platform Founder",
      isPlatformAdmin: true,
      mfaEnabled: true,
      status: "active",
    },
  ]);

  await db.insert(memberships).values([
    {
      id: "mem_a",
      userId: "usr_merchant",
      tenantId: "tenant_a",
      roleId: "store_owner",
      status: "active",
    },
    {
      id: "mem_b",
      userId: "usr_merchant",
      tenantId: "tenant_b",
      roleId: "store_manager",
      customPermissionsJson: JSON.stringify(["store:orders:read", "store:orders:write"]),
      status: "active",
    },
    {
      id: "mem_c_suspended",
      userId: "usr_merchant",
      tenantId: "tenant_c_suspended",
      roleId: "store_owner",
      status: "active",
    },
  ]);

  // Platform /store-admin returns ONLY active memberships in active tenants
  const merchantStores = await resolveUserMemberships(db, "usr_merchant");
  assert.deepEqual(
    merchantStores.map((m) => m.tenant.id),
    ["tenant_a", "tenant_b"]
  );

  // Store Manager configurable permissions override defaults cleanly
  const memA = await resolveTenantMembership(db, "usr_merchant", "tenant_a");
  const memB = await resolveTenantMembership(db, "usr_merchant", "tenant_b");
  assert.equal(memA?.permissions.has("store:memberships:manage"), true);
  assert.equal(memB?.permissions.has("store:orders:write"), true);
  assert.equal(memB?.permissions.has("store:products:write"), false);

  // Super Admin does NOT gain implicit access to Tenant A without an explicit membership
  assert.equal(await resolveTenantMembership(db, "usr_superadmin", "tenant_a"), null);

  // Host-only session validation across Platform /admin, Platform /store-admin, and Custom Domain /admin
  const futureExpiry = "2099-01-01T00:00:00.000Z";
  await db.insert(sessions).values([
    {
      id: "sess_custom_a",
      userId: "usr_merchant",
      tokenHash: "hash_custom_a",
      host: "shop-a.com",
      hostKind: "tenant_custom_domain",
      activeTenantId: "tenant_a",
      csrfTokenHash: "csrf_a",
      mfaVerified: false,
      expiresAt: futureExpiry,
    },
    {
      id: "sess_plat_store",
      userId: "usr_merchant",
      tokenHash: "hash_plat_store",
      host: "platform.localhost",
      hostKind: "platform_store_admin",
      activeTenantId: "tenant_b",
      csrfTokenHash: "csrf_b",
      mfaVerified: false,
      expiresAt: futureExpiry,
    },
    {
      id: "sess_super_spoof_attempt",
      userId: "usr_merchant", // NOT a platform admin!
      tokenHash: "hash_spoof_admin",
      host: "platform.localhost",
      hostKind: "platform_admin",
      csrfTokenHash: "csrf_s",
      mfaVerified: false,
      expiresAt: futureExpiry,
    },
  ]);

  // Custom-domain cookie works ONLY on shop-a.com for tenant_a
  const validCustom = await validateHostScopedSession(db, {
    tokenHash: "hash_custom_a",
    requestHost: "shop-a.com",
    expectedHostKind: "tenant_custom_domain",
    resolvedTenantId: "tenant_a",
  });
  assert.equal(validCustom?.membership?.role.id, "store_owner");

  // Cannot reuse shop-a.com session on platform.localhost or shop-b.com
  assert.equal(
    await validateHostScopedSession(db, {
      tokenHash: "hash_custom_a",
      requestHost: "platform.localhost",
      expectedHostKind: "platform_store_admin",
    }),
    null
  );
  assert.equal(
    await validateHostScopedSession(db, {
      tokenHash: "hash_custom_a",
      requestHost: "shop-a.com",
      expectedHostKind: "tenant_custom_domain",
      resolvedTenantId: "tenant_b",
    }),
    null
  );

  // Store Owner cannot use platform_admin (/admin on platform domain)
  assert.equal(
    await validateHostScopedSession(db, {
      tokenHash: "hash_spoof_admin",
      requestHost: "platform.localhost",
      expectedHostKind: "platform_admin",
    }),
    null
  );

  // Session revocation immediately invalidates access
  await db
    .update(sessions)
    .set({ revokedAt: "2026-12-17T00:00:00.000Z" })
    .where(eq(sessions.id, "sess_custom_a"));

  assert.equal(
    await validateHostScopedSession(db, {
      tokenHash: "hash_custom_a",
      requestHost: "shop-a.com",
      expectedHostKind: "tenant_custom_domain",
      resolvedTenantId: "tenant_a",
    }),
    null
  );
});

test("Strict tenant-scoped repository prevents cross-tenant reads and mutations", async () => {
  const { d1, rawDb } = createInMemoryD1();
  applyAllMigrations(rawDb);
  const db = createDb(d1);

  await db.insert(tenants).values([
    {
      id: "tenant_a",
      slug: "shop-a",
      businessName: "Aanya Silk Couture",
      industryType: "clothing",
      packageId: "starter",
      status: "active",
    },
    {
      id: "tenant_b",
      slug: "shop-b",
      businessName: "Zaveri Royal Jewels",
      industryType: "jewellery",
      packageId: "business",
      status: "active",
    },
  ]);

  const repoA = createTenantDb(db, "tenant_a");
  const repoB = createTenantDb(db, "tenant_b");

  await repoA.createCategory({
    id: "cat_a_1",
    slug: "bridal",
    title: "Bridal Lehengas",
    subtitle: "Handcrafted silk",
    imageUrl: "/images/cat-a.webp",
    gridSpan: "featured",
    sortOrder: 1,
    isActive: true,
  });

  await repoB.createCategory({
    id: "cat_b_1",
    slug: "bridal",
    title: "Bridal Kundan Sets",
    subtitle: "22k gold finish",
    imageUrl: "/images/cat-b.webp",
    gridSpan: "featured",
    sortOrder: 1,
    isActive: true,
  });

  await repoA.createProduct({
    id: "prod_a_1",
    categoryId: "cat_a_1",
    slug: "royal-bridal-set",
    code: "SKU-001",
    name: "Aanya Bridal Lehenga",
    priceInr: 42500,
    shortDescription: "Silk zardozi lehenga",
  });

  await repoB.createProduct({
    id: "prod_b_1",
    categoryId: "cat_b_1",
    slug: "royal-bridal-set",
    code: "SKU-001",
    name: "Zaveri Polki Necklace",
    priceInr: 68000,
    shortDescription: "Heritage bridal jewellery",
  });

  // Duplicate product code within the same tenant fails unique constraint
  await assert.rejects(
    repoA.createProduct({
      id: "prod_a_2",
      categoryId: "cat_a_1",
      slug: "second-lehenga",
      code: "SKU-001",
      name: "Duplicate SKU Lehenga",
      priceInr: 15000,
    })
  );

  // Scoped reads and writes remain strictly isolated
  assert.equal((await repoA.listProducts()).length, 1);
  assert.equal((await repoB.listProducts()).length, 1);
  assert.equal(await repoA.getProductById("prod_b_1"), null);

  await repoA.updateProduct("prod_b_1", { name: "Tampered", priceInr: 1 });
  await repoA.deleteProduct("prod_b_1");

  const bProduct = await repoB.getProductById("prod_b_1");
  assert.equal(bProduct?.name, "Zaveri Polki Necklace");
  assert.equal(bProduct?.priceInr, 68000);

  await repoA.upsertSettings({
    id: "set_a",
    brandJson: JSON.stringify({ businessName: "Aanya Silk Couture" }),
    contactJson: "{}",
    homepageJson: "{}",
    seoJson: "{}",
    policiesJson: "{}",
  });
  assert.equal(await repoB.getSettings(), null);
  assert.ok(await repoA.getSettings());
});
