import assert from "node:assert/strict";
import test from "node:test";
import { memberships, products, users } from "../../backend/src/database/schema.ts";
import {
  callStorefrontWorker,
  loginStoreOwner,
  setupEntitlementsTestContext,
} from "./fixtures.ts";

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
    // Starter already has 1 active membership (owner) -> inviting 2nd fails with 403 STAFF_QUOTA_EXCEEDED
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

    // Business has 1 (owner) -> 2nd succeeds (201), 3rd fails (403)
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

    // Premium (limit 10): seed 8 more staff (total 9 with owner) -> 10th succeeds, 11th fails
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
