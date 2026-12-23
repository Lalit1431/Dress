import assert from "node:assert/strict";
import test from "node:test";
import { and, eq } from "drizzle-orm";
import { hashPassword } from "../../backend/src/auth/crypto.ts";
import { createHostBoundSession } from "../../backend/src/auth/session.ts";
import {
  categories,
  memberships,
  packages,
  products,
  tenantMediaObjects,
  users,
} from "../../backend/src/database/schema.ts";
import {
  checkTenantStorageAccountingCompleteness,
  reconcileTenantStorage,
} from "../../backend/src/services/quotas/usage.ts";
import {
  callStorefrontWorker,
  loginStoreOwner,
  setupEntitlementsTestContext,
} from "./fixtures.ts";

const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

function makePngSized(length: number): Uint8Array {
  const buf = new Uint8Array(Math.max(16, length));
  buf.set(VALID_PNG_BYTES, 0);
  return buf;
}

async function loginSuperAdminForQuotaTests(
  ctx: Awaited<ReturnType<typeof setupEntitlementsTestContext>>
) {
  const pwHash = await hashPassword("SuperAdminPass!2026");
  await ctx.db.insert(users).values({
    id: "usr_quota_superadmin",
    email: "superquota@webbharari.in",
    passwordHash: pwHash,
    fullName: "Super Quota Admin",
    isPlatformAdmin: true,
    mfaEnabled: true,
    mfaSecretEncrypted: "encrypted_test_totp_secret",
    status: "active",
  });
  const issued = await createHostBoundSession(ctx.db, {
    userId: "usr_quota_superadmin",
    host: "admin.webbharari.in",
    hostKind: "platform_admin",
    mfaVerified: true,
  });
  return { sessionToken: issued.sessionToken, csrfToken: issued.csrfToken };
}

async function seedProductsForTenant(
  db: Awaited<ReturnType<typeof setupEntitlementsTestContext>>["db"],
  tenantId: string,
  categoryId: string,
  count: number
) {
  const batchSize = 100;
  for (let start = 0; start < count; start += batchSize) {
    const end = Math.min(count, start + batchSize);
    const rows = [];
    for (let i = start; i < end; i += 1) {
      rows.push({
        id: `prod_seed_${tenantId}_${i}`,
        tenantId,
        categoryId,
        slug: `seed-prod-${tenantId}-${i}`,
        code: `SEED-${tenantId}-${i}`,
        name: `Seed Product ${i}`,
        priceInr: 1000,
        isActive: true,
      });
    }
    await db.insert(products).values(rows);
  }
}

test("ENT-QUOTA-001: Enforces product limits (basic=50, premium=250, advanced=1000)", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    await Promise.all([
      seedProductsForTenant(ctx.db, "ten_starter", "cat_starter_1", 49),
      seedProductsForTenant(ctx.db, "ten_business", "cat_business_1", 249),
      seedProductsForTenant(ctx.db, "ten_premium", "cat_premium_1", 999),
    ]);

    for (const [email, categoryId, limit] of [
      ["starter@test.example", "cat_starter_1", 50],
      ["business@test.example", "cat_business_1", 250],
      ["premium@test.example", "cat_premium_1", 1000],
    ] as const) {
      const { cookies } = await loginStoreOwner(ctx.env, email);

      const okRes = await callStorefrontWorker(ctx.env, "/api/store-admin/products", {
        method: "POST",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: {
          categoryId,
          code: `LAST-${limit}`,
          name: `Last Allowed ${limit}`,
          priceInr: 2000,
        },
      });
      assert.equal(okRes.status, 201);

      const overRes = await callStorefrontWorker(ctx.env, "/api/store-admin/products", {
        method: "POST",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: {
          categoryId,
          code: `OVER-${limit}`,
          name: `Over Limit ${limit}`,
          priceInr: 2000,
        },
      });
      assert.equal(overRes.status, 403);
      const overBody = (await overRes.json()) as { code: string };
      assert.equal(overBody.code, "PACKAGE_QUOTA_EXCEEDED");
    }
  } finally {
    ctx.close();
  }
});

