import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import test from "node:test";
import { createDb } from "../backend/src/database/index.ts";
import { auditLogs, domains, memberships, packages, tenants, users } from "../backend/src/database/schema.ts";
import { lookupTenantDomainOutcome } from "../backend/src/database/tenant.ts";
import { SESSION_COOKIE_NAME } from "../backend/src/auth/cookies.ts";
import { hashPassword } from "../backend/src/auth/crypto.ts";
import { CSRF_HEADER_NAME } from "../backend/src/auth/csrf.ts";
import { createInMemoryRateLimitStore } from "../backend/src/auth/rate-limit.ts";
import { handleLogin, handleSelectStore } from "../backend/src/auth/service.ts";
import {
  deleteTenantScopedMediaObject,
  issueSignedTenantUploadGrant,
  readPublicStorefrontMediaObject,
  readTenantScopedMediaObject,
  verifyAndStoreTenantMediaUpload,
} from "../backend/src/services/media/r2.ts";
import { getHostConfigFromEnv } from "../backend/src/middleware/host-classifier.ts";
import {
  assertPackageFeature,
  createAdminCategory,
  createAdminProduct,
  deleteAdminCategory,
  deleteAdminProduct,
  getAdminCustomization,
  getStoreAdminContext,
  inviteOrAssignStoreStaff,
  listAdminCategories,
  listAdminInventory,
  listAdminProducts,
  listAdminStaff,
  updateAdminCustomization,
  updateAdminInventory,
  updateAdminProduct,
  updateStoreStaffMember,
} from "../backend/src/services/store-admin/service.ts";

const TEST_HOSTS = getHostConfigFromEnv({
  PLATFORM_PRIMARY_HOSTS: "platform.ourdomain.com",
  PLATFORM_DEMO_HOSTS: "demo.ourdomain.com",
  PLATFORM_ROOT_DOMAIN: "platform.ourdomain.com",
  NEXT_PUBLIC_APP_MODE: "demo",
});

const TEST_MEDIA_KEY = "test_media_signing_key_for_phase_e_32!";

function setupPhaseETestDb() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");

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
        bind(...vals: unknown[]) {
          return make(
            vals.map((v) =>
              v === undefined || v === null
                ? null
                : typeof v === "boolean"
                  ? v
                    ? 1
                    : 0
                  : (v as SQLInputValue)
            )
          );
        },
        async raw() {
          stmt.setReturnArrays(true);
          try {
            return stmt.all(...params);
          } finally {
            stmt.setReturnArrays(false);
          }
        },
        async all() {
          return { success: true, results: stmt.all(...params), meta: {} };
        },
        async run() {
          const info = stmt.run(...params);
          return {
            success: true,
            results: [],
            meta: { changes: Number(info.changes ?? 0) },
          };
        },
      });
      return make();
    },
  } as unknown as D1Database;

  return createDb(d1);
}

function createMockR2Bucket() {
  const store = new Map<string, { bytes: Uint8Array; httpMetadata?: { contentType?: string } }>();
  const bucket = {
    async put(key: string, value: ArrayBuffer | ArrayBufferView, options?: { httpMetadata?: { contentType?: string } }) {
      const bytes =
        value instanceof Uint8Array
          ? new Uint8Array(value)
          : ArrayBuffer.isView(value)
            ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
            : new Uint8Array(value);
      store.set(key, { bytes, httpMetadata: options?.httpMetadata });
      return { key, size: bytes.byteLength } as unknown as R2Object;
    },
    async get(key: string) {
      const hit = store.get(key);
      if (!hit) return null;
      return {
        key,
        size: hit.bytes.byteLength,
        httpMetadata: hit.httpMetadata,
        async arrayBuffer() {
          return hit.bytes.slice().buffer;
        },
      } as unknown as R2ObjectBody;
    },
    async delete(key: string) {
      store.delete(key);
    },
  } as unknown as R2Bucket;
  return { bucket, store };
}

function extractCookieToken(setCookie: string): string {
  const prefix = `${SESSION_COOKIE_NAME}=`;
  assert.ok(setCookie.startsWith(prefix));
  return decodeURIComponent(setCookie.slice(prefix.length).split(";")[0]);
}

