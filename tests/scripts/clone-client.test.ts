import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import { verifyPassword } from "../../backend/src/auth/crypto";
import {
  assertLocalOnlyWranglerArgs,
  assertReadOnlySelectSql,
  assertRemoteReadOnlyWranglerArgs,
  buildLocalOnlyEnv,
  buildRemoteReadOnlyEnv,
  extractWranglerJsonArray,
  parseCliArgs,
  requireProdReadOnlyToken,
  runClientClone,
  validateLocalDatabasePath,
  type CloneDependencies,
  type WranglerExecutor,
} from "../../scripts/lib/clone-client-core";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "backend", "migrations");
const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

function applyAllMigrations(sqlite: DatabaseSync): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS d1_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
  `);
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    const sqlText = fs
      .readFileSync(path.join(MIGRATIONS_DIR, file), "utf8")
      .replace(/--> statement-breakpoint/g, "");
    sqlite.exec(sqlText);
    sqlite.prepare("INSERT OR IGNORE INTO d1_migrations (name) VALUES (?)").run(file);
  }
}

interface SyntheticHarness {
  rootDir: string;
  persistDir: string;
  backupDir: string;
  localSqlitePath: string;
  localDb: DatabaseSync;
  prodDb: DatabaseSync;
  prodR2: Map<string, Buffer>;
  localR2: Map<string, Buffer>;
  remoteQueries: string[];
  localWrites: number;
  deps: CloneDependencies;
  logs: string[];
  warnings: string[];
  cleanup: () => void;
}

function createSyntheticHarness(options: {
  failSqlExec?: boolean;
  failLocalR2PutAtKey?: string;
  injectCrossTenantRow?: boolean;
  backendRunning?: boolean;
} = {}): SyntheticHarness {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "wb-clone-test-"));
  const persistDir = path.join(rootDir, ".wrangler", "state");
  const d1Dir = path.join(persistDir, "v3", "d1", "miniflare-D1DatabaseObject");
  const backupDir = path.join(rootDir, ".wrangler", "backups");
  fs.mkdirSync(d1Dir, { recursive: true });
  fs.mkdirSync(backupDir, { recursive: true });

  const localSqlitePath = path.join(d1Dir, "synthetic-local.sqlite");
  const localDb = new DatabaseSync(localSqlitePath);
  localDb.exec("PRAGMA foreign_keys = ON;");
  applyAllMigrations(localDb);

  const prodDb = new DatabaseSync(":memory:");
  prodDb.exec("PRAGMA foreign_keys = ON;");
  applyAllMigrations(prodDb);

  // Seed realistic production tenant (`sai-collection`) + another tenant (`other-store`) + sensitive prod PII
  const prodTenantId = "ten_saiProd001";
  const otherTenantId = "ten_other002";

  prodDb
    .prepare(
      `INSERT INTO tenants (id, slug, business_name, industry_type, package_id, status, business_mode, default_locale, supported_locales_json, dev_status)
       VALUES (?, ?, ?, 'clothing', 'business', 'active', 'ecommerce', 'en', '["en","mr"]', 'live')`
    )
    .run(prodTenantId, "sai-collection", "Sai Collection");

  prodDb
    .prepare(
      `INSERT INTO tenants (id, slug, business_name, industry_type, package_id, status)
       VALUES (?, ?, ?, 'jewellery', 'starter', 'active')`
    )
    .run(otherTenantId, "other-store", "Other Store");

  prodDb
    .prepare(
      `INSERT INTO tenant_settings (id, tenant_id, brand_json, contact_json, homepage_json, seo_json, policies_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      "tset_sai01",
      prodTenantId,
      JSON.stringify({
        businessName: "Sai Collection",
        tagline: "Festive Boutique",
        logoR2Key: `tenants/${prodTenantId}/branding/logo.png`,
        logoUrl: `/api/public/media?key=${encodeURIComponent(`tenants/${prodTenantId}/branding/logo.png`)}`,
        faviconR2Key: `tenants/${prodTenantId}/branding/favicon.png`,
        faviconUrl: `/api/public/media?key=${encodeURIComponent(`tenants/${prodTenantId}/branding/favicon.png`)}`,
        colors: { primary: "#541522", accent: "#C5A059", background: "#FAF7F0" },
      }),
      JSON.stringify({
        email: "care@saicollection.in",
        phoneNumber: "+919876543210",
        whatsappNumber: "+919876543210",
        address: "MG Road, Pune",
        apiKey: "secret_live_api_key_do_not_clone",
        webhookSecret: "whsec_secret_do_not_clone",
        privateNotes: "VIP internal notes",
      }),
      JSON.stringify({
        websiteConfig: {
          prodWebsiteUrl: "https://saicollection.webbharari.in",
          devWebsiteUrl: "http://localhost:4010",
        },
        basicHero: { headline: "Royal Heritage Edit" },
      }),
      JSON.stringify({
        title: "Sai Collection",
        description: "Festive ethnic boutique",
        ogImageUrl: `/api/public/media?key=${encodeURIComponent(`tenants/${otherTenantId}/branding/cross.png`)}`,
      }),
      JSON.stringify({ shippingNote: "Dispatched within 48h" })
    );

  // Production verified domain (MUST NOT be cloned)
  prodDb
    .prepare(
      `INSERT INTO domains (id, tenant_id, hostname, domain_type, is_primary, verification_status, verification_token, ssl_status, cloudflare_hostname_id)
       VALUES (?, ?, ?, 'custom_domain', 1, 'verified', 'tok_secret', 'active', 'cf_host_123')`
    )
    .run("dom_sai01", prodTenantId, "saicollection.in");

  // Production subscription
  prodDb
    .prepare(
      `INSERT INTO subscriptions (id, tenant_id, package_id, status, setup_fee_paid_inr, monthly_fee_inr)
       VALUES (?, ?, 'business', 'active', 22000, 1000)`
    )
    .run("sub_sai01", prodTenantId);

  // Production sensitive PII that MUST NEVER be cloned
  prodDb
    .prepare(
      `INSERT INTO users (id, email, password_hash, full_name, is_platform_admin, mfa_enabled, mfa_secret_encrypted, status)
       VALUES ('usr_prod_owner', 'prod-owner@saicollection.in', 'pbkdf2_sha256_v1$100000$salt$prodsecrethash', 'Prod Owner', 0, 1, 'ENCRYPTED_MFA_SECRET', 'active')`
    )
    .run();
  prodDb
    .prepare(
      `INSERT INTO memberships (id, user_id, tenant_id, role_id, status)
       VALUES ('mem_prod_01', 'usr_prod_owner', ?, 'store_owner', 'active')`
    )
    .run(prodTenantId);
  prodDb
    .prepare(
      `INSERT INTO customers (id, tenant_id, full_name, email, phone)
       VALUES ('cust_prod01', ?, 'Customer One', 'cust1@example.com', '9999999999')`
    )
    .run(prodTenantId);
  prodDb
    .prepare(
      `INSERT INTO orders (id, tenant_id, customer_id, order_number, status, channel, subtotal_inr, total_inr, shipping_address_json)
       VALUES ('ord_prod01', ?, 'cust_prod01', 'ORD-001', 'confirmed', 'online_checkout', 5000, 5000, '{"name":"Cust","phone":"9999","city":"Pune"}')`
    )
    .run(prodTenantId);
  prodDb
    .prepare(
      `INSERT INTO payments (id, tenant_id, order_id, payment_type, provider, amount_inr, status)
       VALUES ('pay_prod01', ?, 'ord_prod01', 'order_checkout', 'razorpay', 5000, 'captured')`
    )
    .run(prodTenantId);

  // Production catalogue for sai-collection
  prodDb
    .prepare(
      `INSERT INTO categories (id, tenant_id, slug, title, subtitle, image_url, sort_order, is_active)
       VALUES (?, ?, 'paithani', 'Paithani Sarees', 'Handloom Silk', ?, 1, 1)`
    )
    .run(
      "cat_sai_01",
      prodTenantId,
      `/api/public/media?key=${encodeURIComponent(`tenants/${prodTenantId}/categories/paithani.png`)}`
    );

  prodDb
    .prepare(
      `INSERT INTO products (id, tenant_id, category_id, slug, code, name, price_inr, short_description, is_active)
       VALUES (?, ?, 'cat_sai_01', 'royal-paithani', 'SAI-PAI-01', 'Royal Paithani', 18500, 'Pure silk saree', 1)`
    )
    .run("prod_sai_01", prodTenantId);

  prodDb
    .prepare(
      `INSERT INTO product_images (id, tenant_id, product_id, r2_key, url, sort_order, alt_text)
       VALUES (?, ?, 'prod_sai_01', ?, ?, 0, 'Royal Paithani')`
    )
    .run(
      "pimg_sai_01",
      prodTenantId,
      `tenants/${prodTenantId}/products/paithani-1.png`,
      `/api/public/media?key=${encodeURIComponent(`tenants/${prodTenantId}/products/paithani-1.png`)}`
    );

  prodDb
    .prepare(
      `INSERT INTO product_images (id, tenant_id, product_id, r2_key, url, sort_order, alt_text)
       VALUES (?, ?, 'prod_sai_01', ?, ?, 1, 'Missing Remote Image')`
    )
    .run(
      "pimg_sai_missing",
      prodTenantId,
      `tenants/${prodTenantId}/products/missing-asset.png`,
      `/api/public/media?key=${encodeURIComponent(`tenants/${prodTenantId}/products/missing-asset.png`)}`
    );

  prodDb
    .prepare(
      `INSERT INTO inventory (id, tenant_id, product_id, sku, size, color_name, quantity, reserved_quantity, low_stock_threshold)
       VALUES ('inv_sai_01', ?, 'prod_sai_01', 'SAI-PAI-01', 'Free Size', 'Crimson', 14, 3, 2)`
    )
    .run(prodTenantId);

  const prodR2 = new Map<string, Buffer>([
    [`tenants/${prodTenantId}/branding/logo.png`, VALID_PNG_BYTES],
    [`tenants/${prodTenantId}/branding/favicon.png`, VALID_PNG_BYTES],
    [`tenants/${prodTenantId}/categories/paithani.png`, VALID_PNG_BYTES],
    [`tenants/${prodTenantId}/products/paithani-1.png`, VALID_PNG_BYTES],
    [`tenants/${prodTenantId}/agency-docs/brief.png`, VALID_PNG_BYTES],
    [`tenants/${otherTenantId}/branding/cross.png`, VALID_PNG_BYTES],
  ]);

  const localR2 = new Map<string, Buffer>();
  const remoteQueries: string[] = [];
  const logs: string[] = [];
  const warnings: string[] = [];

  const harness: SyntheticHarness = {
    rootDir,
    persistDir,
    backupDir,
    localSqlitePath,
    localDb,
    prodDb,
    prodR2,
    localR2,
    remoteQueries,
    localWrites: 0,
    logs,
    warnings,
    deps: {},
    cleanup: () => {
      try {
        localDb.close();
      } catch {}
      try {
        prodDb.close();
      } catch {}
      fs.rmSync(rootDir, { recursive: true, force: true });
    },
  };

  const executor: WranglerExecutor = {
    queryD1Json<T = Record<string, unknown>>({
      target,
      sql,
    }: Parameters<WranglerExecutor["queryD1Json"]>[0]): T[] {
      if (target === "remote") {
        assertReadOnlySelectSql(sql);
        remoteQueries.push(sql);
        const rows = prodDb.prepare(sql).all() as T[];
        if (options.injectCrossTenantRow && sql.includes("FROM categories")) {
          rows.push({
            id: "cat_foreign",
            tenant_id: otherTenantId,
            slug: "stolen",
            title: "Stolen",
            subtitle: "",
            image_url: "",
            grid_span: "standard",
            sort_order: 0,
            is_active: 1,
            created_at: new Date().toISOString(),
          } as unknown as T);
        }
        return rows;
      }

      if (/^\s*PRAGMA\s+/i.test(sql)) {
        const res = localDb.prepare(sql).all() as T[];
        return res;
      }
      return localDb.prepare(sql).all() as T[];
    },

    executeLocalSqlFile({ sqlFilePath }) {
      harness.localWrites += 1;
      const sqlContent = fs.readFileSync(sqlFilePath, "utf8");
      if (options.failSqlExec) {
        // Re-open or inject failure mid-execution AFTER partial mutation if testing rollback
        localDb.exec("INSERT INTO tenants (id, slug, business_name, package_id) VALUES ('ten_partial_corrupt', 'partial', 'Partial', 'starter');");
        throw new Error("Simulated SQLite import failure during transaction.");
      }
      localDb.exec(sqlContent);
    },

    downloadRemoteR2({ r2Key, destFile }) {
      const bytes = prodR2.get(r2Key);
      if (!bytes) {
        return { ok: false, error: `R2 object not found in production: ${r2Key}` };
      }
      fs.writeFileSync(destFile, bytes);
      return { ok: true };
    },

    localR2Exists({ r2Key, backupFile }) {
      const existing = localR2.get(r2Key);
      if (existing && backupFile) {
        fs.writeFileSync(backupFile, existing);
      }
      return Boolean(existing);
    },

    putLocalR2({ r2Key, srcFile }) {
      if (options.failLocalR2PutAtKey && r2Key === options.failLocalR2PutAtKey) {
        throw new Error(`Simulated local R2 put failure at ${r2Key}`);
      }
      harness.localWrites += 1;
      localR2.set(r2Key, fs.readFileSync(srcFile));
    },

    deleteLocalR2({ r2Key }) {
      localR2.delete(r2Key);
    },
  };

  harness.deps = {
    repoRoot: rootDir,
    backendDir: path.resolve(process.cwd(), "backend"),
    migrationsDir: MIGRATIONS_DIR,
    localPersistDir: persistDir,
    backupDir,
    env: { WEBBHARARI_PROD_READONLY_API_TOKEN: "prod_ro_token_1234567890abcdef" },
    isTTY: false,
    executor,
    confirmSlug: async () => true,
    checkLocalBackendRunning: async () => Boolean(options.backendRunning),
    log: (m) => logs.push(m),
    warn: (m) => warnings.push(m),
  };

  return harness;
}

