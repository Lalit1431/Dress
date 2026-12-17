import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { demoJewelleryClientConfig } from "../clients/demo-jewellery/client.config.ts";
import { applyBrandCustomization, THEME_PRESETS } from "../config/brand.config.ts";
import { getPackageFeatures } from "../config/features.config.ts";
import {
  resolveCategoryJewelleryLine,
  resolveJewelleryConfig,
  resolveProductJewelleryLine,
} from "../lib/storefront/jewellery-helpers.ts";
import type { SerializedStorefrontPayload } from "../lib/storefront/tenant-data.ts";
import { PlatformProvider } from "../components/shared/providers/PlatformProvider.tsx";
import { StoreProvider } from "../components/shared/providers/StoreProvider.tsx";
import { HomePageRouter } from "../components/shared/routing/HomePageRouter.tsx";

function buildJewelleryPayload(
  overrides: Partial<SerializedStorefrontPayload> = {}
): SerializedStorefrontPayload {
  const pkg = overrides.packageType ?? "premium";
  return {
    source: "d1_tenant",
    mode: "production",
    tenantId: "tenant_jewel_test",
    tenantSlug: "zaveri-jewels",
    trustedHostname: "zaveriheritage.example",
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

test("demoJewelleryClientConfig assets exist on disk and cover both Luxury & Fashion lines", () => {
  const publicDir = path.resolve(process.cwd(), "public");
  const referenced = new Set<string>();

  for (const cat of demoJewelleryClientConfig.categories) {
    referenced.add(cat.image);
  }
  for (const occ of demoJewelleryClientConfig.occasions) {
    referenced.add(occ.image);
  }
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
    const abs = path.join(publicDir, rel.replace(/^\//, ""));
    assert.ok(fs.existsSync(abs), `Missing jewellery image asset: ${rel}`);
  }

  const luxuryCats = demoJewelleryClientConfig.categories.filter(
    (c) => resolveCategoryJewelleryLine(c) === "luxury"
  );
  const fashionCats = demoJewelleryClientConfig.categories.filter(
    (c) => resolveCategoryJewelleryLine(c) === "fashion"
  );
  assert.deepEqual(
    luxuryCats.map((c) => c.slug),
    ["gold-jewellery", "diamond-jewellery", "bridal-jewellery"]
  );
  assert.deepEqual(
    fashionCats.map((c) => c.slug),
    ["artificial-jewellery", "oxidised-jewellery", "western-jewellery"]
  );

  const luxuryProducts = demoJewelleryClientConfig.products.filter(
    (p) => resolveProductJewelleryLine(p) === "luxury"
  );
  const fashionProducts = demoJewelleryClientConfig.products.filter(
    (p) => resolveProductJewelleryLine(p) === "fashion"
  );
  assert.ok(luxuryProducts.length >= 4);
  assert.ok(fashionProducts.length >= 4);
});

test("Jewellery theme preset provides Ivory, Champagne Gold & Emerald and supports customization", () => {
  const preset = THEME_PRESETS.find((p) => p.id === "jewellery-ivory-emerald-gold");
  assert.ok(preset, "Ivory, Champagne Gold & Emerald preset exists");
  assert.equal(preset.colors.primary, "#134E3A");
  assert.equal(preset.colors.accent, "#C8A45D");
  assert.equal(preset.colors.background, "#FAF7F0");

  const customized = applyBrandCustomization(demoJewelleryClientConfig.brand, {
    businessName: "Aurelia Fine Jewels",
    primaryColor: "#0F3D2E",
    accentColor: "#D4AF37",
  });
  assert.equal(customized.businessName, "Aurelia Fine Jewels");
  assert.equal(customized.colors.primary, "#0F3D2E");
  assert.equal(customized.colors.accent, "#D4AF37");
  assert.equal(demoJewelleryClientConfig.brand.businessName, "Zaveri Heritage Jewels");
});

test("HomePageRouter renders distinct Jewellery template across both, luxury-only & fashion-only modes", () => {
  const renderStore = (payload: SerializedStorefrontPayload) =>
    renderToStaticMarkup(
      React.createElement(
        PlatformProvider,
        { initialStorefront: payload },
        React.createElement(StoreProvider, null, React.createElement(HomePageRouter))
      )
    );

  // Both Luxury & Fashion Jewellery
  const htmlBoth = renderStore(buildJewelleryPayload());
  assert.ok(htmlBoth.includes('data-package-view="jewellery"'));
  assert.ok(htmlBoth.includes('data-jewellery-style="both"'));
  assert.ok(htmlBoth.includes("Gold · Diamond · Bridal"));
  assert.ok(htmlBoth.includes("Artificial · Oxidised · Western"));
  assert.ok(htmlBoth.includes('id="jewellery-atelier"'));

  // Luxury Only
  const htmlLuxury = renderStore(
    buildJewelleryPayload({
      brand: {
        ...demoJewelleryClientConfig.brand,
        homepage: {
          ...demoJewelleryClientConfig.brand.homepage,
          jewelleryTemplate: {
            ...demoJewelleryClientConfig.brand.homepage.jewelleryTemplate!,
            styleMode: "luxury",
          },
        },
      },
    })
  );
  assert.ok(htmlLuxury.includes('data-jewellery-style="luxury"'));
  assert.ok(htmlLuxury.includes("Gold Jewellery"));
  assert.equal(htmlLuxury.includes("Artificial · Oxidised · Western"), false);

  // Fashion Only
  const htmlFashion = renderStore(
    buildJewelleryPayload({
      brand: {
        ...demoJewelleryClientConfig.brand,
        homepage: {
          ...demoJewelleryClientConfig.brand.homepage,
          jewelleryTemplate: {
            ...demoJewelleryClientConfig.brand.homepage.jewelleryTemplate!,
            styleMode: "fashion",
          },
        },
      },
    })
  );
  assert.ok(htmlFashion.includes('data-jewellery-style="fashion"'));
  assert.ok(htmlFashion.includes("Oxidised Jewellery"));
  assert.equal(htmlFashion.includes("Gold · Diamond · Bridal"), false);

  // Basic entitlements with jewellery design still hides premium sections via FeatureGate
  const htmlBasicJewellery = renderStore(
    buildJewelleryPayload({
      packageType: "basic",
      enabledFeatures: getPackageFeatures("basic"),
    })
  );
  assert.ok(htmlBasicJewellery.includes('data-package-view="jewellery"'));
  assert.equal(htmlBasicJewellery.includes('id="jewellery-atelier"'), false);
  assert.equal(htmlBasicJewellery.includes('id="instagram"'), false);
});
