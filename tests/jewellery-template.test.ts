import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import React from "../webbharari-website/node_modules/react/index.js";
import { renderToStaticMarkup } from "../webbharari-website/node_modules/react-dom/server.js";
import { demoJewelleryClientConfig } from "../webbharari-website/src/clients/demo-jewellery/client.config.ts";
import { applyBrandCustomization, THEME_PRESETS } from "../webbharari-website/src/config/brand.config.ts";
import { getPackageFeatures } from "../webbharari-website/src/config/features.config.ts";
import { resolveJewelleryConfig } from "../webbharari-website/src/lib/storefront/jewellery-helpers.ts";
import {
  applyBusinessModeToEntitlements,
  resolveTenantTemplateSelection,
  TEMPLATE_METADATA_REGISTRY,
} from "../webbharari-website/src/lib/templates/metadata.ts";
import type { SerializedStorefrontPayload } from "../webbharari-website/src/lib/storefront/tenant-data.ts";
import { PlatformProvider } from "../webbharari-website/src/components/shared/providers/PlatformProvider.tsx";
import { StoreProvider } from "../webbharari-website/src/components/shared/providers/StoreProvider.tsx";
import { HomePageRouter } from "../webbharari-website/src/components/shared/routing/HomePageRouter.tsx";

function buildJewelleryPayload(
  overrides: Partial<SerializedStorefrontPayload> = {}
): SerializedStorefrontPayload {
  const pkg = overrides.packageType ?? "business";
  return {
    source: "d1_tenant",
    mode: "production",
    tenantId: "tenant_shine_test",
    tenantSlug: "shine-bridal-jewellery",
    trustedHostname: "shinebridaljewellery.example",
    packageType: pkg,
    designVariant: "jewellery",
    enabledFeatures: getPackageFeatures(pkg),
    brand: demoJewelleryClientConfig.brand,
    categories: demoJewelleryClientConfig.categories,
    occasions: demoJewelleryClientConfig.occasions,
    products: demoJewelleryClientConfig.products,
    instagramPosts: demoJewelleryClientConfig.brand.homepage.instagramPosts,
    brandHighlights: [],
    policies: {},
    ...overrides,
  };
}