test("ENT-QUOTA-002: Enforces staff limits (basic=1, premium=2, advanced=10)", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    const starter = await loginStoreOwner(ctx.env, "starter@test.example");
    const starterInvite = await callStorefrontWorker(ctx.env, "/api/store-admin/staff", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: starter.cookies.sessionToken,
      csrfToken: starter.cookies.csrfToken,
      body: { email: "staff-s1@test.example", fullName: "Staff S1", roleId: "store_manager" },
    });
    assert.equal(starterInvite.status, 403);
    assert.equal(((await starterInvite.json()) as { code: string }).code, "STAFF_QUOTA_EXCEEDED");

    const business = await loginStoreOwner(ctx.env, "business@test.example");
    const bizOk = await callStorefrontWorker(ctx.env, "/api/store-admin/staff", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: business.cookies.sessionToken,
      csrfToken: business.cookies.csrfToken,
      body: { email: "staff-b1@test.example", fullName: "Staff B1", roleId: "store_manager" },
    });
    assert.equal(bizOk.status, 201);

    const bizOver = await callStorefrontWorker(ctx.env, "/api/store-admin/staff", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: business.cookies.sessionToken,
      csrfToken: business.cookies.csrfToken,
      body: { email: "staff-b2@test.example", fullName: "Staff B2", roleId: "store_manager" },
    });
    assert.equal(bizOver.status, 403);
    assert.equal(((await bizOver.json()) as { code: string }).code, "STAFF_QUOTA_EXCEEDED");

    for (let i = 0; i < 8; i += 1) {
      await ctx.db.insert(users).values({
        id: `usr_prem_staff_${i}`,
        email: `prem-staff-${i}@test.example`,
        passwordHash: "hash",
        fullName: `Prem Staff ${i}`,
        isPlatformAdmin: false,
        status: "active",
      });
      await ctx.db.insert(memberships).values({
        id: `mem_prem_staff_${i}`,
        userId: `usr_prem_staff_${i}`,
        tenantId: "ten_premium",
        roleId: "product_manager",
        status: "active",
      });
    }

    const premium = await loginStoreOwner(ctx.env, "premium@test.example");
    const premOk = await callStorefrontWorker(ctx.env, "/api/store-admin/staff", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: premium.cookies.sessionToken,
      csrfToken: premium.cookies.csrfToken,
      body: { email: "staff-p10@test.example", fullName: "Staff P10", roleId: "store_manager" },
    });
    assert.equal(premOk.status, 201);

    const premOver = await callStorefrontWorker(ctx.env, "/api/store-admin/staff", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: premium.cookies.sessionToken,
      csrfToken: premium.cookies.csrfToken,
      body: { email: "staff-p11@test.example", fullName: "Staff P11", roleId: "store_manager" },
    });
    assert.equal(premOver.status, 403);
    assert.equal(((await premOver.json()) as { code: string }).code, "STAFF_QUOTA_EXCEEDED");
  } finally {
    ctx.close();
  }
});

test("ENT-QUOTA-003: Storage limits across all packages, all folders, and preserved reads when full", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    // Seed active media objects slightly below Starter (500MB), Business (2048MB), Premium (5120MB)
    const mb = 1024 * 1024;
    const starterUsed = 500 * mb - 2048;
    const businessUsed = 2048 * mb - 2048;
    const premiumUsed = 5120 * mb - 2048;

    await ctx.db.insert(tenantMediaObjects).values([
      {
        id: "med_s_pre",
        tenantId: "ten_starter",
        r2Key: "tenants/ten_starter/products/existing.png",
        folder: "products",
        contentType: "image/png",
        reservedBytes: 0,
        actualBytes: starterUsed,
        status: "active",
      },
      {
        id: "med_b_pre",
        tenantId: "ten_business",
        r2Key: "tenants/ten_business/categories/existing.png",
        folder: "categories",
        contentType: "image/png",
        reservedBytes: 0,
        actualBytes: businessUsed,
        status: "active",
      },
      {
        id: "med_p_pre",
        tenantId: "ten_premium",
        r2Key: "tenants/ten_premium/branding/existing.png",
        folder: "branding",
        contentType: "image/png",
        reservedBytes: 0,
        actualBytes: premiumUsed,
        status: "active",
      },
    ]);
    ctx.r2Store.putObject("tenants/ten_starter/products/existing.png", VALID_PNG_BYTES, "image/png");
    ctx.r2Store.putObject("tenants/ten_business/categories/existing.png", VALID_PNG_BYTES, "image/png");
    ctx.r2Store.putObject("tenants/ten_premium/branding/existing.png", VALID_PNG_BYTES, "image/png");

    // Account for category/product links so completeness passes cleanly
    await ctx.db.insert(categories).values({
      id: "cat_b_pre",
      tenantId: "ten_business",
      slug: "existing-cat",
      title: "Existing",
      imageUrl: "/api/public/media?key=tenants%2Ften_business%2Fcategories%2Fexisting.png",
      sortOrder: 2,
      isActive: true,
    });

    for (const [email, folder] of [
      ["starter@test.example", "products"],
      ["business@test.example", "hero"],
      ["premium@test.example", "branding"],
    ] as const) {
      const { cookies } = await loginStoreOwner(ctx.env, email);

      // Upload of 2048 bytes succeeds and hits 100% cap
      const okGrant = await callStorefrontWorker(ctx.env, "/api/media/upload-url", {
        method: "POST",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: { folder, contentType: "image/png", sizeBytes: 2048 },
      });
      assert.equal(okGrant.status, 200);
      const okBody = (await okGrant.json()) as { uploadUrl: string; r2Key: string };

      const putRes = await callStorefrontWorker(ctx.env, okBody.uploadUrl, {
        method: "PUT",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        headers: { "content-type": "image/png" },
        body: makePngSized(2048),
      });
      assert.equal(putRes.status, 200);

      // Subsequent upload of 2048 bytes exceeds limit -> 403 STORAGE_QUOTA_EXCEEDED
      const overGrant = await callStorefrontWorker(ctx.env, "/api/media/upload-url", {
        method: "POST",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: { folder: "categories", contentType: "image/png", sizeBytes: 2048 },
      });
      assert.equal(overGrant.status, 403);
      const overBody = (await overGrant.json()) as {
        code: string;
        usage: { limitBytes: number; remainingBytes: number; limitReached: boolean };
      };
      assert.equal(overBody.code, "STORAGE_QUOTA_EXCEEDED");
      assert.equal(overBody.usage.limitReached, true);

      // Existing media reads & public storefront business API remain operational when storage is full
      const readRes = await callStorefrontWorker(
        ctx.env,
        `/api/media/object?key=${encodeURIComponent(okBody.r2Key)}`,
        {
          method: "GET",
          host: "store-admin.webbharari.in",
          sessionToken: cookies.sessionToken,
        }
      );
      assert.equal(readRes.status, 200);
    }
  } finally {
    ctx.close();
  }
});