async function seedPhaseEData(db: ReturnType<typeof setupPhaseETestDb>) {
  const passHash = await hashPassword("StorePass#2026");

  await db.insert(tenants).values([
    {
      id: "tenant_a",
      slug: "aanya-store",
      businessName: "Aanya Silk Couture",
      industryType: "clothing",
      packageId: "advanced",
      status: "active",
    },
    {
      id: "tenant_b",
      slug: "zaveri-store",
      businessName: "Zaveri Royal Jewels",
      industryType: "jewellery",
      packageId: "advanced",
      status: "active",
    },
    {
      id: "tenant_basic",
      slug: "basic-boutique",
      businessName: "Basic Starter Shop",
      industryType: "clothing",
      packageId: "basic",
      status: "active",
    },
  ]);

  await db.insert(domains).values([
    {
      id: "dom_a",
      tenantId: "tenant_a",
      hostname: "shop-a.com",
      verificationStatus: "verified",
      sslStatus: "active",
    },
    {
      id: "dom_b",
      tenantId: "tenant_b",
      hostname: "shop-b.com",
      verificationStatus: "verified",
      sslStatus: "active",
    },
    {
      id: "dom_basic",
      tenantId: "tenant_basic",
      hostname: "basic-shop.com",
      verificationStatus: "verified",
      sslStatus: "active",
    },
  ]);

  await db.insert(users).values([
    {
      id: "usr_multi_owner",
      email: "owner@multi.example",
      passwordHash: passHash,
      fullName: "Meera Kapoor",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_basic_owner",
      email: "basic@example.com",
      passwordHash: passHash,
      fullName: "Basic Owner",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_order_mgr",
      email: "orders@shop-a.com",
      passwordHash: passHash,
      fullName: "Order Clerk",
      isPlatformAdmin: false,
      status: "active",
    },
  ]);

  await db.insert(memberships).values([
    {
      id: "mem_a_owner",
      userId: "usr_multi_owner",
      tenantId: "tenant_a",
      roleId: "store_owner",
      status: "active",
    },
    {
      id: "mem_b_owner",
      userId: "usr_multi_owner",
      tenantId: "tenant_b",
      roleId: "store_owner",
      status: "active",
    },
    {
      id: "mem_basic_owner",
      userId: "usr_basic_owner",
      tenantId: "tenant_basic",
      roleId: "store_owner",
      status: "active",
    },
    {
      id: "mem_a_ordmgr",
      userId: "usr_order_mgr",
      tenantId: "tenant_a",
      roleId: "order_manager",
      status: "active",
    },
  ]);
}

function makeAuthHeaders(hostOrigin: string, cookie: string, csrf?: string) {
  const h = new Headers({
    origin: hostOrigin,
    cookie: `${SESSION_COOKIE_NAME}=${cookie}`,
  });
  if (csrf) h.set(CSRF_HEADER_NAME, csrf);
  return h;
}

