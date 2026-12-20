import assert from "node:assert/strict";
import test from "node:test";
import {
  TEST_PASSWORD,
  callStorefrontWorker,
  extractAuthCookies,
  setupStorefrontTestContext,
} from "./fixtures.ts";

test("SF-INT-001: Store Admin CRUD (category, product, inventory, customization) reflects on public APIs without affecting Tenant B", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    // 1. Authenticate as Beta Store Owner (advanced package) on platform store-admin
    const loginRes = await callStorefrontWorker(ctx.env, "/api/auth/login", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      body: { email: "beta-owner@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    assert.equal(loginRes.status, 200);
    const cookies = extractAuthCookies(loginRes);

    // 2. Create category -> verify public categories
    const createCat = await callStorefrontWorker(ctx.env, "/api/store-admin/categories", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: {
        title: "Paithani Sarees",
        subtitle: "Handwoven silk sarees",
        imageUrl: "/images/paithani.webp",
      },
    });
    assert.equal(createCat.status, 201);
    const createdCatBody = (await createCat.json()) as { category: { id: string; slug: string } };

    const pubCats = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/beta-atelier/categories"
    );
    const pubCatsBody = (await pubCats.json()) as { items: Array<{ slug: string }> };
    assert.equal(
      pubCatsBody.items.some((c) => c.slug === createdCatBody.category.slug),
      true
    );

    // 3. Create product -> verify public products & product details
    const createProd = await callStorefrontWorker(ctx.env, "/api/store-admin/products", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: {
        categoryId: createdCatBody.category.id,
        code: "BA-PAI-10",
        name: "Yeola Paithani Saree",
        priceInr: 34500,
        shortDescription: "Traditional handloom Paithani",
        fabric: "Pure Silk",
        initialStock: 4,
        isNewArrival: true,
      },
    });
    assert.equal(createProd.status, 201);
    const createdProdBody = (await createProd.json()) as {
      product: { id: string; slug: string };
    };

    const pubProdDetail = await callStorefrontWorker(
      ctx.env,
      `/api/v1/storefront/beta-atelier/products/${createdProdBody.product.slug}`
    );
    assert.equal(pubProdDetail.status, 200);
    const detailBody = (await pubProdDetail.json()) as {
      product: { name: string; priceInr: number; availableQuantity: number };
    };
    assert.equal(detailBody.product.name, "Yeola Paithani Saree");
    assert.equal(detailBody.product.priceInr, 34500);
    assert.equal(detailBody.product.availableQuantity, 4);

    // 4. Update product price -> verify next public response
    const updateProd = await callStorefrontWorker(
      ctx.env,
      `/api/store-admin/products/${createdProdBody.product.id}`,
      {
        method: "PATCH",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: { priceInr: 36000 },
      }
    );
    assert.equal(updateProd.status, 200);

    const updatedDetail = await callStorefrontWorker(
      ctx.env,
      `/api/v1/storefront/beta-atelier/products/${createdProdBody.product.slug}`
    );
    const updatedBody = (await updatedDetail.json()) as { product: { priceInr: number } };
    assert.equal(updatedBody.product.priceInr, 36000);

    // 5. Update website customization -> verify public business endpoint
    const updateCust = await callStorefrontWorker(ctx.env, "/api/store-admin/customization", {
      method: "PUT",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: { brand: { tagline: "Updated Live Tagline 2026" } },
    });
    assert.equal(updateCust.status, 200);

    const pubBiz = await callStorefrontWorker(ctx.env, "/api/v1/storefront/beta-atelier/business");
    const bizBody = (await pubBiz.json()) as { brand: { tagline: string } };
    assert.equal(bizBody.brand.tagline, "Updated Live Tagline 2026");

    // 6. Deactivate product -> verify excluded publicly, and Tenant A unaffected
    const deactivate = await callStorefrontWorker(
      ctx.env,
      `/api/store-admin/products/${createdProdBody.product.id}`,
      {
        method: "PATCH",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: { isActive: false },
      }
    );
    assert.equal(deactivate.status, 200);

    const afterDeactivate = await callStorefrontWorker(
      ctx.env,
      `/api/v1/storefront/beta-atelier/products/${createdProdBody.product.slug}`
    );
    assert.equal(afterDeactivate.status, 404);

    const alphaBiz = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/business");
    const alphaText = await alphaBiz.text();
    assert.equal(alphaText.includes("Updated Live Tagline 2026"), false);
  } finally {
    ctx.close();
  }
});

test("SF-INT-002: Business (premium) Store Admin CRUD reflects on public storefront APIs", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const loginRes = await callStorefrontWorker(ctx.env, "/api/auth/login", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      body: { email: "alpha-owner@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    assert.equal(loginRes.status, 200);
    const cookies = extractAuthCookies(loginRes);

    const createCat = await callStorefrontWorker(ctx.env, "/api/store-admin/categories", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: {
        title: "Mangalsutra",
        subtitle: "Bridal black bead chains",
        imageUrl: "/images/mangalsutra.webp",
      },
    });
    assert.equal(createCat.status, 201);
    const catBody = (await createCat.json()) as { category: { id: string; slug: string } };

    const createProd = await callStorefrontWorker(ctx.env, "/api/store-admin/products", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: {
        categoryId: catBody.category.id,
        code: "AJ-MANG-20",
        name: "Business Vati Mangalsutra",
        priceInr: 28500,
        initialStock: 3,
      },
    });
    assert.equal(createProd.status, 201);
    const prodBody = (await createProd.json()) as { product: { slug: string } };

    const pubProd = await callStorefrontWorker(
      ctx.env,
      `/api/v1/storefront/alpha-jewels/products/${prodBody.product.slug}`
    );
    assert.equal(pubProd.status, 200);
    assert.equal(
      ((await pubProd.json()) as { product: { priceInr: number } }).product.priceInr,
      28500
    );
  } finally {
    ctx.close();
  }
});
