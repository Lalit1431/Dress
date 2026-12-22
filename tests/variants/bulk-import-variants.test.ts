import assert from "node:assert/strict";
import test from "node:test";
import {
  TEST_PASSWORD,
  callStorefrontWorker,
  extractAuthCookies,
  setupStorefrontTestContext,
} from "../storefront/fixtures.ts";

test("VAR-API-001: bulk-import-variants upserts variants, enforces reserved stock & cross-tenant isolation, and supports combined colour+size filtering", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const loginRes = await callStorefrontWorker(ctx.env, "/api/auth/login", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      body: {
        email: "alpha-owner@test.example",
        password: TEST_PASSWORD,
        portal: "store_admin",
      },
    });
    assert.equal(loginRes.status, 200);
    const cookies = extractAuthCookies(loginRes);

    // Seed two variants on existing alpha product (AJ-NATH-01)
    const prodRes = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products/peshwai-pearl-nath"
    );
    assert.equal(prodRes.status, 200);
    const prodBody = (await prodRes.json()) as {
      product: { id: string; code: string; priceInr: number };
    };
    const parentSku = prodBody.product.code;

    const impRes = await callStorefrontWorker(
      ctx.env,
      "/api/store-admin/products/bulk-import-variants",
      {
        method: "POST",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: {
          items: [
            {
              productSku: parentSku,
              variantSku: `${parentSku}-PINK-S`,
              colourName: "Pink",
              colourHex: "#EC4899",
              size: "S",
              priceInr: prodBody.product.priceInr + 500,
              inventory: 7,
              lowStockThreshold: 2,
              imageReferences: [],
              isActive: true,
            },
            {
              productSku: parentSku,
              variantSku: `${parentSku}-PEACH-M`,
              colourName: "Peach",
              colourHex: "#FDBA74",
              size: "M",
              priceInr: prodBody.product.priceInr + 900,
              inventory: 4,
              lowStockThreshold: 2,
              imageReferences: [],
              isActive: true,
            },
            {
              productSku: "NON-EXISTENT-SKU",
              variantSku: "BAD-1",
              colourName: "Red",
              colourHex: "#DC2626",
              size: "L",
              inventory: 3,
              lowStockThreshold: 2,
              imageReferences: [],
              isActive: true,
            },
            {
              productSku: parentSku,
              variantSku: "XTENANT-1",
              colourName: "Blue",
              colourHex: "#2563EB",
              size: "XL",
              inventory: 2,
              lowStockThreshold: 2,
              imageReferences: ["tenants/ten_beta/products/stolen.jpg"],
              isActive: true,
            },
          ],
        },
      }
    );

    assert.equal(impRes.status, 200);
    const impBody = (await impRes.json()) as {
      upsertedCount: number;
      failedCount: number;
    };
    assert.equal(impBody.upsertedCount, 2);
    assert.equal(impBody.failedCount, 2);

    // Combined colour+size filter must match ONLY actual active combo (Pink+S matches, Pink+M does NOT)
    const matchRes = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?color=Pink&size=S"
    );
    const matchBody = (await matchRes.json()) as { items: Array<{ slug: string }> };
    assert.ok(matchBody.items.some((i) => i.slug === "peshwai-pearl-nath"));

    const noMatchRes = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?color=Pink&size=M"
    );
    const noMatchBody = (await noMatchRes.json()) as { items: Array<{ slug: string }> };
    assert.equal(
      noMatchBody.items.some((i) => i.slug === "peshwai-pearl-nath"),
      false
    );

    // Verify variant price override returned publicly without reservedQuantity
    const detailRes = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products/peshwai-pearl-nath"
    );
    const rawDetail = await detailRes.text();
    assert.equal(rawDetail.includes("reservedQuantity"), false);
    const detail = JSON.parse(rawDetail) as {
      product: { variants: Array<{ sku: string; priceInr: number; availableQuantity: number }> };
    };
    const pinkVar = detail.product.variants.find((v) => v.sku === `${parentSku}-PINK-S`);
    assert.ok(pinkVar);
    assert.equal(pinkVar.priceInr, prodBody.product.priceInr + 500);
    assert.equal(pinkVar.availableQuantity, 7);
  } finally {
    ctx.close();
  }
});