describe("Production-to-Local Client Clone Utility — Security & Verification Suite", () => {
  it("1 & 4 & 5 & 12 & 13: clones configuration-only while preserving ID/slug, mapping package/subscription, excluding domains/PII and sanitizing websiteConfig", async () => {
    const h = createSyntheticHarness();
    try {
      const result = await runClientClone(["--tenant=sai-collection"], h.deps);
      assert.equal(result.dryRun, false);
      assert.equal(result.tenantId, "ten_saiProd001");
      assert.equal(result.tenantSlug, "sai-collection");
      assert.equal(result.counts.settings, 1);
      assert.equal(result.counts.subscriptions, 1);
      assert.equal(result.counts.categories, 0);
      assert.equal(result.counts.products, 0);

      // Verify local DB state
      const localDomains = h.localDb.prepare("SELECT COUNT(*) AS c FROM domains").get() as { c: number };
      const localCustomers = h.localDb.prepare("SELECT COUNT(*) AS c FROM customers").get() as { c: number };
      const localOrders = h.localDb.prepare("SELECT COUNT(*) AS c FROM orders").get() as { c: number };
      const localPayments = h.localDb.prepare("SELECT COUNT(*) AS c FROM payments").get() as { c: number };
      const localLogs = h.localDb.prepare("SELECT COUNT(*) AS c FROM audit_logs").get() as { c: number };
      assert.equal(localDomains.c, 0);
      assert.equal(localCustomers.c, 0);
      assert.equal(localOrders.c, 0);
      assert.equal(localPayments.c, 0);
      assert.equal(localLogs.c, 0);

      // Verify settings sanitization (stripped websiteConfig, apiKey, webhookSecret, uncloned R2 keys)
      const settings = h.localDb
        .prepare("SELECT brand_json, contact_json, homepage_json, seo_json FROM tenant_settings WHERE tenant_id = ?")
        .get("ten_saiProd001") as { brand_json: string; contact_json: string; homepage_json: string; seo_json: string };
      const contact = JSON.parse(settings.contact_json) as Record<string, unknown>;
      const homepage = JSON.parse(settings.homepage_json) as Record<string, unknown>;
      const brand = JSON.parse(settings.brand_json) as Record<string, unknown>;
      const seo = JSON.parse(settings.seo_json) as Record<string, unknown>;

      assert.equal("apiKey" in contact, false);
      assert.equal("webhookSecret" in contact, false);
      assert.equal("privateNotes" in contact, false);
      assert.equal("websiteConfig" in homepage, false);
      assert.equal(brand.logoUrl, ""); // uncloned without --include-media -> cleared safely
      assert.equal(seo.ogImageUrl, ""); // cross-tenant R2 key rejected & cleared
    } finally {
      h.cleanup();
    }
  });

  it("2 & 10: clones catalogue with foreign-key integrity and resets inventory reserved_quantity to 0", async () => {
    const h = createSyntheticHarness();
    try {
      const result = await runClientClone(["--tenant=sai-collection", "--include-catalogue"], h.deps);
      assert.equal(result.counts.categories, 1);
      assert.equal(result.counts.products, 1);
      assert.equal(result.counts.productImages, 0); // omitted safely without --include-media
      assert.equal(result.counts.inventory, 1);

      const inv = h.localDb
        .prepare("SELECT quantity, reserved_quantity FROM inventory WHERE tenant_id = ?")
        .get("ten_saiProd001") as { quantity: number; reserved_quantity: number };
      assert.equal(inv.quantity, 14);
      assert.equal(inv.reserved_quantity, 0);

      // Prod user was never copied into local users
      const prodUserCopied = h.localDb
        .prepare("SELECT id FROM users WHERE email = 'prod-owner@saicollection.in'")
        .get();
      assert.equal(prodUserCopied, undefined);
    } finally {
      h.cleanup();
    }
  });

  it("3 & 14: clones catalogue and valid R2 media while reporting and stripping missing remote R2 objects", async () => {
    const h = createSyntheticHarness();
    try {
      const result = await runClientClone(
        ["--tenant=sai-collection", "--include-catalogue", "--include-media"],
        h.deps
      );

      // 4 valid existing assets copied, 1 missing asset reported & omitted, cross-tenant + agency-docs ignored
      assert.equal(result.copiedMediaKeys.length, 4);
      assert.equal(result.mediaFailures.length, 1);
      assert.match(result.mediaFailures[0].key, /missing-asset\.png$/);
      assert.equal(result.counts.productImages, 1); // only valid cloned image stored
      assert.equal(h.localR2.has("tenants/ten_saiProd001/products/missing-asset.png"), false);
      assert.equal(h.localR2.has("tenants/ten_saiProd001/agency-docs/brief.png"), false);
      assert.equal(h.localR2.has("tenants/ten_other002/branding/cross.png"), false);

      const settings = h.localDb
        .prepare("SELECT brand_json FROM tenant_settings WHERE tenant_id = ?")
        .get("ten_saiProd001") as { brand_json: string };
      const brand = JSON.parse(settings.brand_json) as { logoR2Key?: string; logoUrl?: string };
      assert.equal(brand.logoR2Key, "tenants/ten_saiProd001/branding/logo.png");

      // Verify post-0008 tenant_media_objects ledger recorded cloned media accurately without pending reservations
      const ledgerRows = h.localDb
        .prepare(
          "SELECT r2_key, status, actual_bytes, reserved_bytes FROM tenant_media_objects WHERE tenant_id = ? ORDER BY r2_key"
        )
        .all("ten_saiProd001") as Array<{
        r2_key: string;
        status: string;
        actual_bytes: number;
        reserved_bytes: number;
      }>;
      assert.equal(ledgerRows.length, 4);
      for (const row of ledgerRows) {
        assert.equal(row.status, "active");
        assert.equal(row.reserved_bytes, 0);
        assert.equal(row.actual_bytes, VALID_PNG_BYTES.byteLength);
      }
      assert.equal(
        ledgerRows.some((r) => r.r2_key.includes("missing-asset.png")),
        false
      );
    } finally {
      h.cleanup();
    }
  });

  it("6: creates local test store_owner via hidden password prompt without plaintext CLI flag or leaking passwords in logs", async () => {
    const h = createSyntheticHarness();
    try {
      assert.throws(
        () => parseCliArgs(["--tenant=sai-collection", "--owner-password=LeakyPassword123"]),
        /plaintext --owner-password CLI arguments are forbidden/i
      );

      const secretHiddenPassword = "HiddenInput#2026!";
      await runClientClone(["--tenant=sai-collection", "--prompt-owner-password"], {
        ...h.deps,
        readHiddenPassword: async () => secretHiddenPassword,
      });

      const userRow = h.localDb
        .prepare("SELECT id, email, password_hash, is_platform_admin, mfa_enabled FROM users WHERE email = ?")
        .get("sai-collection-owner@local.webbharari.test") as {
        id: string;
        email: string;
        password_hash: string;
        is_platform_admin: number;
        mfa_enabled: number;
      };
      assert.ok(userRow);
      assert.equal(userRow.is_platform_admin, 0);
      assert.equal(userRow.mfa_enabled, 0);
      assert.equal(await verifyPassword(secretHiddenPassword, userRow.password_hash), true);

      const combinedLogs = [...h.logs, ...h.warnings].join("\n");
      assert.equal(combinedLogs.includes(secretHiddenPassword), false);
      assert.equal(combinedLogs.includes(userRow.password_hash), false);
    } finally {
      h.cleanup();
    }
  });

  it("7 & 24: detects duplicate tenant/slug conflicts on repeated clone attempts and aborts safely", async () => {
    const h = createSyntheticHarness();
    try {
      await runClientClone(["--tenant=sai-collection"], h.deps);
      await assert.rejects(
        () => runClientClone(["--tenant=sai-collection"], h.deps),
        /Local tenant conflict/i
      );
    } finally {
      h.cleanup();
    }
  });

  it("8: detects shared package quota and feature conflicts without overwriting local packages", async () => {
    const h = createSyntheticHarness();
    try {
      h.localDb
        .prepare("UPDATE packages SET max_products = 999 WHERE id = 'business'")
        .run();
      await assert.rejects(
        () => runClientClone(["--tenant=sai-collection"], h.deps),
        /Shared package "business" quota mismatch/i
      );
    } finally {
      h.cleanup();
    }
  });

  it("9: detects missing production migrations in local D1 and aborts", async () => {
    const h = createSyntheticHarness();
    try {
      h.prodDb
        .prepare("INSERT INTO d1_migrations (name) VALUES ('9999_future_prod_migration.sql')")
        .run();
      await assert.rejects(
        () => runClientClone(["--tenant=sai-collection"], h.deps),
        /Schema incompatibility: local D1 is missing production migration/i
      );
    } finally {
      h.cleanup();
    }
  });

  it("11: aborts when source query returns cross-tenant database rows", async () => {
    const h = createSyntheticHarness({ injectCrossTenantRow: true });
    try {
      await assert.rejects(
        () => runClientClone(["--tenant=sai-collection", "--include-catalogue"], h.deps),
        /cross-tenant data detected/i
      );
    } finally {
      h.cleanup();
    }
  });

  it("15: rolls back local SQLite database from pre-clone backup if D1 import fails", async () => {
    const h = createSyntheticHarness({ failSqlExec: true });
    try {
      await assert.rejects(
        () => runClientClone(["--tenant=sai-collection"], h.deps),
        /Simulated SQLite import failure/i
      );

      // Verify automatic backup restore removed the simulated partial row
      const restored = new DatabaseSync(h.localSqlitePath);
      const partial = restored.prepare("SELECT id FROM tenants WHERE id = 'ten_partial_corrupt'").get();
      restored.close();
      assert.equal(partial, undefined);
    } finally {
      h.cleanup();
    }
  });

  it("16: rolls back only newly created local R2 objects on partial failure while preserving pre-existing objects", async () => {
    const h = createSyntheticHarness({
      failLocalR2PutAtKey: "tenants/ten_saiProd001/categories/paithani.png",
    });
    try {
      // Seed a pre-existing object at logo.png BEFORE running clone
      const preexistingKey = "tenants/ten_saiProd001/branding/logo.png";
      h.localR2.set(preexistingKey, Buffer.from("PREEXISTING_LOGO"));

      await assert.rejects(
        () =>
          runClientClone(
            ["--tenant=sai-collection", "--include-catalogue", "--include-media"],
            h.deps
          ),
        /Simulated local R2 put failure/i
      );

      // Newly created favicon.png MUST be rolled back, while pre-existing logo.png MUST stay intact
      assert.equal(h.localR2.has("tenants/ten_saiProd001/branding/favicon.png"), false);
      assert.equal(h.localR2.get(preexistingKey)?.toString(), "PREEXISTING_LOGO");
    } finally {
      h.cleanup();
    }
  });

  it("17: dry-run performs zero local database, R2, or backup mutations", async () => {
    const h = createSyntheticHarness();
    try {
      const result = await runClientClone(
        ["--tenant=sai-collection", "--include-catalogue", "--include-media", "--dry-run"],
        h.deps
      );
      assert.equal(result.dryRun, true);
      assert.equal(result.backupPath, null);
      assert.equal(h.localWrites, 0);
      assert.equal(h.localR2.size, 0);
      assert.equal(fs.readdirSync(h.backupDir).length, 0);
    } finally {
      h.cleanup();
    }
  });

  it("18 & 22: rejects invalid slugs, SQL injection attempts, and any non-SELECT / remote write commands", () => {
    assert.throws(() => parseCliArgs(["--tenant=sai; DROP TABLE tenants;--"]));
    assert.throws(() => parseCliArgs(["--tenant=SAI_BAD"]));
    assert.throws(() => parseCliArgs(["--tenant=sai-collection", "--remote"]));
    assert.throws(() => parseCliArgs(["--tenant=sai-collection", "--file=evil.sql"]));

    assert.throws(() => assertReadOnlySelectSql("DELETE FROM tenants"), /only read-only SELECT/i);
    assert.throws(() => assertReadOnlySelectSql("SELECT 1; DROP TABLE tenants"), /multi-statement/i);
    assert.throws(() => assertReadOnlySelectSql("SELECT 1 -- comment"), /SQL comments/i);
    assert.throws(
      () => assertRemoteReadOnlyWranglerArgs(["d1", "execute", "dress-saas-db", "--remote", "--file", "x.sql"]),
      /--file execution is forbidden/i
    );
    assert.throws(
      () => assertRemoteReadOnlyWranglerArgs(["r2", "object", "put", "dress-saas-media/tenants/t1/a.jpg", "--remote"]),
      /forbidden remote Wrangler command/i
    );
    assert.throws(
      () => assertRemoteReadOnlyWranglerArgs(["r2", "object", "get", "dress-saas-media/other/a.jpg", "--remote"]),
      /outside tenant scope/i
    );
  });

  it("19 & 23: enforces dedicated read-only production credentials, isolated child env, local-only destination guards, and repo-local DB path containment", () => {
    assert.throws(
      () => requireProdReadOnlyToken({ CLOUDFLARE_API_TOKEN: "privileged_token_ignored" }),
      /Missing WEBBHARARI_PROD_READONLY_API_TOKEN/i
    );
    assert.throws(() => parseCliArgs(["--tenant=sai-collection", "--env=local"]), /Invalid production source/);

    const remoteEnv = buildRemoteReadOnlyEnv(
      { PATH: "/usr/bin", HOME: "/home/dev", APPDATA: "C:\\Users\\dev\\AppData" },
      "prod_ro_token_1234567890abcdef",
      "/tmp/isolated-ro-home"
    );
    assert.equal(remoteEnv.CLOUDFLARE_API_TOKEN, "prod_ro_token_1234567890abcdef");
    assert.equal(remoteEnv.HOME, "/tmp/isolated-ro-home");
    assert.equal(remoteEnv.APPDATA, "/tmp/isolated-ro-home");

    const localEnv = buildLocalOnlyEnv({
      PATH: "/usr/bin",
      CLOUDFLARE_API_TOKEN: "should_be_stripped",
      WEBBHARARI_PROD_READONLY_API_TOKEN: "should_also_be_stripped",
    });
    assert.equal(localEnv.CLOUDFLARE_API_TOKEN, undefined);
    assert.equal(localEnv.WEBBHARARI_PROD_READONLY_API_TOKEN, undefined);

    assert.throws(
      () => assertLocalOnlyWranglerArgs(["d1", "execute", "dress-saas-db", "--remote"], "/tmp/persist"),
      /--remote flag is forbidden/i
    );
    assert.throws(
      () =>
        validateLocalDatabasePath({
          repoRoot: path.resolve(process.cwd(), "scripts"),
          localPersistDir: path.resolve(process.cwd(), ".wrangler", "state"),
        }),
      /must reside inside repository root/i
    );
  });

  it("20: parses Wrangler v4 JSON responses even with warning banners, ANSI escapes, and brackets in values", () => {
    const noisyWranglerOutput = [
      "\x1b[33m▲ [WARNING] USE `cf`, THE CLOUDFLARE CLI\x1b[0m",
      "Notice: [local-mode] banner text with [brackets]",
      JSON.stringify([
        {
          success: true,
          results: [{ id: "ten_1", business_name: "Atelier [Royal] Store" }],
        },
      ]),
    ].join("\n");

    const parsed = extractWranglerJsonArray(noisyWranglerOutput);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].success, true);
    assert.deepEqual(parsed[0].results, [{ id: "ten_1", business_name: "Atelier [Royal] Store" }]);
  });

  it("21 & 25 & backend lock: creates recoverable pre-clone backup, blocks when local backend is running, and aborts cleanly on user cancellation", async () => {
    const hRunning = createSyntheticHarness({ backendRunning: true });
    try {
      await assert.rejects(
        () => runClientClone(["--tenant=sai-collection"], hRunning.deps),
        /Local backend dev server appears to be running/i
      );
    } finally {
      hRunning.cleanup();
    }

    const hCancel = createSyntheticHarness();
    try {
      await assert.rejects(
        () =>
          runClientClone(["--tenant=sai-collection"], {
            ...hCancel.deps,
            confirmSlug: async () => false,
          }),
        /Clone cancelled by user/i
      );
      assert.equal(hCancel.localWrites, 0);
      assert.equal(fs.readdirSync(hCancel.backupDir).length, 0);
    } finally {
      hCancel.cleanup();
    }

    const hSuccess = createSyntheticHarness();
    try {
      const res = await runClientClone(["--tenant=sai-collection", "--include-catalogue"], hSuccess.deps);
      assert.ok(res.backupPath && fs.existsSync(res.backupPath));
      // Backup file itself must contain ZERO cloned rows (pre-write snapshot)
      const backupDb = new DatabaseSync(res.backupPath);
      const countInBackup = backupDb
        .prepare("SELECT COUNT(*) AS c FROM tenants WHERE id = 'ten_saiProd001'")
        .get() as { c: number };
      backupDb.close();
      assert.equal(countInBackup.c, 0);
    } finally {
      hSuccess.cleanup();
    }
  });

  it("22: --include-extensions clones tenant_extensions and custom fields, redacts secrets, and disables missing destination extensions", async () => {
    const h = createSyntheticHarness();
    try {
      // Seed extension registry, tenant_extensions (with a secret config key + an unknown extension), custom_field_definitions, and custom_field_values in prodDb
      h.prodDb.prepare(
        `INSERT OR IGNORE INTO extension_registry (key, name, version, global_status) VALUES ('unknown-prod-ext', 'Unknown Prod Ext', '1.0.0', 'active')`
      ).run();
      h.prodDb.prepare(
        `INSERT INTO tenant_extensions (id, tenant_id, extension_key, is_enabled, config_json, config_version, notes)
         VALUES ('te_1', 'ten_saiProd001', 'custom-product-fields', 1, ?, 1, 'Enabled')`
      ).run(JSON.stringify({ maxFieldsPerProduct: 15, apiSecret: "prod_super_secret_123" }));
      h.prodDb.prepare(
        `INSERT INTO tenant_extensions (id, tenant_id, extension_key, is_enabled, config_json, config_version, notes)
         VALUES ('te_2', 'ten_saiProd001', 'unknown-prod-ext', 1, '{}', 1, 'Not in local registry')`
      ).run();
      h.prodDb.prepare(
        `INSERT INTO custom_field_definitions (id, tenant_id, entity_type, field_key, label, description, field_type, is_required, options_json, validation_rules_json, display_order, is_public, is_filterable, is_active)
         VALUES ('cfd_1', 'ten_saiProd001', 'product', 'fabric_origin', 'Fabric Origin', '', 'single_select', 0, '["Banaras","Paithani"]', '{}', 1, 1, 1, 1)`
      ).run();
      h.prodDb.prepare(
        `INSERT INTO custom_field_values (id, tenant_id, field_definition_id, entity_type, entity_id, text_value)
         VALUES ('cfv_1', 'ten_saiProd001', 'cfd_1', 'product', 'prod_sai_1', 'Banaras')`
      ).run();

      await runClientClone(["--tenant=sai-collection", "--include-catalogue", "--include-extensions"], h.deps);

      const te1 = h.localDb
        .prepare("SELECT is_enabled, config_json FROM tenant_extensions WHERE id = 'te_1'")
        .get() as { is_enabled: number; config_json: string } | undefined;
      assert.ok(te1);
      assert.equal(te1.is_enabled, 1);
      const parsedCfg = JSON.parse(te1.config_json) as Record<string, unknown>;
      assert.equal(parsedCfg.maxFieldsPerProduct, 15);
      assert.equal("apiSecret" in parsedCfg, false);

      const te2 = h.localDb
        .prepare("SELECT is_enabled FROM tenant_extensions WHERE id = 'te_2'")
        .get() as { is_enabled: number } | undefined;
      assert.equal(te2, undefined);

      const cfd = h.localDb
        .prepare("SELECT field_key FROM custom_field_definitions WHERE id = 'cfd_1'")
        .get() as { field_key: string } | undefined;
      assert.equal(cfd?.field_key, "fabric_origin");

      const cfv = h.localDb
        .prepare("SELECT text_value FROM custom_field_values WHERE id = 'cfv_1'")
        .get() as { text_value: string } | undefined;
      assert.equal(cfv?.text_value, "Banaras");
    } finally {
      h.cleanup();
    }
  });
});
