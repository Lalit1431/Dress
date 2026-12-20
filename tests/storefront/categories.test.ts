import assert from "node:assert/strict";
import test from "node:test";
import { callStorefrontWorker, setupStorefrontTestContext } from "./fixtures.ts";

test("SF-CAT-001: Returns only active categories sorted by sortOrder with active product counts", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/categories");
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      tenantSlug: string;
      items: Array<{
        slug: string;
        title: string;
        sortOrder: number;
        activeProductCount: number;
      }>;
    };
    assert.equal(body.ok, true);
    assert.equal(body.tenantSlug, "alpha-jewels");
    assert.deepEqual(
      body.items.map((c) => c.slug),
      ["nath", "thushi", "bangles"]
    );
    // nath has 2 active products (prod_alpha_1, prod_alpha_3) and 1 inactive (prod_alpha_inactive)
    assert.equal(body.items[0].activeProductCount, 2);
    // thushi has 1 active product
    assert.equal(body.items[1].activeProductCount, 1);
    // bangles is an empty active category
    assert.equal(body.items[2].activeProductCount, 0);
  } finally {
    ctx.close();
  }
});

test("SF-CAT-002: Excludes inactive categories even when they contain active products", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/categories");
    assert.equal(res.status, 200);
    const body = (await res.json()) as { items: Array<{ slug: string }> };
    assert.equal(body.items.some((c) => c.slug === "archived-gems"), false);
  } finally {
    ctx.close();
  }
});
