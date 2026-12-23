import assert from "node:assert/strict";
import test from "node:test";
import {
  callStorefrontWorker,
  loginStoreOwner,
  setupEntitlementsTestContext,
} from "./fixtures.ts";

const COMMON_MANAGEMENT_FEATURES = [
  "adminDashboard",
  "productManagement",
  "categoryManagement",
  "inventoryManagement",
  "websiteManagement",
  "whatsappEnquiry",
];

test("ENT-CTX-001: Starter (basic), Business (premium), and Premium (advanced) all expose common Store Admin features", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    for (const [email, expectedPkg] of [
      ["starter@test.example", "starter"],
      ["business@test.example", "business"],
      ["premium@test.example", "premium"],
    ] as const) {
      const { res: loginRes, cookies } = await loginStoreOwner(ctx.env, email);
      assert.equal(loginRes.status, 200);

      const ctxRes = await callStorefrontWorker(ctx.env, "/api/store-admin/context", {
        method: "GET",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
      });
      assert.equal(ctxRes.status, 200);
      const body = (await ctxRes.json()) as {
        tenant: { packageId: string };
        enabledFeatures: string[];
      };
      assert.equal(body.tenant.packageId, expectedPkg);
      for (const feat of COMMON_MANAGEMENT_FEATURES) {
        assert.equal(
          body.enabledFeatures.includes(feat),
          true,
          `Expected '${feat}' to be enabled on '${expectedPkg}'`
        );
      }
    }
  } finally {
    ctx.close();
  }
});

test("ENT-CTX-002: Package-specific feature restrictions remain enforced for Starter, Business, and Premium", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    const starter = await loginStoreOwner(ctx.env, "starter@test.example");
    const starterCtx = (await (
      await callStorefrontWorker(ctx.env, "/api/store-admin/context", {
        method: "GET",
        host: "store-admin.webbharari.in",
        sessionToken: starter.cookies.sessionToken,
      })
    ).json()) as { enabledFeatures: string[] };
    assert.equal(starterCtx.enabledFeatures.includes("megaMenu"), false);
    assert.equal(starterCtx.enabledFeatures.includes("wishlist"), false);
    assert.equal(starterCtx.enabledFeatures.includes("paymentGateway"), false);

    const business = await loginStoreOwner(ctx.env, "business@test.example");
    const businessCtx = (await (
      await callStorefrontWorker(ctx.env, "/api/store-admin/context", {
        method: "GET",
        host: "store-admin.webbharari.in",
        sessionToken: business.cookies.sessionToken,
      })
    ).json()) as { enabledFeatures: string[] };
    assert.equal(businessCtx.enabledFeatures.includes("megaMenu"), true);
    assert.equal(businessCtx.enabledFeatures.includes("wishlist"), true);
    assert.equal(businessCtx.enabledFeatures.includes("paymentGateway"), false);

    const premium = await loginStoreOwner(ctx.env, "premium@test.example");
    const premiumCtx = (await (
      await callStorefrontWorker(ctx.env, "/api/store-admin/context", {
        method: "GET",
        host: "store-admin.webbharari.in",
        sessionToken: premium.cookies.sessionToken,
      })
    ).json()) as { enabledFeatures: string[] };
    assert.equal(premiumCtx.enabledFeatures.includes("paymentGateway"), true);
    assert.equal(premiumCtx.enabledFeatures.includes("orderManagement"), true);
    assert.equal(premiumCtx.enabledFeatures.includes("salesAnalytics"), true);
  } finally {
    ctx.close();
  }
});

test("ENT-CTX-003: catalogue_only businessMode remains independent of Store Admin management permissions", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    const { cookies } = await loginStoreOwner(ctx.env, "catonly@test.example");
    const ctxRes = await callStorefrontWorker(ctx.env, "/api/store-admin/context", {
      method: "GET",
      host: "store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
    });
    assert.equal(ctxRes.status, 200);
    const body = (await ctxRes.json()) as {
      tenant: { businessMode: string };
      enabledFeatures: string[];
    };
    assert.equal(body.tenant.businessMode, "catalogue_only");
    assert.equal(body.enabledFeatures.includes("whatsappEnquiry"), false);
    assert.equal(body.enabledFeatures.includes("adminDashboard"), true);
    assert.equal(body.enabledFeatures.includes("productManagement"), true);
    assert.equal(body.enabledFeatures.includes("categoryManagement"), true);
    assert.equal(body.enabledFeatures.includes("inventoryManagement"), true);
    assert.equal(body.enabledFeatures.includes("websiteManagement"), true);
  } finally {
    ctx.close();
  }
});
