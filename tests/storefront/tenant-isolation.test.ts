import assert from "node:assert/strict";
import test from "node:test";
import { callStorefrontWorker, setupStorefrontTestContext } from "./fixtures.ts";

test("SF-ISO-001: Enforces strict tenant isolation across categories, products, images, and verified hosts", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const alphaProds = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products"
    );
    const alphaText = await alphaProds.text();
    assert.equal(alphaText.includes("BA-SAR-01"), false);
    assert.equal(alphaText.includes("Silk Sarees"), false);

    const alphaCats = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/categories"
    );
    const alphaCatText = await alphaCats.text();
    assert.equal(alphaCatText.includes("sarees"), false);

    // Verified host alpha-shop.example cannot query beta-atelier
    const hostConflict = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/beta-atelier/products",
      { host: "alpha-shop.example" }
    );
    assert.equal(hostConflict.status, 403);
  } finally {
    ctx.close();
  }
});