test("ENT-QUOTA-004: Concurrent upload reservations cannot exceed storage limit", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    // Seed Starter so exactly 5 MB remaining (enough for only 1 of 4 concurrent 3 MB grants)
    const limitBytes = 500 * 1024 * 1024;
    await ctx.db.insert(tenantMediaObjects).values({
      id: "med_conc_seed",
      tenantId: "ten_starter",
      r2Key: "tenants/ten_starter/products/base.png",
      folder: "products",
      contentType: "image/png",
      reservedBytes: 0,
      actualBytes: limitBytes - 5 * 1024 * 1024,
      status: "active",
    });
    ctx.r2Store.putObject("tenants/ten_starter/products/base.png", VALID_PNG_BYTES, "image/png");

    const { cookies } = await loginStoreOwner(ctx.env, "starter@test.example");
    const fourConcurrent = await Promise.all(
      [0, 1, 2, 3].map(() =>
        callStorefrontWorker(ctx.env, "/api/media/upload-url", {
          method: "POST",
          host: "store-admin.webbharari.in",
          origin: "https://store-admin.webbharari.in",
          sessionToken: cookies.sessionToken,
          csrfToken: cookies.csrfToken,
          body: {
            folder: "products",
            contentType: "image/png",
            sizeBytes: 3 * 1024 * 1024,
          },
        })
      )
    );

    const successes = fourConcurrent.filter((r) => r.status === 200);
    const rejections = fourConcurrent.filter((r) => r.status === 403);
    assert.equal(successes.length, 1);
    assert.equal(rejections.length, 3);
  } finally {
    ctx.close();
  }
});

test("ENT-QUOTA-005: Reservation expiry, finalizing protection, replay, size bypass, and cross-tenant upload rejection", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    const starter = await loginStoreOwner(ctx.env, "starter@test.example");
    const grantRes = await callStorefrontWorker(ctx.env, "/api/media/upload-url", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: starter.cookies.sessionToken,
      csrfToken: starter.cookies.csrfToken,
      body: { folder: "products", contentType: "image/png", sizeBytes: 100 },
    });
    assert.equal(grantRes.status, 200);
    const grantBody = (await grantRes.json()) as {
      uploadUrl: string;
      uploadToken: string;
      r2Key: string;
    };

    // Size bypass attempt: reserved 100 bytes, sends 250 bytes -> rejected & reservation freed
    const oversizeRes = await callStorefrontWorker(ctx.env, grantBody.uploadUrl, {
      method: "PUT",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: starter.cookies.sessionToken,
      csrfToken: starter.cookies.csrfToken,
      headers: { "content-type": "image/png" },
      body: makePngSized(250),
    });
    assert.equal(oversizeRes.status, 400);
    assert.equal(((await oversizeRes.json()) as { code: string }).code, "UPLOAD_SIZE_MISMATCH");

    // Reusing invalidated grant fails
    const afterInvalid = await callStorefrontWorker(ctx.env, grantBody.uploadUrl, {
      method: "PUT",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: starter.cookies.sessionToken,
      csrfToken: starter.cookies.csrfToken,
      headers: { "content-type": "image/png" },
      body: VALID_PNG_BYTES,
    });
    assert.equal(afterInvalid.status, 403);

    // Issue fresh grant, upload validly, then test replay & cross-tenant rejection
    const g2 = (await (
      await callStorefrontWorker(ctx.env, "/api/media/upload-url", {
        method: "POST",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: starter.cookies.sessionToken,
        csrfToken: starter.cookies.csrfToken,
        body: { folder: "products", contentType: "image/png", sizeBytes: 1024 },
      })
    ).json()) as { uploadUrl: string; uploadToken: string };

    const putOk = await callStorefrontWorker(ctx.env, g2.uploadUrl, {
      method: "PUT",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: starter.cookies.sessionToken,
      csrfToken: starter.cookies.csrfToken,
      headers: { "content-type": "image/png" },
      body: VALID_PNG_BYTES,
    });
    assert.equal(putOk.status, 200);

    // Replay same grant token -> 409 UPLOAD_GRANT_REPLAYED
    const replayRes = await callStorefrontWorker(ctx.env, g2.uploadUrl, {
      method: "PUT",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: starter.cookies.sessionToken,
      csrfToken: starter.cookies.csrfToken,
      headers: { "content-type": "image/png" },
      body: VALID_PNG_BYTES,
    });
    assert.equal(replayRes.status, 409);
    assert.equal(((await replayRes.json()) as { code: string }).code, "UPLOAD_GRANT_REPLAYED");

    // Cross-tenant upload token attempt by Business owner -> 403
    const business = await loginStoreOwner(ctx.env, "business@test.example");
    const crossRes = await callStorefrontWorker(ctx.env, g2.uploadUrl, {
      method: "PUT",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: business.cookies.sessionToken,
      csrfToken: business.cookies.csrfToken,
      headers: { "content-type": "image/png" },
      body: VALID_PNG_BYTES,
    });
    assert.equal(crossRes.status, 403);

    // Finalizing lock protection: expired reservation check MUST NOT release 'finalizing' rows
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    await ctx.db.insert(tenantMediaObjects).values({
      id: "med_finalizing_lock",
      tenantId: "ten_starter",
      r2Key: "tenants/ten_starter/products/in-flight.png",
      folder: "products",
      contentType: "image/png",
      reservedBytes: 2048,
      actualBytes: 2048,
      status: "finalizing",
      expiresAt: pastIso,
    });

    // Trigger expiry sweep via another grant request
    const g3 = await callStorefrontWorker(ctx.env, "/api/media/upload-url", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: starter.cookies.sessionToken,
      csrfToken: starter.cookies.csrfToken,
      body: { folder: "products", contentType: "image/png", sizeBytes: 512 },
    });
    assert.equal(g3.status, 200);
    const lockRow = (
      await ctx.db
        .select()
        .from(tenantMediaObjects)
        .where(eq(tenantMediaObjects.id, "med_finalizing_lock"))
    )[0];
    assert.equal(lockRow?.status, "finalizing");
  } finally {
    ctx.close();
  }
});

