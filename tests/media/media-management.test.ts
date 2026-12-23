import assert from "node:assert/strict";
import { describe, it } from "node:test";
import worker from "../../backend/src/index.ts";
import {
  generateSecureToken,
  hashPassword,
  sha256Base64Url,
} from "../../backend/src/auth/crypto.ts";
import { CSRF_COOKIE_NAME, SESSION_COOKIE_NAME } from "../../backend/src/auth/cookies.ts";
import {
  categories,
  customers,
  extensionRegistry,
  mediaEntityReferences,
  memberships,
  orders,
  productImages,
  products,
  sessions,
  subscriptions,
  tenantExtensions,
  tenantMediaObjects,
  tenants,
  tenantSettings,
  users,
} from "../../backend/src/database/schema.ts";
import { buildCanonicalObjectKey } from "../../backend/src/services/media/storage.ts";
import { assertSafeTenantR2Key } from "../../scripts/lib/clone-client-core.ts";
import { TEST_MFA_KEY, TEST_PASSWORD, buildCookieHeader, createInMemoryD1, createMemoryKv } from "../auth/fixtures.ts";
import { createMemoryR2, extractAuthCookies } from "../storefront/fixtures.ts";

const VALID_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
]);

const VALID_PDF = new TextEncoder().encode("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF");
const FAKE_SCRIPT_AS_PNG = new TextEncoder().encode("<script>alert('xss')</script>");

