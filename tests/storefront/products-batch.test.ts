import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { inventory, products } from "../../backend/src/database/schema.ts";
import { callStorefrontWorker, setupStorefrontTestContext } from "./fixtures.ts";

interface BatchProductItem {
  id: string;
  slug: string;
  name: string;
  priceInr: number | null;
  originalPriceInr: number | null;
  priceVisible: boolean;
  images: Array<{ url: string; sortOrder: number }>;
  inStock: boolean;
  availableQuantity: number;
  variants: Array<{
    sku: string;
    size: string;
    colorName: string;
    inStock: boolean;
    availableQuantity: number;
  }>;
}

interface BatchProductsResponse {
  ok: boolean;
  tenantSlug: string;
  businessMode: string;
  priceVisible: boolean;
  items: BatchProductItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

test("SF-BATCH-001: Single valid product ID returns matching product with Cache-Control: no-store", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1"
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const body = (await res.json()) as BatchProductsResponse;
    assert.equal(body.ok, true);
    assert.equal(body.items.length, 1);
    assert.equal(body.items[0].id, "prod_alpha_1");
    assert.equal(body.items[0].slug, "peshwai-pearl-nath");
    assert.deepEqual(
      body.items[0].images.map((i) => i.sortOrder),
      [1, 2]
    );
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-002: Multiple valid product IDs return all matching active products", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1,prod_alpha_2,prod_alpha_3"
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as BatchProductsResponse;
    assert.equal(body.items.length, 3);
    assert.equal(body.pagination.total, 3);
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-003: Duplicate IDs are deduplicated preserving first-seen order", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_2,prod_alpha_1,prod_alpha_2,prod_alpha_1"
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as BatchProductsResponse;
    assert.deepEqual(
      body.items.map((p) => p.id),
      ["prod_alpha_2", "prod_alpha_1"]
    );
    assert.equal(body.pagination.pageSize, 2);
    assert.equal(body.pagination.total, 2);
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-004: Preserves deterministic requested-ID ordering", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_3,prod_alpha_1,prod_alpha_2"
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as BatchProductsResponse;
    assert.deepEqual(
      body.items.map((p) => p.id),
      ["prod_alpha_3", "prod_alpha_1", "prod_alpha_2"]
    );
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-005: Unknown product IDs are omitted without disclosing exclusion reason", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?ids=prod_unknown_1,prod_unknown_2"
    );
    assert.equal(res.status, 200);
    const raw = await res.text();
    const body = JSON.parse(raw) as BatchProductsResponse;
    assert.equal(body.items.length, 0);
    assert.equal(body.pagination.total, 0);
    assert.equal(raw.includes("excluded"), false);
    assert.equal(raw.includes("reason"), false);
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-006: Inactive or deleted products are excluded", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    await ctx.db.delete(products).where(eq(products.id, "prod_alpha_3"));
    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_inactive,prod_alpha_3"
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as BatchProductsResponse;
    assert.equal(body.items.length, 0);
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-007: Products belonging to inactive categories are excluded", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_inact_cat"
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as BatchProductsResponse;
    assert.equal(body.items.length, 0);
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-008: Cross-tenant product IDs are strictly excluded", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?ids=prod_beta_shared,prod_gamma_1"
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as BatchProductsResponse;
    assert.equal(body.items.length, 0);
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-009: Mixed valid and unavailable IDs return only valid tenant-owned active items in requested order", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?ids=prod_beta_shared,prod_alpha_2,prod_alpha_inactive,prod_alpha_inact_cat,prod_unknown,prod_alpha_1"
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as BatchProductsResponse;
    assert.deepEqual(
      body.items.map((p) => p.id),
      ["prod_alpha_2", "prod_alpha_1"]
    );
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-010: Empty or malformed IDs are rejected with HTTP 400", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const badQueries = [
      "/api/v1/storefront/alpha-jewels/products?ids=",
      "/api/v1/storefront/alpha-jewels/products?ids=%20%20",
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1,,prod_alpha_2",
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1,",
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1,bad$id",
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1,../etc/passwd",
    ];
    for (const url of badQueries) {
      const res = await callStorefrontWorker(ctx.env, url);
      assert.equal(res.status, 400, `Expected 400 for ${url}`);
    }
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-011: Maximum 50-ID boundary succeeds", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const ids = [
      "prod_alpha_1",
      ...Array.from({ length: 49 }, (_, idx) => `synthetic_missing_${idx + 1}`),
    ];
    const res = await callStorefrontWorker(
      ctx.env,
      `/api/v1/storefront/alpha-jewels/products?ids=${ids.join(",")}`
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as BatchProductsResponse;
    assert.deepEqual(
      body.items.map((p) => p.id),
      ["prod_alpha_1"]
    );
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-012: More than 50 supplied IDs are rejected with HTTP 400 even with duplicates", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const ids = Array.from({ length: 51 }, () => "prod_alpha_1");
    const res = await callStorefrontWorker(
      ctx.env,
      `/api/v1/storefront/alpha-jewels/products?ids=${ids.join(",")}`
    );
    assert.equal(res.status, 400);
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-013: Reflects updated price and stock availability", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    await ctx.db
      .update(products)
      .set({ priceInr: 19999 })
      .where(eq(products.id, "prod_alpha_1"));
    await ctx.db
      .update(inventory)
      .set({ quantity: 10, reservedQuantity: 2 })
      .where(eq(inventory.id, "inv_alpha_1a"));

    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1"
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as BatchProductsResponse;
    assert.equal(body.items[0].priceInr, 19999);
    assert.equal(body.items[0].inStock, true);
    assert.equal(body.items[0].availableQuantity, 8);
    const v1 = body.items[0].variants.find((v) => v.sku === "AJ-NATH-01-FS");
    const v2 = body.items[0].variants.find((v) => v.sku === "AJ-NATH-01-RS");
    assert.equal(v1?.availableQuantity, 8);
    assert.equal(v1?.inStock, true);
    assert.equal(v2?.availableQuantity, 0);
    assert.equal(v2?.inStock, false);
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-014: Returns variant-level availability without exposing reservedQuantity", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1,prod_alpha_2"
    );
    assert.equal(res.status, 200);
    const raw = await res.text();
    assert.equal(raw.includes("reservedQuantity"), false);

    const body = JSON.parse(raw) as BatchProductsResponse;
    assert.ok(Array.isArray(body.items[0].variants));
    assert.equal(body.items[0].variants.length, 2);
    const v1 = body.items[0].variants.find((v) => v.sku === "AJ-NATH-01-FS");
    const v2 = body.items[0].variants.find((v) => v.sku === "AJ-NATH-01-RS");
    assert.ok(v1 && v2);
    assert.equal(v1.sku, "AJ-NATH-01-FS");
    assert.equal(v1.size, "Free Size");
    assert.equal(v1.colorName, "Gold");
    assert.equal(v1.inStock, true);
    assert.equal(v1.availableQuantity, 3);
    assert.equal("reservedQuantity" in v1, false);
    assert.equal(v2.sku, "AJ-NATH-01-RS");
    assert.equal(v2.size, "Small");
    assert.equal(v2.colorName, "Rose Gold");
    assert.equal(v2.inStock, false);
    assert.equal(v2.availableQuantity, 0);
    assert.equal("reservedQuantity" in v2, false);
    assert.equal(body.items[1].variants.length, 1);
    assert.equal(body.items[1].variants[0].availableQuantity, 0);
    assert.equal(body.items[1].variants[0].inStock, false);
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-015: Hides prices in catalogue_only business mode", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/gamma-cat/products?ids=prod_gamma_1"
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as BatchProductsResponse;
    assert.equal(body.priceVisible, false);
    assert.equal(body.items.length, 1);
    assert.equal(body.items[0].priceInr, null);
    assert.equal(body.items[0].originalPriceInr, null);
    assert.equal(body.items[0].priceVisible, false);
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-016: Rejects suspended tenant and cancelled subscription", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const suspRes = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/susp-store/products?ids=prod_alpha_1"
    );
    assert.equal(suspRes.status, 404);
    const suspBody = (await suspRes.json()) as { code: string };
    assert.equal(suspBody.code, "STOREFRONT_NOT_FOUND");

    const cancRes = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/cancelled-sub-store/products?ids=prod_alpha_1"
    );
    assert.equal(cancRes.status, 403);
    const cancBody = (await cancRes.json()) as { code: string };
    assert.equal(cancBody.code, "SUBSCRIPTION_CANCELLED");
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-017: Rejects incompatible query parameters alongside ids", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const incompatibleUrls = [
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1&page=1",
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1&pageSize=10",
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1&category=nath",
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1&q=pearl",
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1&sort=price_asc",
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1&newArrival=true",
    ];
    for (const url of incompatibleUrls) {
      const res = await callStorefrontWorker(ctx.env, url);
      assert.equal(res.status, 400, `Expected 400 for ${url}`);
    }
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-018: Preserves existing paginated products API backward compatibility when ids is absent", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products?page=1&pageSize=2&sort=price_asc"
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as BatchProductsResponse;
    assert.equal(body.pagination.page, 1);
    assert.equal(body.pagination.pageSize, 2);
    assert.equal(body.pagination.total, 3);
    assert.equal(body.pagination.totalPages, 2);
    assert.deepEqual(
      body.items.map((p) => p.slug),
      ["shared-royal-piece", "peshwai-pearl-nath"]
    );
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-019: Rejects repeated ids query parameters including identical values", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const urls = [
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1&ids=prod_alpha_2",
      "/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1&ids=prod_alpha_1",
    ];
    for (const url of urls) {
      const res = await callStorefrontWorker(ctx.env, url);
      assert.equal(res.status, 400, `Expected 400 for ${url}`);
      const body = (await res.json()) as { code: string };
      assert.equal(body.code, "DUPLICATE_IDS_PARAM");
    }
  } finally {
    ctx.close();
  }
});

test("SF-BATCH-020: Rejects empty or whitespace incompatible query parameters alongside ids", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const keys = [
      "page",
      "pageSize",
      "category",
      "q",
      "newArrival",
      "bestSeller",
      "trending",
      "sort",
    ];
    for (const key of keys) {
      for (const suffix of [`${key}=`, `${key}=%20%20`]) {
        const url = `/api/v1/storefront/alpha-jewels/products?ids=prod_alpha_1&${suffix}`;
        const res = await callStorefrontWorker(ctx.env, url);
        assert.equal(res.status, 400, `Expected 400 for ${url}`);
        const body = (await res.json()) as { code: string };
        assert.equal(body.code, "INCOMPATIBLE_BATCH_PARAMS");
      }
    }
  } finally {
    ctx.close();
  }
});