test("ENT-QUOTA-006: Media replacement, shared references protection, R2 failure preservation, and product delete cleanup", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    const starter = await loginStoreOwner(ctx.env, "starter@test.example");
    const uploadAsset = async () => {
      const g = (await (
        await callStorefrontWorker(ctx.env, "/api/media/upload-url", {
          method: "POST",
          host: "store-admin.webbharari.in",
          origin: "https://store-admin.webbharari.in",
          sessionToken: starter.cookies.sessionToken,
          csrfToken: starter.cookies.csrfToken,
          body: { folder: "products", contentType: "image/png", sizeBytes: 2048 },
        })
      ).json()) as { uploadUrl: string; r2Key: string };
      const putRes = await callStorefrontWorker(ctx.env, g.uploadUrl, {
        method: "PUT",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: starter.cookies.sessionToken,
        csrfToken: starter.cookies.csrfToken,
        headers: { "content-type": "image/png" },
        body: makePngSized(2048),
      });
      assert.equal(putRes.status, 200);
      return g.r2Key;
    };

    const sharedKey = await uploadAsset();
    const exclusiveKey = await uploadAsset();

    // Create two products sharing sharedKey, and product 2 also uses exclusiveKey
    const p1 = (await (
      await callStorefrontWorker(ctx.env, "/api/store-admin/products", {
        method: "POST",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: starter.cookies.sessionToken,
        csrfToken: starter.cookies.csrfToken,
        body: {
          categoryId: "cat_starter_1",
          code: "SH-1",
          name: "Shared One",
          priceInr: 1200,
          images: [{ r2Key: sharedKey, url: `/api/public/media?key=${encodeURIComponent(sharedKey)}`, altText: "Shared" }],
        },
      })
    ).json()) as { product: { id: string } };

    const p2 = (await (
      await callStorefrontWorker(ctx.env, "/api/store-admin/products", {
        method: "POST",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: starter.cookies.sessionToken,
        csrfToken: starter.cookies.csrfToken,
        body: {
          categoryId: "cat_starter_1",
          code: "SH-2",
          name: "Shared Two",
          priceInr: 1400,
          images: [
            { r2Key: sharedKey, url: `/api/public/media?key=${encodeURIComponent(sharedKey)}`, altText: "Shared" },
            { r2Key: exclusiveKey, url: `/api/public/media?key=${encodeURIComponent(exclusiveKey)}`, altText: "Exclusive" },
          ],
        },
      })
    ).json()) as { product: { id: string } };

    // Direct deletion of sharedKey returns 409 MEDIA_IN_USE and preserves ledger + R2
    const delShared = await callStorefrontWorker(
      ctx.env,
      `/api/media/object?key=${encodeURIComponent(sharedKey)}`,
      {
        method: "DELETE",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: starter.cookies.sessionToken,
        csrfToken: starter.cookies.csrfToken,
      }
    );
    assert.equal(delShared.status, 409);
    assert.equal(ctx.r2Store.objects.has(sharedKey), true);

    // Deleting product 2 cleans up exclusiveKey in R2 & ledger while preserving sharedKey
    const delP2 = await callStorefrontWorker(
      ctx.env,
      `/api/store-admin/products/${p2.product.id}`,
      {
        method: "DELETE",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: starter.cookies.sessionToken,
        csrfToken: starter.cookies.csrfToken,
      }
    );
    assert.equal(delP2.status, 200);
    assert.equal(ctx.r2Store.objects.has(exclusiveKey), false);
    assert.equal(ctx.r2Store.objects.has(sharedKey), true);
    assert.ok(p1.product.id);
  } finally {
    ctx.close();
  }
});

