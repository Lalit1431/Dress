import assert from "node:assert/strict";
import test from "node:test";
import { callStorefrontWorker, setupStorefrontTestContext } from "./fixtures.ts";

test("SF-PDET-001: Returns active product detail with ordered gallery and public variant availability", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products/peshwai-pearl-nath"
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      product: {
        slug: string;
        priceInr: number;
        images: Array<{ sortOrder: number }>;
        variants: Array<{ sku: string; inStock: boolean; availableQuantity: number }>;
        inStock: boolean;
        availableQuantity: number;
      };
    };
    assert.equal(body.ok, true);
    assert.equal(body.product.slug, "peshwai-pearl-nath");
    assert.equal(body.product.priceInr, 18500);
    assert.deepEqual(
      body.product.images.map((i) => i.sortOrder),
      [1, 2]
    );
    assert.equal(body.product.variants.length, 2);
    assert.equal(body.product.availableQuantity, 3);
    assert.equal(body.product.inStock, true);
    assert.equal(JSON.stringify(body).includes("reservedQuantity"), false);
  } finally {
    ctx.close();
  }
});

test("SF-PDET-002: Rejects unknown, inactive product, and active product in inactive category with 404", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const unknown = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products/does-not-exist"
    );
    assert.equal(unknown.status, 404);

    const inactiveProd = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products/draft-hidden-nath"
    );
    assert.equal(inactiveProd.status, 404);

    const inactiveCat = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products/hidden-by-inactive-category"
    );
    assert.equal(inactiveCat.status, 404);
  } finally {
    ctx.close();
  }
});

test("SF-PDET-003: Hides price on product detail in catalogue_only mode and isolates identical slugs across tenants", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const gammaRes = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/gamma-cat/products/catalogue-only-ring"
    );
    assert.equal(gammaRes.status, 200);
    const gammaBody = (await gammaRes.json()) as {
      priceVisible: boolean;
      product: { priceInr: number | null; originalPriceInr: number | null };
    };
    assert.equal(gammaBody.priceVisible, false);
    assert.equal(gammaBody.product.priceInr, null);
    assert.equal(gammaBody.product.originalPriceInr, null);

    const alphaShared = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products/shared-royal-piece"
    );
    const betaShared = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/beta-atelier/products/shared-royal-piece"
    );
    const alphaBody = (await alphaShared.json()) as { product: { code: string; name: string } };
    const betaBody = (await betaShared.json()) as { product: { code: string; name: string } };
    assert.equal(alphaBody.product.code, "AJ-NATH-03");
    assert.equal(betaBody.product.code, "BA-SAR-01");
  } finally {
    ctx.close();
  }
});
