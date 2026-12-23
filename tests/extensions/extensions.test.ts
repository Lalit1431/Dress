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
  memberships,
  sessions,
  subscriptions,
  tenants,
  tenantSettings,
  users,
} from "../../backend/src/database/schema.ts";
import { detectExtensionDependencyCycles } from "../../backend/src/extensions/registry.ts";
import type { RegisteredExtensionModule } from "../../backend/src/extensions/contracts.ts";
import { TEST_MFA_KEY, TEST_PASSWORD, buildCookieHeader, createInMemoryD1, createMemoryKv } from "../auth/fixtures.ts";
import { createMemoryR2, extractAuthCookies } from "../storefront/fixtures.ts";

async function setupExtensionsTestContext() {
  const { sqlite, d1, db } = createInMemoryD1();
  const kvStore = createMemoryKv();
  const r2Store = createMemoryR2();
  const pwHash = await hashPassword(TEST_PASSWORD);

  await db.insert(tenants).values([
    {
      id: "ten_ext_a",
      slug: "ext-shop-a",
      businessName: "Extension Shop A",
      industryType: "clothing",
      packageId: "premium",
      businessMode: "ecommerce",
      status: "active",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en", "mr"]),
    },
    {
      id: "ten_ext_b",
      slug: "ext-shop-b",
      businessName: "Extension Shop B",
      industryType: "jewellery",
      packageId: "business",
      businessMode: "catalogue_whatsapp",
      status: "active",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en"]),
    },
    {
      id: "ten_ext_susp",
      slug: "ext-shop-susp",
      businessName: "Suspended Shop",
      industryType: "clothing",
      packageId: "premium",
      businessMode: "ecommerce",
      status: "suspended",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en"]),
    },
  ]);

  await db.insert(subscriptions).values([
    {
      id: "sub_ext_a",
      tenantId: "ten_ext_a",
      packageId: "premium",
      status: "active",
      setupFeePaidInr: 9999,
      monthlyFeeInr: 600,
    },
    {
      id: "sub_ext_b",
      tenantId: "ten_ext_b",
      packageId: "business",
      status: "active",
      setupFeePaidInr: 5999,
      monthlyFeeInr: 400,
    },
    {
      id: "sub_ext_susp",
      tenantId: "ten_ext_susp",
      packageId: "premium",
      status: "suspended",
      setupFeePaidInr: 9999,
      monthlyFeeInr: 600,
    },
  ]);

  await db.insert(tenantSettings).values([
    {
      id: "ts_ext_a",
      tenantId: "ten_ext_a",
      brandJson: JSON.stringify({ tagline: "Handcrafted Fashion" }),
      contactJson: JSON.stringify({ whatsappNumber: "+91 9876543210" }),
      homepageJson: "{}",
      seoJson: "{}",
      policiesJson: "{}",
    },
    {
      id: "ts_ext_b",
      tenantId: "ten_ext_b",
      brandJson: JSON.stringify({ tagline: "Heritage Jewellery" }),
      contactJson: JSON.stringify({ whatsappNumber: "+91 9876543211" }),
      homepageJson: "{}",
      seoJson: "{}",
      policiesJson: "{}",
    },
    {
      id: "ts_ext_susp",
      tenantId: "ten_ext_susp",
      brandJson: JSON.stringify({ tagline: "Suspended" }),
      contactJson: JSON.stringify({ whatsappNumber: "+91 9876543212" }),
      homepageJson: "{}",
      seoJson: "{}",
      policiesJson: "{}",
    },
  ]);

  await db.insert(categories).values([
    {
      id: "cat_ext_a",
      tenantId: "ten_ext_a",
      slug: "sarees",
      title: "Sarees",
      subtitle: "Handloom Sarees",
      imageUrl: "",
      isActive: true,
    },
    {
      id: "cat_ext_b",
      tenantId: "ten_ext_b",
      slug: "rings",
      title: "Rings",
      subtitle: "Gold Rings",
      imageUrl: "",
      isActive: true,
    },
  ]);

  await db.insert(users).values([
    {
      id: "usr_ext_sa",
      email: "sa-ext@test.webbharari.in",
      passwordHash: pwHash,
      fullName: "Super Admin",
      isPlatformAdmin: true,
      mfaEnabled: true,
      status: "active",
    },
    {
      id: "usr_ext_owner_a",
      email: "ownera-ext@test.example",
      passwordHash: pwHash,
      fullName: "Owner A",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_ext_viewer_a",
      email: "viewera-ext@test.example",
      passwordHash: pwHash,
      fullName: "Viewer A",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_ext_owner_b",
      email: "ownerb-ext@test.example",
      passwordHash: pwHash,
      fullName: "Owner B",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_ext_owner_susp",
      email: "ownersusp-ext@test.example",
      passwordHash: pwHash,
      fullName: "Suspended Owner",
      isPlatformAdmin: false,
      status: "active",
    },
  ]);

  await db.insert(memberships).values([
    {
      id: "mem_ext_a",
      userId: "usr_ext_owner_a",
      tenantId: "ten_ext_a",
      roleId: "store_owner",
      status: "active",
    },
    {
      id: "mem_ext_viewer_a",
      userId: "usr_ext_viewer_a",
      tenantId: "ten_ext_a",
      roleId: "order_manager",
      status: "active",
    },
    {
      id: "mem_ext_b",
      userId: "usr_ext_owner_b",
      tenantId: "ten_ext_b",
      roleId: "store_owner",
      status: "active",
    },
    {
      id: "mem_ext_susp",
      userId: "usr_ext_owner_susp",
      tenantId: "ten_ext_susp",
      roleId: "store_owner",
      status: "active",
    },
  ]);

  const saToken = `sa_${generateSecureToken(24)}`;
  const saCsrf = `csrf_${generateSecureToken(16)}`;
  const suspToken = `susp_${generateSecureToken(24)}`;
  const suspCsrf = `csrf_${generateSecureToken(16)}`;
  const expiresIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await db.insert(sessions).values([
    {
      id: "sess_ext_sa",
      userId: "usr_ext_sa",
      tokenHash: await sha256Base64Url(saToken),
      csrfTokenHash: await sha256Base64Url(saCsrf),
      host: "admin.webbharari.in",
      hostKind: "platform_admin",
      activeTenantId: null,
      mfaVerified: true,
      expiresAt: expiresIso,
    },
    {
      id: "sess_ext_susp",
      userId: "usr_ext_owner_susp",
      tokenHash: await sha256Base64Url(suspToken),
      csrfTokenHash: await sha256Base64Url(suspCsrf),
      host: "store-admin.webbharari.in",
      hostKind: "store_admin",
      activeTenantId: "ten_ext_susp",
      mfaVerified: false,
      expiresAt: expiresIso,
    },
  ]);

  const env = {
    DB: d1,
    KV: kvStore.kv,
    TENANT_CACHE: kvStore.kv,
    MEDIA_BUCKET: r2Store.bucket,
    ENVIRONMENT: "test",
    PLATFORM_PRIMARY_HOSTS: "api.webbharari.in,admin.webbharari.in,store-admin.webbharari.in",
    PLATFORM_ROOT_DOMAIN: "webbharari.in",
    PUBLIC_APP_ORIGIN: "https://webbharari.in",
    APP_ENV: "test",
    AUTH_MFA_ENCRYPTION_KEY: TEST_MFA_KEY,
    MFA_ENCRYPTION_KEY: TEST_MFA_KEY,
    ALLOWED_ORIGINS: "https://admin.webbharari.in,https://store-admin.webbharari.in",
  };

  async function req(
    pathname: string,
    init: {
      method?: string;
      headers?: Record<string, string>;
      body?: unknown;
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
    if (init.body !== undefined) headers["Content-Type"] = "application/json";
    const res = await worker.fetch(
      new Request(`https://${host}${pathname}`, {
        method: init.method ?? "GET",
        headers,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      }),
      env as never,
      { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext
    );
    const data = await res.json().catch(() => ({}));
    return { status: res.status, rawRes: res, headers: res.headers, data: data as Record<string, any> };
  }

  async function loginStoreUser(email: string) {
    const res = await req("/api/auth/login", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      body: { email, password: TEST_PASSWORD, portal: "store_admin" },
    });
    assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.data)}`);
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
  const suspAuth = {
    cookie: buildCookieHeader(suspToken, suspCsrf),
    csrf: suspCsrf,
  };

  return {
    sqlite,
    db,
    env,
    req,
    loginStoreUser,
    saAuth,
    suspAuth,
    close: () => sqlite.close(),
  };
}

describe("Custom Extension Management Foundation", () => {
  it("enforces Super Admin RBAC and blocks Store Owners from registry and assignment routes", async () => {
    const ctx = await setupExtensionsTestContext();
    try {
      const ownerA = await ctx.loginStoreUser("ownera-ext@test.example");

      const unauthRes = await ctx.req("/api/super-admin/extensions");
      assert.equal(unauthRes.status, 401);

      const ownerListRes = await ctx.req("/api/super-admin/extensions", {
        cookie: ownerA.cookie,
      });
      assert.ok(ownerListRes.status === 401 || ownerListRes.status === 403);

      const ownerAssignRes = await ctx.req("/api/super-admin/tenants/ten_ext_a/extensions/custom-product-fields", {
        method: "PUT",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: { assigned: true, isEnabled: true },
      });
      assert.ok(ownerAssignRes.status === 401 || ownerAssignRes.status === 403);

      const ownerGlobalToggle = await ctx.req("/api/super-admin/extensions/custom-product-fields", {
        method: "PATCH",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: { globalStatus: "disabled" },
      });
      assert.ok(ownerGlobalToggle.status === 401 || ownerGlobalToggle.status === 403);
    } finally {
      ctx.close();
    }
  });

  it("fails closed when unassigned, disabled, globally disabled, or tenant suspended", async () => {
    const ctx = await setupExtensionsTestContext();
    try {
      const ownerA = await ctx.loginStoreUser("ownera-ext@test.example");
      const ownerSusp = ctx.suspAuth;

      // 1. Unassigned tenant -> 403 EXTENSION_NOT_ASSIGNED
      const unassignedRes = await ctx.req("/api/store-admin/extensions/custom-fields", {
        cookie: ownerA.cookie,
      });
      assert.equal(unassignedRes.status, 403);
      assert.equal(unassignedRes.data.code, "EXTENSION_NOT_ASSIGNED");

      // Public storefront reports customProductFields.enabled = false
      const pubUnassigned = await ctx.req("/api/v1/storefront/ext-shop-a/extensions");
      assert.equal(pubUnassigned.status, 200);
      assert.equal(pubUnassigned.data.customProductFields.enabled, false);

      // 2. Super Admin assigns but leaves disabled -> 403 EXTENSION_DISABLED
      const assignDisabled = await ctx.req(
        "/api/super-admin/tenants/ten_ext_a/extensions/custom-product-fields",
        {
          method: "PUT",
          cookie: ctx.saAuth.cookie,
          csrf: ctx.saAuth.csrf,
          body: { assigned: true, isEnabled: false },
        }
      );
      assert.equal(assignDisabled.status, 200);

      const disabledRes = await ctx.req("/api/store-admin/extensions/custom-fields", {
        cookie: ownerA.cookie,
      });
      assert.equal(disabledRes.status, 403);
      assert.equal(disabledRes.data.code, "EXTENSION_DISABLED");

      // 3. Super Admin enables for tenant A -> succeeds
      const assignEnabled = await ctx.req(
        "/api/super-admin/tenants/ten_ext_a/extensions/custom-product-fields",
        {
          method: "PUT",
          cookie: ctx.saAuth.cookie,
          csrf: ctx.saAuth.csrf,
          body: { assigned: true, isEnabled: true },
        }
      );
      assert.equal(assignEnabled.status, 200);

      const enabledRes = await ctx.req("/api/store-admin/extensions/custom-fields", {
        cookie: ownerA.cookie,
      });
      assert.equal(enabledRes.status, 200);

      // 4. Super Admin disables globally -> blocks assigned & enabled tenant
      const globalDisable = await ctx.req("/api/super-admin/extensions/custom-product-fields", {
        method: "PATCH",
        cookie: ctx.saAuth.cookie,
        csrf: ctx.saAuth.csrf,
        body: { globalStatus: "disabled" },
      });
      assert.equal(globalDisable.status, 200);

      const globallyBlocked = await ctx.req("/api/store-admin/extensions/custom-fields", {
        cookie: ownerA.cookie,
      });
      assert.equal(globallyBlocked.status, 403);
      assert.equal(globallyBlocked.data.code, "EXTENSION_NOT_AVAILABLE");

      // Restore global active
      await ctx.req("/api/super-admin/extensions/custom-product-fields", {
        method: "PATCH",
        cookie: ctx.saAuth.cookie,
        csrf: ctx.saAuth.csrf,
        body: { globalStatus: "active" },
      });

      // 5. Suspended tenant blocked even if assigned
      await ctx.req("/api/super-admin/tenants/ten_ext_susp/extensions/custom-product-fields", {
        method: "PUT",
        cookie: ctx.saAuth.cookie,
        csrf: ctx.saAuth.csrf,
        body: { assigned: true, isEnabled: true },
      });
      const suspAdmin = await ctx.req("/api/store-admin/extensions/custom-fields", {
        cookie: ownerSusp.cookie,
      });
      assert.ok(suspAdmin.status === 401 || suspAdmin.status === 403);
      const suspPub = await ctx.req("/api/v1/storefront/ext-shop-susp/extensions");
      assert.ok(suspPub.status === 403 || suspPub.status === 404);

      // 6. Audit logs captured all lifecycle events
      const auditRes = await ctx.req("/api/super-admin/extensions/custom-product-fields/audit", {
        cookie: ctx.saAuth.cookie,
      });
      assert.equal(auditRes.status, 200);
      assert.ok(Array.isArray(auditRes.data.items) && auditRes.data.items.length >= 4);
    } finally {
      ctx.close();
    }
  });

  it("rejects dependency cycles, missing dependencies, and invalid extension configs", async () => {
    const modA: RegisteredExtensionModule = {
      manifest: {
        key: "ext-a",
        name: "Ext A",
        description: "A",
        version: "1.0.0",
        category: "catalogue",
        requiredPermissions: ["products:read"],
        requiredFeatures: [],
        dependencies: ["ext-b"],
        configSchemaVersion: 1,
        supportedCapabilities: [],
        storeAdminNav: null,
        publicCapabilities: [],
      },
      validateConfig: () => ({ ok: true, normalizedConfig: {}, errors: [] }),
    };
    const modB: RegisteredExtensionModule = {
      ...modA,
      manifest: {
        ...modA.manifest,
        key: "ext-b",
        dependencies: ["ext-a"],
      },
    };
    const cycleRes = detectExtensionDependencyCycles([modA, modB]);
    assert.equal(cycleRes.ok, false);

    const modMissing: RegisteredExtensionModule = {
      ...modA,
      manifest: {
        ...modA.manifest,
        key: "ext-c",
        dependencies: ["nonexistent-dep"],
      },
    };
    const missingRes = detectExtensionDependencyCycles([modMissing]);
    assert.equal(missingRes.ok, false);

    const ctx = await setupExtensionsTestContext();
    try {
      const badConfigRes = await ctx.req(
        "/api/super-admin/tenants/ten_ext_a/extensions/custom-product-fields",
        {
          method: "PUT",
          cookie: ctx.saAuth.cookie,
          csrf: ctx.saAuth.csrf,
          body: {
            assigned: true,
            isEnabled: true,
            config: { maxFieldsPerProduct: 99999 },
          },
        }
      );
      assert.equal(badConfigRes.status, 400, JSON.stringify(badConfigRes.data));
    } finally {
      ctx.close();
    }
  });

  it("enforces field validation, XSS/reserved-key protection, tenant isolation, private fields, cf.* filtering, and disable/re-enable preservation", async () => {
    const ctx = await setupExtensionsTestContext();
    try {
      const ownerA = await ctx.loginStoreUser("ownera-ext@test.example");
      const viewerA = await ctx.loginStoreUser("viewera-ext@test.example");
      const ownerB = await ctx.loginStoreUser("ownerb-ext@test.example");

      // Enable extension for both A and B
      for (const tid of ["ten_ext_a", "ten_ext_b"]) {
        const res = await ctx.req(
          `/api/super-admin/tenants/${tid}/extensions/custom-product-fields`,
          {
            method: "PUT",
            cookie: ctx.saAuth.cookie,
            csrf: ctx.saAuth.csrf,
            body: { assigned: true, isEnabled: true },
          }
        );
        assert.equal(res.status, 200);
      }

      // Viewer role cannot create custom field definitions
      const viewerCreate = await ctx.req("/api/store-admin/extensions/custom-fields", {
        method: "POST",
        cookie: viewerA.cookie,
        csrf: viewerA.csrf,
        body: {
          fieldKey: "viewer_try",
          label: "Viewer Try",
          fieldType: "short_text",
        },
      });
      assert.equal(viewerCreate.status, 403);

      // Reserved key rejected
      const reservedRes = await ctx.req("/api/store-admin/extensions/custom-fields", {
        method: "POST",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: {
          fieldKey: "sku",
          label: "SKU Override",
          fieldType: "short_text",
        },
      });
      assert.equal(reservedRes.status, 400);

      // XSS label rejected
      const xssDefRes = await ctx.req("/api/store-admin/extensions/custom-fields", {
        method: "POST",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: {
          fieldKey: "xss_test",
          label: "<script>alert(1)</script>",
          fieldType: "short_text",
        },
      });
      assert.equal(xssDefRes.status, 400);

      // Create valid public filterable single_select field + private internal note field
      const defPublicRes = await ctx.req("/api/store-admin/extensions/custom-fields", {
        method: "POST",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: {
          fieldKey: "fabric_origin",
          label: "Fabric Origin",
          fieldType: "single_select",
          options: ["Banaras", "Kanchipuram"],
          isPublic: true,
          isFilterable: true,
          isActive: true,
        },
      });
      assert.equal(defPublicRes.status, 201);
      const publicFieldId = defPublicRes.data.item.id as string;

      const defPrivateRes = await ctx.req("/api/store-admin/extensions/custom-fields", {
        method: "POST",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: {
          fieldKey: "supplier_cost_note",
          label: "Supplier Note",
          fieldType: "short_text",
          isPublic: false,
          isFilterable: false,
          isActive: true,
        },
      });
      assert.equal(defPrivateRes.status, 201);

      // Cross-tenant isolation: Owner B cannot modify or delete Owner A's custom field definition
      const crossPatch = await ctx.req(
        `/api/store-admin/extensions/custom-fields/${publicFieldId}`,
        {
          method: "PATCH",
          cookie: ownerB.cookie,
          csrf: ownerB.csrf,
          body: { label: "Hacked" },
        }
      );
      assert.equal(crossPatch.status, 404);

      const crossDelete = await ctx.req(
        `/api/store-admin/extensions/custom-fields/${publicFieldId}`,
        {
          method: "DELETE",
          cookie: ownerB.cookie,
          csrf: ownerB.csrf,
        }
      );
      assert.equal(crossDelete.status, 404);

      // Oversized & XSS product custom field value rejected
      const badProdVal = await ctx.req("/api/store-admin/products", {
        method: "POST",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: {
          categoryId: "cat_ext_a",
          code: "EXT-BAD-1",
          slug: "ext-bad-1",
          name: "Bad Product",
          priceInr: 1500,
          customFields: {
            fabric_origin: "Banaras",
            supplier_cost_note: "x".repeat(250),
          },
        },
      });
      assert.equal(badProdVal.status, 400);

      // Create two valid products with custom field values
      const prod1Res = await ctx.req("/api/store-admin/products", {
        method: "POST",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: {
          categoryId: "cat_ext_a",
          code: "EXT-BN-1",
          slug: "ext-bn-1",
          name: "Banarasi Silk Saree",
          priceInr: 4500,
          isActive: true,
          customFields: {
            fabric_origin: "Banaras",
            supplier_cost_note: "Internal Weaver Lot #44",
          },
        },
      });
      assert.equal(prod1Res.status, 201);

      const prod2Res = await ctx.req("/api/store-admin/products", {
        method: "POST",
        cookie: ownerA.cookie,
        csrf: ownerA.csrf,
        body: {
          categoryId: "cat_ext_a",
          code: "EXT-KC-1",
          slug: "ext-kc-1",
          name: "Kanchipuram Silk Saree",
          priceInr: 6500,
          isActive: true,
          customFields: {
            fabric_origin: "Kanchipuram",
          },
        },
      });
      assert.equal(prod2Res.status, 201);

      // Public storefront PDP exposes public field, NEVER private field
      const pdpRes = await ctx.req("/api/v1/storefront/ext-shop-a/products/ext-bn-1");
      assert.equal(pdpRes.status, 200);
      const pdpFields = pdpRes.data.product.publicCustomFields as Array<{ fieldKey: string; value: string }>;
      assert.equal(pdpFields.length, 1);
      assert.equal(pdpFields[0].fieldKey, "fabric_origin");
      assert.equal(pdpFields[0].value, "Banaras");
      assert.equal(
        pdpFields.some((f) => f.fieldKey === "supplier_cost_note"),
        false
      );

      // Public cf.<fieldKey> filtering
      const filteredRes = await ctx.req(
        "/api/v1/storefront/ext-shop-a/products?cf.fabric_origin=Banaras"
      );
      assert.equal(filteredRes.status, 200);
      assert.equal(filteredRes.data.items.length, 1);
      assert.equal(filteredRes.data.items[0].slug, "ext-bn-1");

      // Private field filter rejected
      const privateFilterRes = await ctx.req(
        "/api/v1/storefront/ext-shop-a/products?cf.supplier_cost_note=Lot"
      );
      assert.equal(privateFilterRes.status, 400);

      // Batch ids= + cf.* rejected
      const batchCfRes = await ctx.req(
        `/api/v1/storefront/ext-shop-a/products?ids=${pdpRes.data.product.id}&cf.fabric_origin=Banaras`
      );
      assert.equal(batchCfRes.status, 400);

      // Disable extension -> publicCustomFields hidden, data preserved in D1 -> re-enable restores
      await ctx.req("/api/super-admin/tenants/ten_ext_a/extensions/custom-product-fields", {
        method: "PUT",
        cookie: ctx.saAuth.cookie,
        csrf: ctx.saAuth.csrf,
        body: { assigned: true, isEnabled: false },
      });
      const pdpDisabled = await ctx.req("/api/v1/storefront/ext-shop-a/products/ext-bn-1");
      assert.equal(pdpDisabled.status, 200);
      assert.equal((pdpDisabled.data.product.publicCustomFields ?? []).length, 0);

      await ctx.req("/api/super-admin/tenants/ten_ext_a/extensions/custom-product-fields", {
        method: "PUT",
        cookie: ctx.saAuth.cookie,
        csrf: ctx.saAuth.csrf,
        body: { assigned: true, isEnabled: true },
      });
      const pdpReenabled = await ctx.req("/api/v1/storefront/ext-shop-a/products/ext-bn-1");
      assert.equal(pdpReenabled.status, 200);
      assert.equal(pdpReenabled.data.product.publicCustomFields.length, 1);
      assert.equal(pdpReenabled.data.product.publicCustomFields[0].value, "Banaras");
    } finally {
      ctx.close();
    }
  });
});