test("Both admin entry points (/store-admin & custom /admin), store CRUD, R2 media lifecycle & cross-tenant rejection", async () => {
  const db = setupPhaseETestDb();
  await seedPhaseEData(db);
  const rateLimitStore = createInMemoryRateLimitStore();
  const { bucket, store: r2Store } = createMockR2Bucket();
  const resolveTenantByHost = (h: string) => lookupTenantDomainOutcome(db, h);

  // 1. Platform /store-admin login -> store switcher -> Store A context
  const platLogin = await handleLogin(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/login",
      headers: new Headers({ origin: "https://platform.ourdomain.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
      rateLimitStore,
    },
    { email: "owner@multi.example", password: "StorePass#2026", portal: "store_admin" }
  );
  assert.equal(platLogin.status, 200);
  let platCookie = extractCookieToken(platLogin.setCookie!);
  let platCsrf = String(platLogin.body.csrfToken);

  // Initially needsStoreSelection = true when belonging to 2 stores
  const preSelectCtx = await getStoreAdminContext({
    db,
    requestUrl: "https://platform.ourdomain.com/api/store-admin/context",
    headers: makeAuthHeaders("https://platform.ourdomain.com", platCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(preSelectCtx.status, 200);
  assert.equal(preSelectCtx.body.needsStoreSelection, true);
  assert.equal((preSelectCtx.body.stores as unknown[]).length, 2);

  // Select Tenant A on /store-admin
  const selA = await handleSelectStore(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/select-store",
      headers: makeAuthHeaders("https://platform.ourdomain.com", platCookie, platCsrf),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { tenantId: "tenant_a" }
  );
  assert.equal(selA.status, 200);
  platCookie = extractCookieToken(selA.setCookie!);
  platCsrf = String(selA.body.csrfToken);

  // 2. Custom Domain /admin login on shop-b.com for Store B
  const customBLogin = await handleLogin(
    {
      db,
      requestUrl: "https://shop-b.com/api/auth/login",
      headers: new Headers({ origin: "https://shop-b.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
      rateLimitStore,
    },
    { email: "owner@multi.example", password: "StorePass#2026" }
  );
  assert.equal(customBLogin.status, 200);
  const customBCookie = extractCookieToken(customBLogin.setCookie!);
  const customBCsrf = String(customBLogin.body.csrfToken);

  // Create Categories independently on Store A and Store B
  const catA = await createAdminCategory(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/store-admin/categories",
      headers: makeAuthHeaders("https://platform.ourdomain.com", platCookie, platCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { title: "Banarasi Sarees", subtitle: "Handwoven zari" }
  );
  assert.equal(catA.status, 201);
  const catAId = (catA.body.category as { id: string }).id;

  const catB = await createAdminCategory(
    {
      db,
      requestUrl: "https://shop-b.com/api/store-admin/categories",
      headers: makeAuthHeaders("https://shop-b.com", customBCookie, customBCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { title: "Polki Chokers", subtitle: "22k gold" }
  );
  assert.equal(catB.status, 201);
  const catBId = (catB.body.category as { id: string }).id;

  // R2 Media Upload on Store A
  const grantA = await issueSignedTenantUploadGrant(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/media/upload-url",
      headers: makeAuthHeaders("https://platform.ourdomain.com", platCookie, platCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { folder: "products", contentType: "image/png", sizeBytes: 64, signingSecret: TEST_MEDIA_KEY }
  );
  assert.equal(grantA.status, 200);
  const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const storedA = await verifyAndStoreTenantMediaUpload(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/media/upload",
      headers: makeAuthHeaders("https://platform.ourdomain.com", platCookie, platCsrf),
      method: "PUT",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    {
      uploadToken: String(grantA.body.uploadToken),
      declaredContentType: "image/png",
      bytes: validPng,
      bucket,
      signingSecret: TEST_MEDIA_KEY,
    }
  );
  assert.equal(storedA.status, 200);
  const r2KeyA = String(storedA.body.r2Key);

  // Create Product on Store A with uploaded R2 image & initial inventory
  const prodA = await createAdminProduct(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/store-admin/products",
      headers: makeAuthHeaders("https://platform.ourdomain.com", platCookie, platCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    {
      name: "Crimson Katan Saree",
      code: "ANYA-101",
      categoryId: catAId,
      priceInr: 32500,
      sizes: ["Free Size"],
      colors: [{ name: "Crimson", hex: "#651C32" }],
      initialStock: 8,
      images: [{ r2Key: r2KeyA, url: `/api/public/media?key=${encodeURIComponent(r2KeyA)}` }],
    }
  );
  assert.equal(prodA.status, 201);
  const prodAId = (prodA.body.product as { id: string }).id;

  // Private admin media access works for Store A, BLOCKED 403 for Store B
  const adminReadA = await readTenantScopedMediaObject(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/media/object",
      headers: makeAuthHeaders("https://platform.ourdomain.com", platCookie),
      method: "GET",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { r2Key: r2KeyA, bucket }
  );
  assert.equal(adminReadA.status, 200);

  const adminReadCrossTenant = await readTenantScopedMediaObject(
    {
      db,
      requestUrl: "https://shop-b.com/api/media/object",
      headers: makeAuthHeaders("https://shop-b.com", customBCookie),
      method: "GET",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { r2Key: r2KeyA, bucket }
  );
  assert.equal(adminReadCrossTenant.status, 403);

  // Public storefront image delivery works on verified shop-a.com, BLOCKED 403 on shop-b.com!
  const pubReadA = await readPublicStorefrontMediaObject({
    db,
    requestUrl: "https://shop-a.com/api/public/media",
    hostHeader: "shop-a.com",
    r2Key: r2KeyA,
    bucket,
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(pubReadA.status, 200);

  const pubReadCross = await readPublicStorefrontMediaObject({
    db,
    requestUrl: "https://shop-b.com/api/public/media",
    hostHeader: "shop-b.com",
    r2Key: r2KeyA,
    bucket,
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(pubReadCross.status, 403);

  // Cross-tenant product creation using Store A's categoryId on Store B FAILS 400
  const crossCatProd = await createAdminProduct(
    {
      db,
      requestUrl: "https://shop-b.com/api/store-admin/products",
      headers: makeAuthHeaders("https://shop-b.com", customBCookie, customBCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { name: "Cross Cat Hack", code: "HACK-1", categoryId: catAId, priceInr: 1000 }
  );
  assert.equal(crossCatProd.status, 400);

  // Store B creating a product with Store A's R2 key FAILS 403
  const crossImgProd = await createAdminProduct(
    {
      db,
      requestUrl: "https://shop-b.com/api/store-admin/products",
      headers: makeAuthHeaders("https://shop-b.com", customBCookie, customBCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    {
      name: "Zaveri Choker",
      code: "ZAV-101",
      categoryId: catBId,
      priceInr: 55000,
      images: [{ r2Key: r2KeyA, url: "/api/public/media" }],
    }
  );
  assert.equal(crossImgProd.status, 403);

  // Store B cannot update/delete Store A's product (404 scoped miss)
  const crossPatch = await updateAdminProduct(
    {
      db,
      requestUrl: "https://shop-b.com/api/store-admin/products/" + prodAId,
      headers: makeAuthHeaders("https://shop-b.com", customBCookie, customBCsrf),
      method: "PATCH",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    prodAId,
    { name: "Hijacked" }
  );
  assert.equal(crossPatch.status, 404);

  const crossDelete = await deleteAdminProduct(
    {
      db,
      requestUrl: "https://shop-b.com/api/store-admin/products/" + prodAId,
      headers: makeAuthHeaders("https://shop-b.com", customBCookie, customBCsrf),
      method: "DELETE",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    prodAId
  );
  assert.equal(crossDelete.status, 404);

  // Product list isolation & inventory update on Store A
  const prodsA = await listAdminProducts({
    db,
    requestUrl: "https://platform.ourdomain.com/api/store-admin/products",
    headers: makeAuthHeaders("https://platform.ourdomain.com", platCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  const prodsB = await listAdminProducts({
    db,
    requestUrl: "https://shop-b.com/api/store-admin/products",
    headers: makeAuthHeaders("https://shop-b.com", customBCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(prodsA.body.total, 1);
  assert.equal(prodsB.body.total, 0);

  const invListA = await listAdminInventory({
    db,
    requestUrl: "https://platform.ourdomain.com/api/store-admin/inventory",
    headers: makeAuthHeaders("https://platform.ourdomain.com", platCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  const invRow = (invListA.body.items as Array<{ id: string }>)[0];
  const invUpd = await updateAdminInventory(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/store-admin/inventory",
      headers: makeAuthHeaders("https://platform.ourdomain.com", platCookie, platCsrf),
      method: "PATCH",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { id: invRow.id, quantity: 25 }
  );
  assert.equal(invUpd.status, 200);

  // Cannot delete category while referenced by a product (409)
  const catInUseDel = await deleteAdminCategory(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/store-admin/categories/" + catAId,
      headers: makeAuthHeaders("https://platform.ourdomain.com", platCookie, platCsrf),
      method: "DELETE",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    catAId
  );
  assert.equal(catInUseDel.status, 409);

  // Store A Customization updates branding, colours, and homepage content, while stripping legacy designVariant
  const customUpd = await updateAdminCustomization(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/store-admin/customization",
      headers: makeAuthHeaders("https://platform.ourdomain.com", platCookie, platCsrf),
      method: "PUT",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    {
      brand: {
        businessName: "Aanya Heritage Atelier",
        colors: { primary: "#7A1C35", accent: "#D4AF37" },
      },
      homepage: { designVariant: "basic", heroHeadline: "Aanya Heritage Collection" },
    }
  );
  assert.equal(customUpd.status, 200);

  const reloadedCustomA = await getAdminCustomization({
    db,
    requestUrl: "https://platform.ourdomain.com/api/store-admin/customization",
    headers: makeAuthHeaders("https://platform.ourdomain.com", platCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(reloadedCustomA.status, 200);
  const reloadedBrandA = (reloadedCustomA.body.customization as {
    brand: { businessName: string; colors: { primary: string } };
    homepage: { designVariant?: string; heroHeadline?: string };
  });
  assert.equal(reloadedBrandA.brand.businessName, "Aanya Heritage Atelier");
  assert.equal(reloadedBrandA.brand.colors.primary, "#7A1C35");
  assert.equal(reloadedBrandA.homepage.heroHeadline, "Aanya Heritage Collection");
  assert.equal(reloadedBrandA.homepage.designVariant, undefined);

  // Delete R2 object as Store A -> verifies bucket removal + audit log
  const crossDelMedia = await deleteTenantScopedMediaObject(
    {
      db,
      requestUrl: "https://shop-b.com/api/media/object",
      headers: makeAuthHeaders("https://shop-b.com", customBCookie, customBCsrf),
      method: "DELETE",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { r2Key: r2KeyA, bucket }
  );
  assert.equal(crossDelMedia.status, 403);
  assert.equal(r2Store.has(r2KeyA), true);

  const delMediaA = await deleteTenantScopedMediaObject(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/media/object",
      headers: makeAuthHeaders("https://platform.ourdomain.com", platCookie, platCsrf),
      method: "DELETE",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { r2Key: r2KeyA, bucket }
  );
  assert.equal(delMediaA.status, 200);
  assert.equal(r2Store.has(r2KeyA), false);

  const logs = await db.select().from(auditLogs);
  assert.ok(logs.some((l) => l.action === "media.deleted"));
  assert.ok(logs.some((l) => l.action === "settings.customization_updated"));
});

test("Package feature restrictions and staff RBAC invite/permission checks", async () => {
  const db = setupPhaseETestDb();
  await seedPhaseEData(db);
  const rateLimitStore = createInMemoryRateLimitStore();
  const resolveTenantByHost = (h: string) => lookupTenantDomainOutcome(db, h);

  // 1. Starter (basic) package allows common admin modules post-0007 while restricting advanced package features & higher staff limits
  const basicLogin = await handleLogin(
    {
      db,
      requestUrl: "https://basic-shop.com/api/auth/login",
      headers: new Headers({ origin: "https://basic-shop.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
      rateLimitStore,
    },
    { email: "basic@example.com", password: "StorePass#2026" }
  );
  const basicCookie = extractCookieToken(basicLogin.setCookie!);
  const basicCsrf = String(basicLogin.body.csrfToken);

  const basicProducts = await listAdminProducts({
    db,
    requestUrl: "https://basic-shop.com/api/store-admin/products",
    headers: makeAuthHeaders("https://basic-shop.com", basicCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(basicProducts.status, 200);

  const basicCustom = await getAdminCustomization({
    db,
    requestUrl: "https://basic-shop.com/api/store-admin/customization",
    headers: makeAuthHeaders("https://basic-shop.com", basicCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(basicCustom.status, 200);

  const blockedAdvancedFeature = await assertPackageFeature(
    {
      db,
      requestUrl: "https://basic-shop.com/api/store-admin/orders",
      headers: makeAuthHeaders("https://basic-shop.com", basicCookie),
      method: "GET",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    "basic",
    "orderManagement"
  );
  assert.equal(blockedAdvancedFeature.ok, false);
  if (!blockedAdvancedFeature.ok) {
    assert.equal(blockedAdvancedFeature.res.status, 403);
    assert.equal(blockedAdvancedFeature.res.body.code, "PACKAGE_FEATURE_RESTRICTED");
  }

  const basicStaffCap = await inviteOrAssignStoreStaff(
    {
      db,
      requestUrl: "https://basic-shop.com/api/store-admin/staff",
      headers: makeAuthHeaders("https://basic-shop.com", basicCookie, basicCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { email: "second@basic-shop.com", roleId: "store_manager" }
  );
  assert.equal(basicStaffCap.status, 403);
  assert.equal(basicStaffCap.body.code, "STAFF_QUOTA_EXCEEDED");

  // 2. Order Manager on Store A is denied product writes, customization writes, and staff management
  const orderMgrLogin = await handleLogin(
    {
      db,
      requestUrl: "https://shop-a.com/api/auth/login",
      headers: new Headers({ origin: "https://shop-a.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
      rateLimitStore,
    },
    { email: "orders@shop-a.com", password: "StorePass#2026" }
  );
  const ordCookie = extractCookieToken(orderMgrLogin.setCookie!);
  const ordCsrf = String(orderMgrLogin.body.csrfToken);

  const deniedProdRead = await listAdminProducts({
    db,
    requestUrl: "https://shop-a.com/api/store-admin/products",
    headers: makeAuthHeaders("https://shop-a.com", ordCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(deniedProdRead.status, 200); // order_manager has store:products:read!

  const deniedProdWrite = await createAdminProduct(
    {
      db,
      requestUrl: "https://shop-a.com/api/store-admin/products",
      headers: makeAuthHeaders("https://shop-a.com", ordCookie, ordCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { name: "Unauthorized", code: "BAD-1", categoryId: "cat_1", priceInr: 1000 }
  );
  assert.equal(deniedProdWrite.status, 403);

  const deniedStaff = await listAdminStaff({
    db,
    requestUrl: "https://shop-a.com/api/store-admin/staff",
    headers: makeAuthHeaders("https://shop-a.com", ordCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(deniedStaff.status, 403);

  // 3. Store Owner on Store A invites a configurable Store Manager & rejects privilege escalation
  const ownerLogin = await handleLogin(
    {
      db,
      requestUrl: "https://shop-a.com/api/auth/login",
      headers: new Headers({ origin: "https://shop-a.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
      rateLimitStore,
    },
    { email: "owner@multi.example", password: "StorePass#2026" }
  );
  const ownerCookie = extractCookieToken(ownerLogin.setCookie!);
  const ownerCsrf = String(ownerLogin.body.csrfToken);

  // Rejects assigning `super_admin` within store staff API
  const badRoleInvite = await inviteOrAssignStoreStaff(
    {
      db,
      requestUrl: "https://shop-a.com/api/store-admin/staff",
      headers: makeAuthHeaders("https://shop-a.com", ownerCookie, ownerCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { email: "attacker@example.com", roleId: "super_admin" }
  );
  assert.equal(badRoleInvite.status, 403);

  // Rejects injecting `platform:tenants:write` into store_manager customPermissions
  const badPermInvite = await inviteOrAssignStoreStaff(
    {
      db,
      requestUrl: "https://shop-a.com/api/store-admin/staff",
      headers: makeAuthHeaders("https://shop-a.com", ownerCookie, ownerCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    {
      email: "mgr@shop-a.com",
      roleId: "store_manager",
      customPermissions: ["store:products:read", "platform:tenants:write"],
    }
  );
  assert.equal(badPermInvite.status, 400);

  // Valid Store Manager invite with custom permissions
  const okInvite = await inviteOrAssignStoreStaff(
    {
      db,
      requestUrl: "https://shop-a.com/api/store-admin/staff",
      headers: makeAuthHeaders("https://shop-a.com", ownerCookie, ownerCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    {
      email: "mgr@shop-a.com",
      fullName: "Neha Manager",
      roleId: "store_manager",
      customPermissions: ["store:categories:read", "store:categories:write"],
    }
  );
  assert.equal(okInvite.status, 201);
  const newMembershipId = String(okInvite.body.membershipId);

  const staffList = await listAdminStaff({
    db,
    requestUrl: "https://shop-a.com/api/store-admin/staff",
    headers: makeAuthHeaders("https://shop-a.com", ownerCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(staffList.status, 200);
  assert.equal((staffList.body.staff as unknown[]).length, 3);

  // Owner updates membership status cleanly
  const suspendStaff = await updateStoreStaffMember(
    {
      db,
      requestUrl: "https://shop-a.com/api/store-admin/staff/" + newMembershipId,
      headers: makeAuthHeaders("https://shop-a.com", ownerCookie, ownerCsrf),
      method: "PATCH",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    newMembershipId,
    { status: "suspended" }
  );
  assert.equal(suspendStaff.status, 200);

  // Quota test: lower maxStaffUsers on advanced to 3 -> 4th staff invite hits 403 STAFF_QUOTA_EXCEEDED
  await db.update(packages).set({ maxStaffUsers: 3 }).where(
    (await import("drizzle-orm")).eq(packages.id, "advanced")
  );
  const quotaHit = await inviteOrAssignStoreStaff(
    {
      db,
      requestUrl: "https://shop-a.com/api/store-admin/staff",
      headers: makeAuthHeaders("https://shop-a.com", ownerCookie, ownerCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { email: "fourth@shop-a.com", roleId: "product_manager" }
  );
  assert.equal(quotaHit.status, 403);
  assert.equal(quotaHit.body.code, "STAFF_QUOTA_EXCEEDED");

  // Categories list smoke check
  const cats = await listAdminCategories({
    db,
    requestUrl: "https://shop-a.com/api/store-admin/categories",
    headers: makeAuthHeaders("https://shop-a.com", ownerCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(cats.status, 200);
});