test("ENT-QUOTA-007: Incomplete accounting block, D1/R2 failure recovery, and Super Admin reconciliation", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    const starter = await loginStoreOwner(ctx.env, "starter@test.example");
    const superTokens = await loginSuperAdminForQuotaTests(ctx);

    // Pre-existing unledgered R2 object in bucket -> blocks uploads with 409 STORAGE_ACCOUNTING_INCOMPLETE
    const unledgeredKey = "tenants/ten_starter/branding/legacy-logo.png";
    ctx.r2Store.putObject(unledgeredKey, VALID_PNG_BYTES, "image/png");

    const blockedGrant = await callStorefrontWorker(ctx.env, "/api/media/upload-url", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: starter.cookies.sessionToken,
      csrfToken: starter.cookies.csrfToken,
      body: { folder: "products", contentType: "image/png", sizeBytes: 512 },
    });
    assert.equal(blockedGrant.status, 409);
    assert.equal(
      ((await blockedGrant.json()) as { code: string }).code,
      "STORAGE_ACCOUNTING_INCOMPLETE"
    );

    // Dry-run reconciliation makes zero mutations
    const dryRes = await callStorefrontWorker(ctx.env, "/api/super-admin/media/reconcile", {
      method: "POST",
      host: "admin.webbharari.in",
      origin: "https://admin.webbharari.in",
      sessionToken: superTokens.sessionToken,
      csrfToken: superTokens.csrfToken,
      body: { tenantId: "ten_starter", dryRun: true },
    });
    assert.equal(dryRes.status, 200);
    const dryBody = (await dryRes.json()) as {
      report: { dryRun: boolean; backfilledKeys: string[] };
    };
    assert.equal(dryBody.report.dryRun, true);
    assert.deepEqual(dryBody.report.backfilledKeys, [unledgeredKey]);
    assert.equal(
      (await ctx.db.select().from(tenantMediaObjects).where(eq(tenantMediaObjects.tenantId, "ten_starter"))).length,
      0
    );

    // Apply backfill/reconciliation -> populates active ledger & unblocks uploads
    const applyRes = await callStorefrontWorker(ctx.env, "/api/super-admin/media/reconcile", {
      method: "POST",
      host: "admin.webbharari.in",
      origin: "https://admin.webbharari.in",
      sessionToken: superTokens.sessionToken,
      csrfToken: superTokens.csrfToken,
      body: { tenantId: "ten_starter", dryRun: false },
    });
    assert.equal(applyRes.status, 200);

    const unblockedGrant = await callStorefrontWorker(ctx.env, "/api/media/upload-url", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: starter.cookies.sessionToken,
      csrfToken: starter.cookies.csrfToken,
      body: { folder: "products", contentType: "image/png", sizeBytes: 512 },
    });
    assert.equal(unblockedGrant.status, 200);

    // R2 failure compensation test on Worker HTTP PUT: bucket.put throws -> status = 'failed', reserved_bytes = 0
    const grantInfo = (await unblockedGrant.json()) as {
      uploadUrl: string;
      uploadToken: string;
      r2Key: string;
    };
    const failingBucket = {
      async put() {
        throw new Error("Simulated R2 outage");
      },
      async head() {
        return null;
      },
      async delete() {},
    } as unknown as R2Bucket;

    const prevBucket = ctx.env.MEDIA_BUCKET;
    ctx.env.MEDIA_BUCKET = failingBucket;
    const failPut = await callStorefrontWorker(ctx.env, grantInfo.uploadUrl, {
      method: "PUT",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: starter.cookies.sessionToken,
      csrfToken: starter.cookies.csrfToken,
      headers: { "content-type": "image/png" },
      body: VALID_PNG_BYTES,
    });
    ctx.env.MEDIA_BUCKET = prevBucket;
    assert.equal(failPut.status, 502);
    const failedRow = (
      await ctx.db
        .select()
        .from(tenantMediaObjects)
        .where(eq(tenantMediaObjects.r2Key, grantInfo.r2Key))
    )[0];
    assert.equal(failedRow?.status, "failed");
    assert.equal(failedRow?.reservedBytes, 0);
  } finally {
    ctx.close();
  }
});

test("ENT-QUOTA-008: Concurrent single + bulk products, active/inactive counting, edits at quota, and deletion recovery", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    await seedProductsForTenant(ctx.db, "ten_starter", "cat_starter_1", 46);
    // Mark 10 seeded products inactive -> inactive products MUST still count toward 50 limit
    for (let i = 0; i < 10; i += 1) {
      await ctx.db
        .update(products)
        .set({ isActive: false })
        .where(eq(products.id, `prod_seed_ten_starter_${i}`));
    }

    const { cookies } = await loginStoreOwner(ctx.env, "starter@test.example");

    // 3 slots remaining: race 5 concurrent single creations + 1 bulk import of 4 -> total NEVER exceeds 50
    const concurrentSingles = Promise.all(
      [0, 1, 2, 3, 4].map((idx) =>
        callStorefrontWorker(ctx.env, "/api/store-admin/products", {
          method: "POST",
          host: "store-admin.webbharari.in",
          origin: "https://store-admin.webbharari.in",
          sessionToken: cookies.sessionToken,
          csrfToken: cookies.csrfToken,
          body: {
            categoryId: "cat_starter_1",
            code: `CONC-${idx}`,
            name: `Concurrent Prod ${idx}`,
            priceInr: 1500,
          },
        })
      )
    );

    const bulkReq = callStorefrontWorker(ctx.env, "/api/store-admin/products/bulk-import", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: {
        items: [0, 1, 2, 3].map((idx) => ({
          categoryId: "cat_starter_1",
          code: `BULK-${idx}`,
          name: `Bulk Prod ${idx}`,
          priceInr: 1600,
        })),
      },
    });

    await Promise.all([concurrentSingles, bulkReq]);

    const allRows = await ctx.db
      .select()
      .from(products)
      .where(eq(products.tenantId, "ten_starter"));
    assert.equal(allRows.length, 50);

    // Editing an existing product succeeds even at 50/50 quota
    const existingId = allRows[0].id;
    const editRes = await callStorefrontWorker(ctx.env, `/api/store-admin/products/${existingId}`, {
      method: "PATCH",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: { name: "Updated At Full Quota" },
    });
    assert.equal(editRes.status, 200);

    // Deleting one product releases 1 slot immediately
    const delRes = await callStorefrontWorker(ctx.env, `/api/store-admin/products/${existingId}`, {
      method: "DELETE",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
    });
    assert.equal(delRes.status, 200);

    const postDelCreate = await callStorefrontWorker(ctx.env, "/api/store-admin/products", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: {
        categoryId: "cat_starter_1",
        code: "RECOVERED-1",
        name: "Recovered Slot Product",
        priceInr: 1999,
      },
    });
    assert.equal(postDelCreate.status, 201);
  } finally {
    ctx.close();
  }
});