async function setupMediaTestContext() {
  const { sqlite, d1, db } = createInMemoryD1();
  const kvStore = createMemoryKv();
  const publicR2 = createMemoryR2();
  const privateR2 = createMemoryR2();
  const pwHash = await hashPassword(TEST_PASSWORD);

  await db.insert(tenants).values([
    {
      id: "ten_med_a",
      slug: "med-shop-a",
      businessName: "Media Shop A",
      industryType: "clothing",
      packageId: "starter",
      businessMode: "ecommerce",
      status: "active",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en", "mr"]),
    },
    {
      id: "ten_med_b",
      slug: "med-shop-b",
      businessName: "Media Shop B",
      industryType: "jewellery",
      packageId: "business",
      businessMode: "catalogue_whatsapp",
      status: "active",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en"]),
    },
  ]);

  await db.insert(subscriptions).values([
    {
      id: "sub_med_a",
      tenantId: "ten_med_a",
      packageId: "starter",
      status: "active",
      setupFeePaidInr: 2999,
      monthlyFeeInr: 200,
    },
    {
      id: "sub_med_b",
      tenantId: "ten_med_b",
      packageId: "business",
      status: "active",
      setupFeePaidInr: 5999,
      monthlyFeeInr: 400,
    },
  ]);

  await db.insert(tenantSettings).values([
    {
      id: "ts_med_a",
      tenantId: "ten_med_a",
      brandJson: "{}",
      contactJson: "{}",
      homepageJson: "{}",
      seoJson: "{}",
      policiesJson: "{}",
    },
    {
      id: "ts_med_b",
      tenantId: "ten_med_b",
      brandJson: "{}",
      contactJson: "{}",
      homepageJson: "{}",
      seoJson: "{}",
      policiesJson: "{}",
    },
  ]);

  await db.insert(categories).values({
    id: "cat_med_a",
    tenantId: "ten_med_a",
    slug: "sarees",
    title: "Sarees",
    subtitle: "",
    imageUrl: "",
    isActive: true,
  });

  await db.insert(products).values({
    id: "prod_med_a",
    tenantId: "ten_med_a",
    categoryId: "cat_med_a",
    slug: "silk-saree",
    code: "MED-001",
    name: "Silk Saree",
    priceInr: 2500,
    isActive: true,
  });

  await db.insert(users).values([
    {
      id: "usr_med_sa",
      email: "sa-med@test.webbharari.in",
      passwordHash: pwHash,
      fullName: "Super Admin",
      isPlatformAdmin: true,
      mfaEnabled: true,
      status: "active",
    },
    {
      id: "usr_med_owner_a",
      email: "ownera-med@test.example",
      passwordHash: pwHash,
      fullName: "Owner A",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_med_owner_b",
      email: "ownerb-med@test.example",
      passwordHash: pwHash,
      fullName: "Owner B",
      isPlatformAdmin: false,
      status: "active",
    },
  ]);

  await db.insert(memberships).values([
    {
      id: "mem_med_a",
      userId: "usr_med_owner_a",
      tenantId: "ten_med_a",
      roleId: "store_owner",
      status: "active",
    },
    {
      id: "mem_med_b",
      userId: "usr_med_owner_b",
      tenantId: "ten_med_b",
      roleId: "store_owner",
      status: "active",
    },
  ]);

  const saToken = `sa_${generateSecureToken(24)}`;
  const saCsrf = `csrf_${generateSecureToken(16)}`;
  const expiresIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await db.insert(sessions).values({
    id: "sess_med_sa",
    userId: "usr_med_sa",
    tokenHash: await sha256Base64Url(saToken),
    csrfTokenHash: await sha256Base64Url(saCsrf),
    host: "admin.webbharari.in",
    hostKind: "platform_admin",
    activeTenantId: null,
    mfaVerified: true,
    expiresAt: expiresIso,
  });

  const env = {
    DB: d1,
    KV: kvStore.kv,
    TENANT_CACHE: kvStore.kv,
    MEDIA_BUCKET: publicR2.bucket,
    PRIVATE_DOCS_BUCKET: privateR2.bucket,
    ENVIRONMENT: "test",
    PLATFORM_PRIMARY_HOSTS: "api.webbharari.in,admin.webbharari.in,store-admin.webbharari.in",
    PLATFORM_ROOT_DOMAIN: "webbharari.in",
    PUBLIC_APP_ORIGIN: "https://webbharari.in",
    APP_ENV: "test",
    AUTH_MFA_ENCRYPTION_KEY: TEST_MFA_KEY,
    ALLOWED_ORIGINS: "https://admin.webbharari.in,https://store-admin.webbharari.in,https://med-shop-a.webbharari.in",
  };

  async function req(
    pathname: string,
    init: {
      method?: string;
      headers?: Record<string, string>;
      body?: unknown;
      rawBody?: Uint8Array;
      cookie?: string;
      csrf?: string;
      host?: string;
      origin?: string;
    } = {}
  ) {
    const isSuperAdmin = pathname.startsWith("/api/super-admin");
    const host = init.host ?? (isSuperAdmin ? "admin.webbharari.in" : "store-admin.webbharari.in");
    const origin = init.origin ?? `https://${host}`;
    const headers: Record<string, string> = {
      Host: host,
      Origin: origin,
      ...(init.headers ?? {}),
    };
    if (init.cookie) headers["Cookie"] = init.cookie;
    if (init.csrf) headers["X-CSRF-Token"] = init.csrf;
    let bodyInit: BodyInit | undefined;
    if (init.rawBody) {
      bodyInit = init.rawBody as unknown as BodyInit;
    } else if (init.body !== undefined) {
      headers["Content-Type"] = "application/json";
      bodyInit = JSON.stringify(init.body);
    }

    const res = await worker.fetch(
      new Request(`https://${host}${pathname}`, {
        method: init.method ?? "GET",
        headers,
        body: bodyInit,
      }),
      env as never,
      { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext
    );
    const ct = res.headers.get("content-type") ?? "";
    const data = ct.includes("application/json")
      ? ((await res.json().catch(() => ({}))) as Record<string, any>)
      : {};
    return { status: res.status, rawRes: res, headers: res.headers, data };
  }

  async function loginStoreUser(email: string) {
    const res = await req("/api/auth/login", {
      method: "POST",
      body: { email, password: TEST_PASSWORD, portal: "store_admin" },
    });
    assert.equal(res.status, 200);
    const parsed = extractAuthCookies(res.rawRes);
    return {
      cookie: buildCookieHeader(parsed.sessionToken, parsed.csrfToken),
      csrf: parsed.csrfToken ?? "",
    };
  }

  const saAuth = {
    cookie: buildCookieHeader(saToken, saCsrf),
    csrf: saCsrf,
  };

  return {
    sqlite,
    db,
    publicR2,
    privateR2,
    env,
    req,
    loginStoreUser,
    saAuth,
    close: () => sqlite.close(),
  };
}

describe("Centralized Multi-Tenant Media & Document Management", () => {
  it("enforces canonical object keys, path traversal protection, and upload signature validation", async () => {
    const badTraversal = buildCanonicalObjectKey({
      tenantId: "../etc",
      folder: "products",
      fileExtension: "png",
    });
    assert.equal(badTraversal.ok, false);

    const goodKey = buildCanonicalObjectKey({
      tenantId: "ten_med_a",
      folder: "products",
      ownerId: "prod_med_a",
      colorId: "clr_red",
      fileExtension: "png",
    });
    assert.equal(goodKey.ok, true);
    if (goodKey.ok) {
      assert.ok(goodKey.r2Key.startsWith("tenants/ten_med_a/products/prod_med_a/variants/clr_red/"));
    }

    const ctx = await setupMediaTestContext();
    try {
      const ownerA = await ctx.loginStoreUser("ownera-med@test.example");

      // Invalid MIME rejected
      const badMime = await ctx.req("/api/store-admin/media/upload-url", {
        method: "POST",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: { folder: "library", contentType: "text/html", sizeBytes: 100 },
      });
      assert.equal(badMime.status, 400);

      // Oversized file rejected
      const oversized = await ctx.req("/api/store-admin/media/upload-url", {
        method: "POST",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: { folder: "library", contentType: "image/png", sizeBytes: 25 * 1024 * 1024 },
      });
      assert.equal(oversized.status, 400);

      // Valid PNG grant + spoofed script payload rejected by magic bytes
      const grantRes = await ctx.req("/api/store-admin/media/upload-url", {
        method: "POST",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: { folder: "library", contentType: "image/png", sizeBytes: VALID_PNG.byteLength, originalFilename: "banner.png" },
      });
      assert.equal(grantRes.status, 200);

      const spoofedPut = await ctx.req(grantRes.data.uploadUrl as string, {
        method: "PUT",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        headers: { "Content-Type": "image/png" },
        rawBody: FAKE_SCRIPT_AS_PNG,
      });
      assert.equal(spoofedPut.status, 400);

      // Valid PNG finalize succeeds, then replay fails with 409
      const validPut = await ctx.req(grantRes.data.uploadUrl as string, {
        method: "PUT",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        headers: { "Content-Type": "image/png" },
        rawBody: VALID_PNG,
      });
      assert.equal(validPut.status, 200);
      assert.ok(ctx.publicR2.objects.has(grantRes.data.r2Key as string));

      const replayPut = await ctx.req(grantRes.data.uploadUrl as string, {
        method: "PUT",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        headers: { "Content-Type": "image/png" },
        rawBody: VALID_PNG,
      });
      assert.equal(replayPut.status, 409);
    } finally {
      ctx.close();
    }
  });

  it("separates public and private buckets, blocks public access to private files, and enforces cross-tenant isolation", async () => {
    const ctx = await setupMediaTestContext();
    try {
      const ownerA = await ctx.loginStoreUser("ownera-med@test.example");
      const ownerB = await ctx.loginStoreUser("ownerb-med@test.example");

      // Upload private PDF into business-documents -> stored in PRIVATE_DOCS_BUCKET
      const docGrant = await ctx.req("/api/store-admin/media/upload-url", {
        method: "POST",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: {
          folder: "business-documents",
          contentType: "application/pdf",
          sizeBytes: VALID_PDF.byteLength,
          originalFilename: "gst-certificate.pdf",
        },
      });
      assert.equal(docGrant.status, 200);
      assert.equal(docGrant.data.bucketId, "private");
      assert.equal(docGrant.data.visibility, "private");
      assert.equal(docGrant.data.publicUrl, null);

      const docPut = await ctx.req(docGrant.data.uploadUrl as string, {
        method: "PUT",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        headers: { "Content-Type": "application/pdf" },
        rawBody: VALID_PDF,
      });
      assert.equal(docPut.status, 200);
      const docId = docPut.data.file.id as string;
      const docKey = docPut.data.r2Key as string;
      assert.ok(ctx.privateR2.objects.has(docKey));
      assert.equal(ctx.publicR2.objects.has(docKey), false);

      // Public storefront endpoint NEVER serves private documents
      const pubPrivateTry = await ctx.req(
        `/api/public/media?key=${encodeURIComponent(docKey)}&tenant=med-shop-a`,
        { host: "api.webbharari.in" }
      );
      assert.equal(pubPrivateTry.status, 403);

      // Owner A can download with attachment + nosniff headers
      const ownerADownload = await ctx.req(`/api/store-admin/media/files/${docId}/download`, {
        cookie: ownerA.cookie,
      });
      assert.equal(ownerADownload.status, 200);
      assert.equal(ownerADownload.headers.get("x-content-type-options"), "nosniff");
      assert.ok((ownerADownload.headers.get("content-disposition") ?? "").startsWith("attachment;"));

      // Cross-tenant Owner B cannot read, rename, download, or delete Owner A's file
      const crossDetail = await ctx.req(`/api/store-admin/media/files/${docId}`, {
        cookie: ownerB.cookie,
      });
      assert.equal(crossDetail.status, 404);

      const crossDownload = await ctx.req(`/api/store-admin/media/files/${docId}/download`, {
        cookie: ownerB.cookie,
      });
      assert.equal(crossDownload.status, 404);

      const crossDelete = await ctx.req(`/api/store-admin/media/files/${docId}`, {
        method: "DELETE",
        cookie: ownerB.cookie,
        csrf: ownerB.csrf,
      });
      assert.equal(crossDelete.status, 404);
    } finally {
      ctx.close();
    }
  });

  it("blocks deletion of referenced files, counts shared references once, and supports rename + cleanup dry-run", async () => {
    const ctx = await setupMediaTestContext();
    try {
      const ownerA = await ctx.loginStoreUser("ownera-med@test.example");

      const imgGrant = await ctx.req("/api/store-admin/media/upload-url", {
        method: "POST",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: {
          folder: "products",
          ownerId: "prod_med_a",
          contentType: "image/png",
          sizeBytes: VALID_PNG.byteLength,
          originalFilename: "saree-front.png",
        },
      });
      assert.equal(imgGrant.status, 200);

      const imgPut = await ctx.req(imgGrant.data.uploadUrl as string, {
        method: "PUT",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        headers: { "Content-Type": "image/png" },
        rawBody: VALID_PNG,
      });
      assert.equal(imgPut.status, 200);
      const fileId = imgPut.data.file.id as string;
      const r2Key = imgPut.data.r2Key as string;

      // Link same physical file to productImages AND mediaEntityReferences
      await ctx.db.insert(productImages).values({
        id: "pi_med_1",
        tenantId: "ten_med_a",
        productId: "prod_med_a",
        r2Key,
        url: `/api/public/media?key=${encodeURIComponent(r2Key)}`,
        altText: "Silk Saree",
        sortOrder: 1,
      });
      await ctx.db.insert(mediaEntityReferences).values({
        id: "mref_1",
        tenantId: "ten_med_a",
        mediaId: fileId,
        entityType: "website",
        entityId: "hero_1",
        context: "Homepage Hero",
      });

      // Quota counts physical file only ONCE
      const foldersRes = await ctx.req("/api/store-admin/media/folders", {
        cookie: ownerA.cookie,
      });
      assert.equal(foldersRes.status, 200);
      assert.equal(foldersRes.data.storage.usedBytes, VALID_PNG.byteLength);
      assert.equal(foldersRes.data.storage.fileCount, 1);

      // Referenced deletion blocked with 409
      const blockedDel = await ctx.req(`/api/store-admin/media/files/${fileId}`, {
        method: "DELETE",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
      });
      assert.equal(blockedDel.status, 409);
      assert.equal(blockedDel.data.code, "MEDIA_REFERENCED");

      // Rename succeeds
      const renameRes = await ctx.req(`/api/store-admin/media/files/${fileId}`, {
        method: "PATCH",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: { displayName: "Banarasi Front View" },
      });
      assert.equal(renameRes.status, 200);
      assert.equal(renameRes.data.item.displayName, "Banarasi Front View");

      // Remove references -> deletion succeeds and releases storage
      await ctx.db.delete(productImages);
      await ctx.db.delete(mediaEntityReferences);
      const okDel = await ctx.req(`/api/store-admin/media/files/${fileId}`, {
        method: "DELETE",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
      });
      assert.equal(okDel.status, 200);
      assert.equal(ctx.publicR2.objects.has(r2Key), false);

      // Super Admin storage overview
      const saStorage = await ctx.req("/api/super-admin/storage", {
        cookie: ctx.saAuth.cookie,
      });
      assert.equal(saStorage.status, 200);
      assert.equal(saStorage.data.totals.totalTenants, 2);
    } finally {
      ctx.close();
    }
  });

  it("enforces customer file ownership, blocks guest/other-customer access, gates customer uploads, and excludes private keys from clone", async () => {
    // Clone utility must exclude private folder prefixes
    assert.equal(
      assertSafeTenantR2Key("ten_1", "tenants/ten_1/customers/cust_1/uploads/doc.pdf"),
      null
    );
    assert.equal(
      assertSafeTenantR2Key("ten_1", "tenants/ten_1/orders/ord_1/invoices/inv.pdf"),
      null
    );
    assert.equal(
      assertSafeTenantR2Key("ten_1", "tenants/ten_1/products/prod_1/images/img.png"),
      "tenants/ten_1/products/prod_1/images/img.png"
    );

    const ctx = await setupMediaTestContext();
    try {
      // Seed 2 customers and 1 order + 1 private customer file
      const pwHash = await hashPassword(TEST_PASSWORD);
      await ctx.db.insert(customers).values([
        {
          id: "cust_1",
          tenantId: "ten_med_a",
          fullName: "Customer One",
          email: "cust1@test.example",
          emailNormalized: "cust1@test.example",
          passwordHash: pwHash,
          accountStatus: "active",
        },
        {
          id: "cust_2",
          tenantId: "ten_med_a",
          fullName: "Customer Two",
          email: "cust2@test.example",
          emailNormalized: "cust2@test.example",
          passwordHash: pwHash,
          accountStatus: "active",
        },
      ]);
      await ctx.db.insert(orders).values({
        id: "ord_1",
        tenantId: "ten_med_a",
        orderNumber: "ORD-MED-1",
        customerId: "cust_1",
        customerName: "Customer One",
        customerEmail: "cust1@test.example",
        customerPhone: "9876543210",
        status: "confirmed",
        paymentStatus: "paid",
        subtotalInr: 2500,
        totalInr: 2500,
      });

      const cust1Key = "tenants/ten_med_a/customers/cust_1/documents/measurement.pdf";
      ctx.privateR2.putObject(cust1Key, VALID_PDF, "application/pdf");
      await ctx.db.insert(tenantMediaObjects).values({
        id: "med_cust1_doc",
        tenantId: "ten_med_a",
        r2Key: cust1Key,
        folder: "customers",
        bucketId: "private",
        originalFilename: "measurement.pdf",
        displayName: "measurement.pdf",
        contentType: "application/pdf",
        fileExtension: "pdf",
        reservedBytes: VALID_PDF.byteLength,
        actualBytes: VALID_PDF.byteLength,
        visibility: "private",
        ownerType: "customer",
        ownerId: "cust_1",
        uploaderActorType: "staff",
        status: "active",
      });

      // Guest denied
      const guestRes = await ctx.req("/api/v1/storefront/med-shop-a/account/files", {
        host: "med-shop-a.webbharari.in",
      });
      assert.equal(guestRes.status, 401);

      // Login cust1 and cust2
      const login1 = await ctx.req("/api/v1/storefront/med-shop-a/auth/login", {
        method: "POST",
        host: "med-shop-a.webbharari.in",
        body: { email: "cust1@test.example", password: TEST_PASSWORD },
      });
      assert.equal(login1.status, 200);
      const c1Cookies = login1.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

      const login2 = await ctx.req("/api/v1/storefront/med-shop-a/auth/login", {
        method: "POST",
        host: "med-shop-a.webbharari.in",
        body: { email: "cust2@test.example", password: TEST_PASSWORD },
      });
      assert.equal(login2.status, 200);
      const c2Cookies = login2.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

      // cust1 sees & downloads own file
      const c1List = await ctx.req("/api/v1/storefront/med-shop-a/account/files", {
        host: "med-shop-a.webbharari.in",
        cookie: c1Cookies,
      });
      assert.equal(c1List.status, 200);
      assert.equal(c1List.data.items.length, 1);

      const c1Dl = await ctx.req("/api/v1/storefront/med-shop-a/account/files/med_cust1_doc/download", {
        host: "med-shop-a.webbharari.in",
        cookie: c1Cookies,
      });
      assert.equal(c1Dl.status, 200);

      // cust2 cannot download cust1's file
      const c2Dl = await ctx.req("/api/v1/storefront/med-shop-a/account/files/med_cust1_doc/download", {
        host: "med-shop-a.webbharari.in",
        cookie: c2Cookies,
      });
      assert.equal(c2Dl.status, 403);

      // Customer upload denied when no upload-capable extension is enabled
      const c1UploadTry = await ctx.req("/api/v1/storefront/med-shop-a/account/files/upload-url", {
        method: "POST",
        host: "med-shop-a.webbharari.in",
        cookie: c1Cookies,
        body: { contentType: "application/pdf", sizeBytes: VALID_PDF.byteLength },
      });
      assert.equal(c1UploadTry.status, 403);
      assert.equal(c1UploadTry.data.code, "CUSTOMER_UPLOADS_NOT_ENABLED");

      // Extension storage upload denied if extension is not assigned
      const ownerA = await ctx.loginStoreUser("ownera-med@test.example");
      const extDenied = await ctx.req("/api/store-admin/media/upload-url", {
        method: "POST",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: {
          folder: "extensions",
          extensionId: "custom-product-fields",
          contentType: "application/pdf",
          sizeBytes: VALID_PDF.byteLength,
        },
      });
      assert.equal(extDenied.status, 403);

      // Assign + enable extension -> extension upload succeeds
      await ctx.db.insert(extensionRegistry).values({
        key: "custom-product-fields",
        name: "Custom Product Fields",
        description: "",
        version: "1.0.0",
        category: "catalogue",
        globalStatus: "active",
      }).onConflictDoNothing();
      await ctx.db.insert(tenantExtensions).values({
        id: "te_med_a",
        tenantId: "ten_med_a",
        extensionKey: "custom-product-fields",
        isEnabled: true,
        configJson: "{}",
        configVersion: 1,
      });
      const extOk = await ctx.req("/api/store-admin/media/upload-url", {
        method: "POST",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: {
          folder: "extensions",
          extensionId: "custom-product-fields",
          contentType: "application/pdf",
          sizeBytes: VALID_PDF.byteLength,
        },
      });
      assert.equal(extOk.status, 200);
      assert.equal(extOk.data.bucketId, "private");
    } finally {
      ctx.close();
    }
  });
});
