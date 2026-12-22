import assert from "node:assert/strict";
import test from "node:test";
import { callStorefrontWorker, setupStorefrontTestContext } from "./fixtures.ts";

test("SF-PROD-001: Lists only active products belonging to active categories with ordered images & stock", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/products");
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      priceVisible: boolean;
      items: Array<{
        slug: string;
        images: Array<{ sortOrder: number }>;
        inStock: boolean;
        availableQuantity: number;
      }>;
      pagination: { page: number; pageSize: number; total: number };
    };
    assert.equal(body.ok, true);
    assert.equal(body.priceVisible, true);
    assert.equal(body.pagination.pageSize, 24);
    assert.equal(body.pagination.total, 3);
    assert.deepEqual(
      body.items.map((p) => p.slug),
      ["shared-royal-piece", "kolhapuri-thushi-set", "peshwai-pearl-nath"]
    );

    const nath = body.items.find((p) => p.slug === "peshwai-pearl-nath")!;
    assert.deepEqual(
      nath.images.map((i) => i.sortOrder),
      [1, 2]
    );
    assert.equal(nath.inStock, true);
    assert.equal(nath.availableQuantity, 3);

    const thushi = body.items.find((p) => p.slug === "kolhapuri-thushi-set")!;
    assert.equal(thushi.inStock, false);
    assert.equal(thushi.availableQuantity, 0);
  } finally {
    ctx.close();
  }
});

test("SF-PROD-002: Supports category, search, newArrival, bestSeller, trending, combined filters, and empty results", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const catRes = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?category=nath"
    );
    const catBody = (await catRes.json()) as { items: Array<{ slug: string }> };
    assert.equal(catBody.items.length, 2);

    const searchRes = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?q=kolhapuri"
    );
    const searchBody = (await searchRes.json()) as { items: Array<{ slug: string }> };
    assert.deepEqual(
      searchBody.items.map((i) => i.slug),
      ["kolhapuri-thushi-set"]
    );

    const comboRes = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?newArrival=true&trending=true"
    );
    const comboBody = (await comboRes.json()) as { items: Array<{ slug: string }> };
    assert.deepEqual(
      comboBody.items.map((i) => i.slug),
      ["shared-royal-piece"]
    );

    const bestRes = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?bestSeller=true&sort=price_asc"
    );
    const bestBody = (await bestRes.json()) as { items: Array<{ slug: string }> };
    assert.deepEqual(
      bestBody.items.map((i) => i.slug),
      ["peshwai-pearl-nath", "kolhapuri-thushi-set"]
    );

    const emptyRes = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?q=nonexistent-sku-xyz"
    );
    const emptyBody = (await emptyRes.json()) as { items: unknown[]; pagination: { total: number } };
    assert.equal(emptyBody.items.length, 0);
    assert.equal(emptyBody.pagination.total, 0);
  } finally {
    ctx.close();
  }
});

test("SF-PROD-003: Enforces pagination bounds, price sorting, and rejects invalid query params", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const descRes = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?sort=price_desc&page=1&pageSize=2"
    );
    assert.equal(descRes.status, 200);
    const descBody = (await descRes.json()) as {
      items: Array<{ slug: string }>;
      pagination: { page: number; pageSize: number; total: number; totalPages: number };
    };
    assert.deepEqual(
      descBody.items.map((i) => i.slug),
      ["kolhapuri-thushi-set", "peshwai-pearl-nath"]
    );
    assert.equal(descBody.pagination.totalPages, 2);

    const maxPageRes = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?pageSize=500"
    );
    const maxPageBody = (await maxPageRes.json()) as { pagination: { pageSize: number } };
    assert.equal(maxPageBody.pagination.pageSize, 100);

    const badPage = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?page=0"
    );
    assert.equal(badPage.status, 400);

    const badSort = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?sort=invalid_sort"
    );
    assert.equal(badSort.status, 400);
  } finally {
    ctx.close();
  }
});

test("SF-PROD-004: Hides prices when businessMode is catalogue_only", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(ctx.env, "/api/v1/storefront/gamma-cat/products");
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      priceVisible: boolean;
      items: Array<{ priceInr: number | null; originalPriceInr: number | null; priceVisible: boolean }>;
    };
    assert.equal(body.priceVisible, false);
    assert.equal(body.items[0].priceVisible, false);
    assert.equal(body.items[0].priceInr, null);
    assert.equal(body.items[0].originalPriceInr, null);
  } finally {
    ctx.close();
  }
});

test("SF-PROD-005: Supports fabric/size/color filters, returns active facets, and includes public variants", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const allRes = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/products");
    assert.equal(allRes.status, 200);
    const allBody = (await allRes.json()) as {
      items: Array<{
        slug: string;
        variants?: Array<{ sku: string; size: string; colorName: string; inStock: boolean; availableQuantity: number }>;
      }>;
      facets?: { fabrics: string[]; sizes: string[]; colors: string[] };
    };
    assert.ok(allBody.facets, "Expected facets in public products response");
    assert.ok(allBody.facets.fabrics.includes("22K Gold"));
    assert.ok(!allBody.facets.fabrics.includes("Kanjivaram Silk"), "Cross-tenant fabric leaked into facets");
    assert.ok(!allBody.facets.fabrics.includes("Silver"), "Inactive-category fabric leaked into facets");
    assert.ok(allBody.facets.sizes.includes("18 inch"));
    assert.ok(allBody.facets.colors.includes("Antique Gold"));
    assert.ok(!allBody.facets.colors.includes("Maroon"), "Cross-tenant color leaked into facets");

    const nath = allBody.items.find((i) => i.slug === "peshwai-pearl-nath");
    assert.ok(nath && Array.isArray(nath.variants) && nath.variants.length === 2);
    assert.equal(JSON.stringify(nath).includes("reservedQuantity"), false);

    const byFabric = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?fabric=22k%20gold"
    );
    const byFabricBody = (await byFabric.json()) as { items: Array<{ slug: string }> };
    assert.deepEqual(
      byFabricBody.items.map((i) => i.slug),
      ["kolhapuri-thushi-set"]
    );

    const bySize = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?size=18%20inch"
    );
    const bySizeBody = (await bySize.json()) as { items: Array<{ slug: string }> };
    assert.deepEqual(
      bySizeBody.items.map((i) => i.slug),
      ["kolhapuri-thushi-set"]
    );

    const byColor = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?color=Gold"
    );
    const byColorBody = (await byColor.json()) as { items: Array<{ slug: string }> };
    assert.deepEqual(
      byColorBody.items.map((i) => i.slug),
      ["peshwai-pearl-nath"]
    );
  } finally {
    ctx.close();
  }
});

test("SF-PROD-006: Batch ids lookup rejects fabric, size, and color incompatible filters", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    for (const param of ["fabric=Silk", "size=M", "color=Red"]) {
      const res = await callStorefrontWorker(
        ctx.env,
        `/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_nath&${param}`
      );
      assert.equal(res.status, 400);
      const body = (await res.json()) as { code: string };
      assert.equal(body.code, "INCOMPATIBLE_BATCH_PARAMS");
    }
  } finally {
    ctx.close();
  }
});