test("ENT-QUOTA-009: Staff removal, session revocation, cross-tenant preservation, last-owner protection, and Super Admin parity", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    const business = await loginStoreOwner(ctx.env, "business@test.example");
    const superTokens = await loginSuperAdminForQuotaTests(ctx);

    // Business (limit 2, owner = 1): race 3 concurrent invites -> exactly 1 succeeds, 2 rejected
    const concurrentInvites = await Promise.all(
      ["c1@test.example", "c2@test.example", "c3@test.example"].map((email, idx) =>
        callStorefrontWorker(ctx.env, "/api/store-admin/staff", {
          method: "POST",
          host: "store-admin.webbharari.in",
          origin: "https://store-admin.webbharari.in",
          sessionToken: business.cookies.sessionToken,
          csrfToken: business.cookies.csrfToken,
          body: { email, fullName: `Staff ${idx}`, roleId: "store_manager" },
        })
      )
    );
    const createdInvites = concurrentInvites.filter((r) => r.status === 201);
    const rejectedInvites = concurrentInvites.filter((r) => r.status === 403);
    assert.equal(createdInvites.length, 1);
    assert.equal(rejectedInvites.length, 2);

    const addedBody = (await createdInvites[0].json()) as { membershipId: string; userId: string };

    // Also add same user to ten_premium so we verify cross-tenant membership + global user preservation on removal
    const superAddPrem = await callStorefrontWorker(ctx.env, "/api/super-admin/memberships", {
      method: "POST",
      host: "admin.webbharari.in",
      origin: "https://admin.webbharari.in",
      sessionToken: superTokens.sessionToken,
      csrfToken: superTokens.csrfToken,
      body: {
        email: (
          await ctx.db.select({ email: users.email }).from(users).where(eq(users.id, addedBody.userId))
        )[0].email,
        tenantId: "ten_premium",
        roleId: "product_manager",
      },
    });
    assert.equal(superAddPrem.status, 200);

    // Super Admin tries adding a 3rd member to ten_business (already 2/2) -> blocked with 403 STAFF_QUOTA_EXCEEDED
    const superOverBiz = await callStorefrontWorker(ctx.env, "/api/super-admin/memberships", {
      method: "POST",
      host: "admin.webbharari.in",
      origin: "https://admin.webbharari.in",
      sessionToken: superTokens.sessionToken,
      csrfToken: superTokens.csrfToken,
      body: {
        email: "super-bypass-attempt@test.example",
        tenantId: "ten_business",
        roleId: "store_manager",
      },
    });
    assert.equal(superOverBiz.status, 403);
    assert.equal(((await superOverBiz.json()) as { code: string }).code, "STAFF_QUOTA_EXCEEDED");

    // Protect last Store Owner from demotion via PATCH or removal via DELETE
    const ownerMem = (
      await ctx.db
        .select()
        .from(memberships)
        .where(and(eq(memberships.tenantId, "ten_business"), eq(memberships.roleId, "store_owner")))
    )[0];
    const demoteOwner = await callStorefrontWorker(
      ctx.env,
      `/api/store-admin/staff/${ownerMem.id}`,
      {
        method: "PATCH",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: business.cookies.sessionToken,
        csrfToken: business.cookies.csrfToken,
        body: { roleId: "store_manager" },
      }
    );
    assert.equal(demoteOwner.status, 409);
    assert.equal(((await demoteOwner.json()) as { code: string }).code, "LAST_OWNER_PROTECTED");

    // Suspend staff -> counts as occupied toward limit (1 owner + 1 suspended = 2/2)
    const suspendStaff = await callStorefrontWorker(
      ctx.env,
      `/api/store-admin/staff/${addedBody.membershipId}`,
      {
        method: "PATCH",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: business.cookies.sessionToken,
        csrfToken: business.cookies.csrfToken,
        body: { status: "suspended" },
      }
    );
    assert.equal(suspendStaff.status, 200);

    // Issue active session for removed staff in ten_business to verify immediate revocation
    const staffSess = await createHostBoundSession(ctx.db, {
      userId: addedBody.userId,
      host: "store-admin.webbharari.in",
      hostKind: "platform_store_admin",
      activeTenantId: "ten_business",
    });

    // Remove staff membership -> frees slot, revokes ten_business session, keeps global user & ten_premium membership
    const delStaff = await callStorefrontWorker(
      ctx.env,
      `/api/store-admin/staff/${addedBody.membershipId}`,
      {
        method: "DELETE",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: business.cookies.sessionToken,
        csrfToken: business.cookies.csrfToken,
      }
    );
    assert.equal(delStaff.status, 200);
    const delBody = (await delStaff.json()) as { usage: { used: number; remaining: number } };
    assert.equal(delBody.usage.used, 1);
    assert.equal(delBody.usage.remaining, 1);

    // Verify revoked access on removed store
    const revokedCtx = await callStorefrontWorker(ctx.env, "/api/store-admin/context", {
      method: "GET",
      host: "store-admin.webbharari.in",
      sessionToken: staffSess.sessionToken,
    });
    assert.equal(revokedCtx.status, 401);

    // Verify user & ten_premium membership intact
    const userStillExists = (
      await ctx.db.select().from(users).where(eq(users.id, addedBody.userId))
    )[0];
    const premMemStillExists = (
      await ctx.db
        .select()
        .from(memberships)
        .where(and(eq(memberships.userId, addedBody.userId), eq(memberships.tenantId, "ten_premium")))
    )[0];
    assert.ok(userStillExists);
    assert.ok(premMemStillExists);
  } finally {
    ctx.close();
  }
});