test("Shine Jewellery demo config assets exist on disk and contain zero clothing/legacy leaks", () => {
  const publicDirs = [
    path.resolve(process.cwd(), "clients", "demo-jewellery", "public"),
    path.resolve(process.cwd(), "webbharari-website", "public"),
  ];
  const referenced = new Set<string>();

  for (const cat of demoJewelleryClientConfig.categories) referenced.add(cat.image);
  for (const occ of demoJewelleryClientConfig.occasions) referenced.add(occ.image);
  for (const prod of demoJewelleryClientConfig.products) {
    for (const img of prod.images) referenced.add(img);
  }
  for (const post of demoJewelleryClientConfig.brand.homepage.instagramPosts) {
    referenced.add(post.image);
  }
  const jCfg = resolveJewelleryConfig(demoJewelleryClientConfig.brand);
  referenced.add(jCfg.luxuryHeroImage);
  referenced.add(jCfg.fashionHeroImage);
  referenced.add(jCfg.atelierBannerImage);

  for (const rel of referenced) {
    const cleanRel = rel.replace(/^\//, "");
    assert.ok(
      publicDirs.some((dir) => fs.existsSync(path.join(dir, cleanRel))),
      `Missing jewellery image asset: ${rel}`
    );
  }

  assert.equal(demoJewelleryClientConfig.clientId, "shine-bridal-jewellery");
  assert.equal(demoJewelleryClientConfig.brand.businessName, "Rajwada Jewellery");
  assert.equal(demoJewelleryClientConfig.brand.businessNameMr, "राजवाडा ज्वेलरी");
  assert.equal(
    demoJewelleryClientConfig.brand.social.instagramUrl,
    "https://www.instagram.com/shinebridaljewellary_/"
  );

  const expectedSlugs = [
    "nath",
    "thushi",
    "tanmani",
    "kolhapuri-saaj",
    "mangalsutra",
    "bangles",
    "earrings",
    "bridal-jewellery-sets",
    "traditional-necklaces",
  ];
  assert.deepEqual(
    demoJewelleryClientConfig.categories.map((c) => c.slug),
    expectedSlugs
  );

  const serializedBrand = JSON.stringify(demoJewelleryClientConfig.brand).toLowerCase();
  assert.equal(serializedBrand.includes("designer dresses"), false);
  assert.equal(serializedBrand.includes("zaveri"), false);
  assert.equal(serializedBrand.includes("lehenga"), false);
  assert.equal(serializedBrand.includes("anarkali"), false);
});

test("Royal Maharashtrian theme preset and jewellery-maison@2.0.0 registry metadata", () => {
  const royal = THEME_PRESETS.find((p) => p.id === "royal-maharashtrian");
  assert.ok(royal, "royal-maharashtrian preset exists");
  assert.equal(royal.colors.primary, "#541522");
  assert.equal(royal.colors.accent, "#C5A059");
  assert.equal(royal.colors.background, "#FFF8EC");
  assert.equal(royal.colors.secondary, "#123D30");
  assert.equal(royal.colors.text, "#171717");

  const entry = TEMPLATE_METADATA_REGISTRY["jewellery-maison"];
  assert.equal(entry.defaultVersion, "2.0.0");
  assert.equal(entry.defaultThemeId, "royal-maharashtrian");
  assert.ok(entry.versions["1.0.0"]);
  assert.equal(entry.versions["2.0.0"].rollbackVersion, "1.0.0");

  const customized = applyBrandCustomization(demoJewelleryClientConfig.brand, {
    businessName: "Aurelia Fine Jewels",
    primaryColor: "#0F3D2E",
    accentColor: "#D4AF37",
  });
  assert.equal(customized.businessName, "Aurelia Fine Jewels");
  assert.equal(demoJewelleryClientConfig.brand.businessName, "Rajwada Jewellery");
});

test("HomePageRouter renders jewellery-maison@2.0.0 by default, preserves v1.0.0 rollback, and enforces catalogue_whatsapp", () => {
  const renderStore = (payload: SerializedStorefrontPayload) =>
    renderToStaticMarkup(
      React.createElement(
        PlatformProvider,
        { initialStorefront: payload },
        React.createElement(StoreProvider, null, React.createElement(HomePageRouter))
      )
    );

  // Default v2.0.0 Royal Maharashtrian Bridal experience
  const resolvedV2 = resolveTenantTemplateSelection({
    tenantId: "tenant_shine_test",
    industryType: "jewellery",
    packageType: "business",
    entitledFeatures: getPackageFeatures("business"),
    businessMode: "catalogue_whatsapp",
  });
  assert.equal(resolvedV2.templateId, "jewellery-maison");
  assert.equal(resolvedV2.templateVersion, "2.0.0");
  assert.equal(resolvedV2.businessMode, "catalogue_whatsapp");

  // Verify server-side entitlement stripping for catalogue_whatsapp
  const effectiveFeatures = applyBusinessModeToEntitlements(
    getPackageFeatures("premium"),
    "catalogue_whatsapp"
  );
  assert.equal(effectiveFeatures.includes("shoppingCart"), false);
  assert.equal(effectiveFeatures.includes("paymentGateway"), false);
  assert.equal(effectiveFeatures.includes("customerAuth"), false);
  assert.equal(effectiveFeatures.includes("whatsappEnquiry"), true);

  const htmlV2 = renderStore(
    buildJewelleryPayload({
      resolvedTemplate: resolvedV2,
      enabledFeatures: effectiveFeatures,
    })
  );
  assert.ok(htmlV2.includes('data-template-version="2.0.0"'));
  assert.ok(htmlV2.includes("Rajwada Jewellery"));
  assert.ok(htmlV2.includes("Kolhapuri Saaj"));
  assert.equal(htmlV2.includes("Add to Bag"), false);

  // Preserved v1.0.0 backward compatibility for pinned tenants
  const resolvedV1 = resolveTenantTemplateSelection({
    tenantId: "tenant_legacy_jewel",
    industryType: "jewellery",
    packageType: "business",
    entitledFeatures: getPackageFeatures("business"),
    templateId: "jewellery-maison",
    templateVersion: "1.0.0",
  });
  assert.equal(resolvedV1.templateVersion, "1.0.0");

  const htmlV1 = renderStore(
    buildJewelleryPayload({
      resolvedTemplate: resolvedV1,
    })
  );
  assert.ok(htmlV1.includes('data-template-version="1.0.0"'));
});
