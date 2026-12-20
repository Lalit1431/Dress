import assert from "node:assert/strict";
import test from "node:test";
import {
  callStorefrontWorker,
  loginStoreOwner,
  setupEntitlementsTestContext,
} from "./fixtures.ts";

test("ENT-CRUD-001: Starter, Business, and Premium owners can all manage categories, products, inventory, customization, and media", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    for (const [email, prefix] of [
      ["starter@test.example", "ST"],
      ["business@test.example", "BZ"],
      ["premium@test.example", "PR"],
    ] as const) {
      const { cookies } = await loginStoreOwner(ctx.env, email);

      // Category CRUD
      const catRes = await callStorefrontWorker(ctx.env, "/api/store-admin/categories", {
        method: "POST",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: { title: `${prefix} Collection`, subtitle: "Test", imageUrl: "/images/cat.webp" },
      });
      assert.equal(catRes.status, 201);
      const catBody = (await catRes.json()) as { category: { id: string } };

      // Product CRUD
      const prodRes = await callStorefrontWorker(ctx.env, "/api/store-admin/products", {
        method: "POST",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: {
          categoryId: catBody.category.id,
          code: `${prefix}-SKU-01`,
          name: `${prefix} Product`,
          priceInr: 12000,
          initialStock: 5,
        },
      });
      assert.equal(prodRes.status, 201);

      // Inventory list
      const invRes = await callStorefrontWorker(ctx.env, "/api/store-admin/inventory", {
        method: "GET",
        host: "store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
      });
      assert.equal(invRes.status, 200);
      const invBody = (await invRes.json()) as { items: Array<{ id: string }> };
      assert.ok(invBody.items.length >= 1);

      const invPatch = await callStorefrontWorker(ctx.env, "/api/store-admin/inventory", {
        method: "PATCH",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: { id: invBody.items[0].id, quantity: 12 },
      });
      assert.equal(invPatch.status, 200);

      // Website customization
      const custRes = await callStorefrontWorker(ctx.env, "/api/store-admin/customization", {
        method: "PUT",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: { brand: { tagline: `${prefix} Tagline` } },
      });
      assert.equal(custRes.status, 200);

      // Media upload grant
      const mediaRes = await callStorefrontWorker(ctx.env, "/api/media/upload-url", {
        method: "POST",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: { folder: "products", contentType: "image/webp", sizeBytes: 1024 },
      });
      assert.equal(mediaRes.status, 200);
    }
  } finally {
    ctx.close();
  }
});

test("ENT-CRUD-002: Rejects unauthenticated and cross-tenant Store Admin requests", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    const unauth = await callStorefrontWorker(ctx.env, "/api/store-admin/products", {
      method: "GET",
      host: "store-admin.webbharari.in",
    });
    assert.equal(unauth.status, 401);

    const starter = await loginStoreOwner(ctx.env, "starter@test.example");
    // Starter owner trying to create product under Business tenant's category
    const crossCat = await callStorefrontWorker(ctx.env, "/api/store-admin/products", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: starter.cookies.sessionToken,
      csrfToken: starter.cookies.csrfToken,
      body: {
        categoryId: "cat_business_1",
        code: "CROSS-01",
        name: "Cross Tenant Product",
        priceInr: 1000,
      },
    });
    assert.equal(crossCat.status, 400);
  } finally {
    ctx.close();
  }
});