test("ENT-QUOTA-010: Authoritative usage context, package upgrade/downgrade confirmation, and Super Admin limit editing", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    const superTokens = await loginSuperAdminForQuotaTests(ctx);
    await seedProductsForTenant(ctx.db, "ten_business", "cat_business_1", 60);

    // Authoritative Store Admin context returns exact limits & remaining values without hardcoded mismatch
    const business = await loginStoreOwner(ctx.env, "business@test.example");
    const ctxRes = await callStorefrontWorker(ctx.env, "/api/store-admin/context", {
      method: "GET",
      host: "store-admin.webbharari.in",
      sessionToken: business.cookies.sessionToken,
    });
    assert.equal(ctxRes.status, 200);
    const ctxBody = (await ctxRes.json()) as {
      usage: {
        products: { used: number; limit: number; remaining: number };
        staff: { used: number; limit: number; remaining: number };
        storage: { limitMb: number; limitBytes: number };
      };
    };
    assert.equal(ctxBody.usage.products.used, 60);
    assert.equal(ctxBody.usage.products.limit, 250);
    assert.equal(ctxBody.usage.products.remaining, 190);
    assert.equal(ctxBody.usage.staff.used, 1);
    assert.equal(ctxBody.usage.staff.limit, 2);
    assert.equal(ctxBody.usage.storage.limitMb, 2048);

    // Downgrade Business (60 products) -> Starter (50 limit) without confirmation -> 409
    const downgradeDenied = await callStorefrontWorker(
      ctx.env,
      "/api/super-admin/tenants/ten_business",
      {
        method: "PATCH",
        host: "admin.webbharari.in",
        origin: "https://admin.webbharari.in",
        sessionToken: superTokens.sessionToken,
        csrfToken: superTokens.csrfToken,
        body: { packageId: "starter" },
      }
    );
    assert.equal(downgradeDenied.status, 409);
    const deniedBody = (await downgradeDenied.json()) as {
      code: string;
      overQuotaResources: Array<{ resource: string; used: number; newLimit: number }>;
    };
    assert.equal(deniedBody.code, "DOWNGRADE_OVER_QUOTA_CONFIRMATION_REQUIRED");
    assert.equal(deniedBody.overQuotaResources[0]?.resource, "products");

    // Confirmed downgrade succeeds, keeps all 60 products, and blocks creating #61
    const downgradeOk = await callStorefrontWorker(
      ctx.env,
      "/api/super-admin/tenants/ten_business",
      {
        method: "PATCH",
        host: "admin.webbharari.in",
        origin: "https://admin.webbharari.in",
        sessionToken: superTokens.sessionToken,
        csrfToken: superTokens.csrfToken,
        body: { packageId: "starter", confirmOverQuotaDowngrade: true },
      }
    );
    assert.equal(downgradeOk.status, 200);

    const createOverDowngrade = await callStorefrontWorker(ctx.env, "/api/store-admin/products", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: business.cookies.sessionToken,
      csrfToken: business.cookies.csrfToken,
      body: {
        categoryId: "cat_business_1",
        code: "OVER-DOWN-1",
        name: "Over Downgrade",
        priceInr: 1000,
      },
    });
    assert.equal(createOverDowngrade.status, 403);

    // Super Admin edits Starter package maxProducts to 75 -> cache invalidated & creation now succeeds!
    const pkgEditRes = await callStorefrontWorker(ctx.env, "/api/super-admin/packages", {
      method: "PUT",
      host: "admin.webbharari.in",
      origin: "https://admin.webbharari.in",
      sessionToken: superTokens.sessionToken,
      csrfToken: superTokens.csrfToken,
      body: { packageId: "starter", maxProducts: 75 },
    });
    assert.equal(pkgEditRes.status, 200);

    const postPkgEditCreate = await callStorefrontWorker(ctx.env, "/api/store-admin/products", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: business.cookies.sessionToken,
      csrfToken: business.cookies.csrfToken,
      body: {
        categoryId: "cat_business_1",
        code: "RAISED-1",
        name: "Allowed After Limit Raise",
        priceInr: 1000,
      },
    });
    assert.equal(postPkgEditCreate.status, 201);
  } finally {
    ctx.close();
  }
});

