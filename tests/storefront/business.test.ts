import assert from "node:assert/strict";
import test from "node:test";
import { callStorefrontWorker, setupStorefrontTestContext } from "./fixtures.ts";

test("SF-BIZ-001: Returns active tenant business info, branding, contact projection, homepage, SEO, and policies", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/business");
    assert.equal(res.status, 200);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.ok, true);

    const tenant = body.tenant as Record<string, unknown>;
    assert.equal(tenant.slug, "alpha-jewels");
    assert.equal(tenant.businessName, "Alpha Jewels");
    assert.equal(tenant.industryType, "jewellery");
    assert.equal(tenant.packageId, "business");
    assert.equal(tenant.businessMode, "catalogue_whatsapp");
    assert.deepEqual(tenant.supportedLocales, ["en", "mr"]);

    const brand = body.brand as Record<string, unknown>;
    assert.equal(brand.businessName, "Alpha Royal Jewels");
    assert.equal(brand.tagline, "Handcrafted Bridal Heritage");
    assert.equal(
      brand.logoUrl,
      `/api/public/media?key=${encodeURIComponent(ctx.keys.alphaLogoKey)}`
    );

    const contact = body.contact as Record<string, unknown>;
    assert.equal(contact.email, "hello@alphajewels.example");
    assert.equal(contact.whatsappDigits, "919876543210");
    assert.equal(contact.address, "MG Road, Pune");
    assert.equal((contact.social as Record<string, unknown>).instagramUrl, "https://instagram.com/alphajewels");

    const seo = body.seo as Record<string, unknown>;
    assert.equal(seo.title, "Alpha Royal Jewels | Pune");
    assert.equal((body.policies as Record<string, unknown>).shippingNote, "Insured delivery across India");
  } finally {
    ctx.close();
  }
});

test("SF-BIZ-002: Excludes private ownerName, internal tenant ID, and subscription billing details", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/business");
    assert.equal(res.status, 200);
    const rawText = await res.text();
    const parsed = JSON.parse(rawText) as {
      tenant: Record<string, unknown>;
      brand: Record<string, unknown>;
    };
    assert.equal("id" in parsed.tenant, false);
    assert.equal("logoR2Key" in parsed.brand, false);
    assert.equal(rawText.includes("INTERNAL_SECRET_OWNER_NAME"), false);
    assert.equal(rawText.includes("sub_alpha"), false);
    assert.equal(rawText.includes("setupFeePaidInr"), false);
    assert.equal(rawText.includes("monthlyFeeInr"), false);
    assert.equal(rawText.includes("alpha-owner@test.example"), false);
  } finally {
    ctx.close();
  }
});

test("SF-BIZ-003: Returns package- and businessMode-filtered enabledFeatures", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const alphaRes = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/business");
    const alphaBody = (await alphaRes.json()) as { enabledFeatures: string[] };
    assert.equal(alphaBody.enabledFeatures.includes("whatsappEnquiry"), true);
    assert.equal(alphaBody.enabledFeatures.includes("shoppingCart"), false);

    const gammaRes = await callStorefrontWorker(ctx.env, "/api/v1/storefront/gamma-cat/business");
    const gammaBody = (await gammaRes.json()) as { enabledFeatures: string[] };
    assert.equal(gammaBody.enabledFeatures.includes("productCatalogue"), true);
    assert.equal(gammaBody.enabledFeatures.includes("whatsappEnquiry"), false);
  } finally {
    ctx.close();
  }
});

test("SF-BIZ-004: Gracefully handles active tenant with missing tenant_settings row", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(ctx.env, "/api/v1/storefront/noset-store/business");
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      tenant: { slug: string; businessName: string };
      brand: { businessName: string };
      contact: { email: string };
    };
    assert.equal(body.ok, true);
    assert.equal(body.tenant.slug, "noset-store");
    assert.equal(body.brand.businessName, "No Settings Store");
    assert.equal(body.contact.email, "");
  } finally {
    ctx.close();
  }
});
