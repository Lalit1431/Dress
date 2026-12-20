import assert from "node:assert/strict";
import test from "node:test";
import {
  callStorefrontWorker,
  loginStoreOwner,
  setupEntitlementsTestContext,
} from "./fixtures.ts";

test("ENT-PUB-001: Store Admin product and customization changes on Starter, Business, and Premium reflect on public storefront APIs", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    for (const [email, slug, categoryId] of [
      ["starter@test.example", "starter-shop", "cat_starter_1"],
      ["business@test.example", "business-shop", "cat_business_1"],
      ["premium@test.example", "premium-shop", "cat_premium_1"],
    ] as const) {
      const { cookies } = await loginStoreOwner(ctx.env, email);

      const createProd = await callStorefrontWorker(ctx.env, "/api/store-admin/products", {
        method: "POST",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: {
          categoryId,
          code: `PUB-${slug.toUpperCase()}`,
          name: `Public ${slug} Item`,
          priceInr: 7500,
          initialStock: 6,
        },
      });
      assert.equal(createProd.status, 201);
      const prodBody = (await createProd.json()) as { product: { slug: string } };

      const custRes = await callStorefrontWorker(ctx.env, "/api/store-admin/customization", {
        method: "PUT",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: { brand: { tagline: `Live ${slug} Tagline` } },
      });
      assert.equal(custRes.status, 200);

      const pubBiz = await callStorefrontWorker(ctx.env, `/api/v1/storefront/${slug}/business`);
      assert.equal(pubBiz.status, 200);
      assert.equal(
        ((await pubBiz.json()) as { brand: { tagline: string } }).brand.tagline,
        `Live ${slug} Tagline`
      );

      const pubProd = await callStorefrontWorker(
        ctx.env,
        `/api/v1/storefront/${slug}/products/${prodBody.product.slug}`
      );
      assert.equal(pubProd.status, 200);
      assert.equal(
        ((await pubProd.json()) as { product: { availableQuantity: number } }).product
          .availableQuantity,
        6
      );
    }
  } finally {
    ctx.close();
  }
});