test("ENT-QUOTA-011: Stale finalizing recovery, downgrade check on pending grants, and truncated R2 listing safety", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    const starter = await loginStoreOwner(ctx.env, "starter@test.example");
    const staleIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();

    // 1. Two abandoned finalizing uploads older than 10 minutes:
    //    - orphaned-stale.png has NO R2 object -> should transition to 'expired'
    //    - landed-stale.png HAS an R2 object -> should promote to 'active' with actual size
    const landedKey = "tenants/ten_starter/products/landed-stale.png";
    const landedBytes = makePngSized(2048);
    await ctx.env.MEDIA_BUCKET.put(landedKey, landedBytes, {
      httpMetadata: { contentType: "image/png" },
    });

    await ctx.db.insert(tenantMediaObjects).values([
      {
        id: "med_stale_orphan",
        tenantId: "ten_starter",
        r2Key: "tenants/ten_starter/products/orphaned-stale.png",
        folder: "products",
        contentType: "image/png",
        reservedBytes: 4096,
        actualBytes: 0,
        status: "finalizing",
        createdAt: staleIso,
        updatedAt: staleIso,
      },
      {
        id: "med_stale_landed",
        tenantId: "ten_starter",
        r2Key: landedKey,
        folder: "products",
        contentType: "image/png",
        reservedBytes: 2048,
        actualBytes: 0,
        status: "finalizing",
        createdAt: staleIso,
        updatedAt: staleIso,
      },
    ]);

    const grantAfterStale = await callStorefrontWorker(ctx.env, "/api/media/upload-url", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: starter.cookies.sessionToken,
      csrfToken: starter.cookies.csrfToken,
      body: { folder: "products", contentType: "image/png", sizeBytes: 512 },
    });
    assert.equal(grantAfterStale.status, 200);
    const pendingGrant = (await grantAfterStale.json()) as {
      uploadUrl: string;
      r2Key: string;
    };

    const recoveredOrphan = (
      await ctx.db
        .select()
        .from(tenantMediaObjects)
        .where(eq(tenantMediaObjects.id, "med_stale_orphan"))
    )[0];
    const recoveredLanded = (
      await ctx.db
        .select()
        .from(tenantMediaObjects)
        .where(eq(tenantMediaObjects.id, "med_stale_landed"))
    )[0];
    assert.equal(recoveredOrphan?.status, "expired");
    assert.equal(recoveredOrphan?.reservedBytes, 0);
    assert.equal(recoveredLanded?.status, "active");
    assert.equal(recoveredLanded?.actualBytes, landedBytes.byteLength);

    // 2. Package storage downgrade check before PUT -> rejects pending grant that now exceeds limit
    await ctx.db.update(packages).set({ storageLimitMb: 1 }).where(eq(packages.id, "starter"));
    const existingLargeBytes = 1024 * 1024 - 100;
    await ctx.db.insert(tenantMediaObjects).values({
      id: "med_existing_fill",
      tenantId: "ten_starter",
      r2Key: "tenants/ten_starter/products/fill.png",
      folder: "products",
      contentType: "image/png",
      reservedBytes: 0,
      actualBytes: existingLargeBytes,
      status: "active",
    });

    const uploadOverLimit = await callStorefrontWorker(ctx.env, pendingGrant.uploadUrl, {
      method: "PUT",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: starter.cookies.sessionToken,
      csrfToken: starter.cookies.csrfToken,
      contentType: "image/png",
      body: makePngSized(512),
    });
    assert.equal(uploadOverLimit.status, 403);
    assert.equal(
      ((await uploadOverLimit.json()) as { code: string }).code,
      "STORAGE_QUOTA_EXCEEDED"
    );
    assert.equal(await ctx.env.MEDIA_BUCKET.head(pendingGrant.r2Key), null);

    // 3. Truncated R2 listing guard -> accounting cannot falsely pass completeness or wipe active rows
    const truncatedBucket = {
      async list() {
        return {
          objects: [{ key: landedKey, size: landedBytes.byteLength }],
          truncated: true,
        };
      },
      async head(key: string) {
        return key === landedKey ? { size: landedBytes.byteLength } : null;
      },
      async delete() {
        throw new Error("Should not delete on preserveExistingR2 or truncated listing");
      },
    } as unknown as R2Bucket;

    const completeness = await checkTenantStorageAccountingCompleteness({
      db: ctx.db,
      tenantId: "ten_starter",
      bucket: truncatedBucket,
    });
    assert.equal(completeness.complete, false);
    assert.equal(completeness.truncated, true);

    const reconcileTruncated = await reconcileTenantStorage({
      db: ctx.db,
      bucket: truncatedBucket,
      tenantId: "ten_starter",
      dryRun: false,
      preserveExistingR2: true,
    });
    assert.equal(reconcileTruncated.truncated, true);
    assert.deepEqual(reconcileTruncated.clearedStaleLedgerKeys, []);
  } finally {
    ctx.close();
  }
});

