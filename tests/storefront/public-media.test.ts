import assert from "node:assert/strict";
import test from "node:test";
import { callStorefrontWorker, setupStorefrontTestContext } from "./fixtures.ts";

test("SF-MEDIA-001: Serves valid public product image, category image, and brand logo via ?tenant=&key=", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    for (const key of [ctx.keys.alphaProdImg1, ctx.keys.alphaCatKey, ctx.keys.alphaLogoKey]) {
      const res = await callStorefrontWorker(
        ctx.env,
        `/api/public/media?tenant=alpha-jewels&key=${encodeURIComponent(key)}`
      );
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    }
  } finally {
    ctx.close();
  }
});

test("SF-MEDIA-002: Rejects unknown key, unreferenced R2 key, cross-tenant key, and private document key", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const unknownKey = await callStorefrontWorker(
      ctx.env,
      `/api/public/media?tenant=alpha-jewels&key=${encodeURIComponent("tenants/ten_alpha/products/missing.webp")}`
    );
    assert.equal(unknownKey.status, 404);

    const unreferencedKey = await callStorefrontWorker(
      ctx.env,
      `/api/public/media?tenant=alpha-jewels&key=${encodeURIComponent(ctx.keys.alphaUnlinkedImg)}`
    );
    assert.equal(unreferencedKey.status, 404);

    const crossTenant = await callStorefrontWorker(
      ctx.env,
      `/api/public/media?tenant=alpha-jewels&key=${encodeURIComponent(ctx.keys.betaProdImg)}`
    );
    assert.equal(crossTenant.status, 403);

    const privateDoc = await callStorefrontWorker(
      ctx.env,
      `/api/public/media?tenant=alpha-jewels&key=${encodeURIComponent(ctx.keys.alphaPrivateDoc)}`
    );
    assert.equal(privateDoc.status, 403);
  } finally {
    ctx.close();
  }
});

test("SF-MEDIA-003: Blocks public media access to images belonging only to inactive/draft products", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const draftImgRes = await callStorefrontWorker(
      ctx.env,
      `/api/public/media?tenant=alpha-jewels&key=${encodeURIComponent(ctx.keys.alphaInactiveImg)}`
    );
    assert.equal(draftImgRes.status, 404);
  } finally {
    ctx.close();
  }
});

test("SF-MEDIA-004: Preserves verified-host backward compatibility and rejects conflicting host vs ?tenant=", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const hostCompat = await callStorefrontWorker(
      ctx.env,
      `/api/public/media?key=${encodeURIComponent(ctx.keys.alphaProdImg1)}`,
      { host: "alpha-shop.example" }
    );
    assert.equal(hostCompat.status, 200);

    const conflict = await callStorefrontWorker(
      ctx.env,
      `/api/public/media?tenant=beta-atelier&key=${encodeURIComponent(ctx.keys.betaProdImg)}`,
      { host: "alpha-shop.example" }
    );
    assert.equal(conflict.status, 403);
  } finally {
    ctx.close();
  }
});
