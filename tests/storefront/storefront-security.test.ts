import assert from "node:assert/strict";
import test from "node:test";
import { callStorefrontWorker, setupStorefrontTestContext } from "./fixtures.ts";

test("SF-SEC-001: Rejects unknown, suspended, invalid-slug, and SQLi tenant parameters", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const unknown = await callStorefrontWorker(ctx.env, "/api/v1/storefront/no-such-store/business");
    assert.equal(unknown.status, 404);

    const suspended = await callStorefrontWorker(ctx.env, "/api/v1/storefront/susp-store/business");
    assert.equal(suspended.status, 404);

    const badSlug = await callStorefrontWorker(ctx.env, "/api/v1/storefront/bad_slug!/business");
    assert.equal(badSlug.status, 400);

    const sqliSlug = await callStorefrontWorker(
      ctx.env,
      `/api/v1/storefront/${encodeURIComponent("' OR 1=1 --")}/products`
    );
    assert.equal(sqliSlug.status, 400);

    const sqliSearch = await callStorefrontWorker(
      ctx.env,
      `/api/v1/storefront/alpha-jewels/products?q=${encodeURIComponent("' UNION SELECT * FROM users --")}`
    );
    assert.equal(sqliSearch.status, 200);
    const searchBody = (await sqliSearch.json()) as { items: unknown[] };
    assert.equal(searchBody.items.length, 0);
  } finally {
    ctx.close();
  }
});

test("SF-SEC-002: Enforces CORS allowlist, OPTIONS preflight, Cache-Control: no-store, and unauthenticated GET", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const optAllowed = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products",
      { method: "OPTIONS", origin: "http://localhost:4001" }
    );
    assert.equal(optAllowed.status, 204);
    assert.equal(optAllowed.headers.get("access-control-allow-origin"), "http://localhost:4001");

    const optDenied = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/alpha-jewels/products",
      { method: "OPTIONS", origin: "https://evil-attacker.example" }
    );
    assert.equal(optDenied.headers.get("access-control-allow-origin"), null);

    const getRes = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/business", {
      origin: "http://localhost:4001",
    });
    assert.equal(getRes.status, 200);
    assert.equal(getRes.headers.get("cache-control"), "no-store");
    assert.equal(getRes.headers.get("access-control-allow-origin"), "http://localhost:4001");
  } finally {
    ctx.close();
  }
});

test("SF-SEC-003: Blocks public storefront access when tenant subscription is cancelled", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(
      ctx.env,
      "/api/v1/storefront/cancelled-sub-store/business"
    );
    assert.equal(res.status, 403);
  } finally {
    ctx.close();
  }
});
