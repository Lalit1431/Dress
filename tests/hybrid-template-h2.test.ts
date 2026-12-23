import assert from "node:assert/strict";
import test from "node:test";
import React from "../webbharari-website/node_modules/react/index.js";
import { renderToStaticMarkup } from "../webbharari-website/node_modules/react-dom/server.js";
import { demoJewelleryClientConfig } from "../webbharari-website/src/clients/demo-jewellery/client.config.ts";
import { designerDressesClientConfig } from "../webbharari-website/src/clients/designer-dresses/client.config.ts";
import { getPackageFeatures } from "../webbharari-website/src/config/features.config.ts";
import { resolveTenantTemplateSelection } from "../webbharari-website/src/lib/templates/metadata.ts";
import type { SerializedStorefrontPayload } from "../webbharari-website/src/lib/storefront/tenant-data.ts";
import { PlatformProvider } from "../webbharari-website/src/components/shared/providers/PlatformProvider.tsx";
import { StoreProvider } from "../webbharari-website/src/components/shared/providers/StoreProvider.tsx";
import { HomePageRouter } from "../webbharari-website/src/components/shared/routing/HomePageRouter.tsx";
import { Header } from "../webbharari-website/src/components/shared/layout/Header.tsx";
import { Footer } from "../webbharari-website/src/components/shared/layout/Footer.tsx";
import { ProductDetailClient } from "../webbharari-website/src/components/shared/product/ProductDetailClient.tsx";

function buildPayloadForTenant(params: {
  tenantId: string;
  businessName: string;
  industry: "clothing" | "jewellery";
  templateId: string;
  templateVersion?: string;
  overrideBindings?: Record<string, string>;
}): SerializedStorefrontPayload {
  const baseClient =
    params.industry === "jewellery" ? demoJewelleryClientConfig : designerDressesClientConfig;
  const entitledFeatures = getPackageFeatures("business");
  const resolvedTemplate = resolveTenantTemplateSelection({
    tenantId: params.tenantId,
    industryType: params.industry,
    packageType: "business",
    entitledFeatures,
    templateId: params.templateId,
    templateVersion: params.templateVersion,
    overrideBindings: params.overrideBindings,
  });

  return {
    source: "d1_tenant",
    mode: "production",
    tenantId: params.tenantId,
    tenantSlug: params.tenantId,
    trustedHostname: `${params.tenantId}.example`,
    packageType: "business",
    designVariant: resolvedTemplate.designVariant,
    resolvedTemplate,
    enabledFeatures: entitledFeatures,
    brand: {
      ...baseClient.brand,
      businessName: params.businessName,
      shortName: params.businessName,
    },
    categories: baseClient.categories,
    occasions: baseClient.occasions,
    products: baseClient.products,
    instagramPosts: baseClient.brand.homepage.instagramPosts,
    brandHighlights: [],
    policies: {},
  };
}

function renderWithStore(payload: SerializedStorefrontPayload, node: React.ReactElement) {
  return renderToStaticMarkup(
    React.createElement(
      PlatformProvider,
      { initialStorefront: payload },
      React.createElement(StoreProvider, null, node)
    )
  );
}

test("Phase H2: two tenants share the same jewellery-maison base template with independent overrides across all slots", () => {
  const tenantA = buildPayloadForTenant({
    tenantId: "tenant_jewel_alpha",
    businessName: "Alpha Polki Vault",
    industry: "jewellery",
    templateId: "jewellery-maison",
    overrideBindings: {
      Hero: "jewellery-vault-hero",
      ProductCard: "jewellery-hallmark-card",
      Footer: "jewellery-minimal-footer",
      ProductDetailLayout: "jewellery-atelier-pdp",
    },
  });

  const tenantB = buildPayloadForTenant({
    tenantId: "tenant_jewel_beta",
    businessName: "Beta Classic Jewellers",
    industry: "jewellery",
    templateId: "jewellery-maison",
    overrideBindings: {}, // zero overrides -> standard JewelleryMaison design
  });

  const homeA = renderWithStore(
    tenantA,
    React.createElement(
      React.Fragment,
      null,
      React.createElement(HomePageRouter),
      React.createElement(Footer)
    )
  );
  const homeB = renderWithStore(
    tenantB,
    React.createElement(
      React.Fragment,
      null,
      React.createElement(HomePageRouter),
      React.createElement(Footer)
    )
  );

  // Tenant A gets all assigned Layer 3 overrides
  assert.ok(homeA.includes('data-override-slot="Hero"'));
  assert.ok(homeA.includes('data-override-key="jewellery-vault-hero"'));
  assert.ok(homeA.includes('data-override-slot="ProductCard"'));
  assert.ok(homeA.includes('data-override-key="jewellery-hallmark-card"'));
  assert.ok(homeA.includes('data-override-slot="Footer"'));
  assert.ok(homeA.includes("Alpha Polki Vault"));

  // Tenant B retains unmodified base template without Tenant A's overrides
  assert.equal(homeB.includes('data-override-key="jewellery-vault-hero"'), false);
  assert.equal(homeB.includes('data-override-key="jewellery-hallmark-card"'), false);
  assert.equal(homeB.includes('data-override-key="jewellery-minimal-footer"'), false);
  assert.ok(homeB.includes('data-package-view="jewellery"'));

  // PDP slot override isolation
  const sampleProd = tenantA.products[0];
  const pdpA = renderWithStore(
    tenantA,
    React.createElement(ProductDetailClient, { product: sampleProd })
  );
  const pdpB = renderWithStore(
    tenantB,
    React.createElement(ProductDetailClient, { product: sampleProd })
  );
  assert.ok(pdpA.includes('data-override-key="jewellery-atelier-pdp"'));
  assert.equal(pdpB.includes('data-override-key="jewellery-atelier-pdp"'), false);
});

test("Phase H2: fashion-couture supports independent v1.0.0 vs v1.1.0 implementations, Header/HeroAnimation overrides, and rollback", () => {
  const pinnedV100 = buildPayloadForTenant({
    tenantId: "tenant_fashion_100",
    businessName: "Heritage Looms 100",
    industry: "clothing",
    templateId: "fashion-couture",
    templateVersion: "1.0.0",
    overrideBindings: {
      Header: "fashion-minimal-header",
      HeroAnimation: "fashion-subtle-motion",
    },
  });

  const pinnedV110 = buildPayloadForTenant({
    tenantId: "tenant_fashion_110",
    businessName: "Heritage Looms 110",
    industry: "clothing",
    templateId: "fashion-couture",
    templateVersion: "1.1.0",
  });

  const html100 = renderWithStore(
    pinnedV100,
    React.createElement(
      React.Fragment,
      null,
      React.createElement(Header),
      React.createElement(HomePageRouter)
    )
  );
  const html110 = renderWithStore(
    pinnedV110,
    React.createElement(
      React.Fragment,
      null,
      React.createElement(Header),
      React.createElement(HomePageRouter)
    )
  );

  // Distinct version implementations rendered & Header/HeroAnimation slots verified
  assert.ok(html100.includes('data-template-version="1.0.0"'));
  assert.ok(html100.includes('data-override-key="fashion-minimal-header"'));
  assert.ok(html100.includes('data-override-key="fashion-subtle-motion"'));
  assert.ok(html100.indexOf('id="categories"') < html100.indexOf('id="trending"'));

  assert.ok(html110.includes('data-template-version="1.1.0"'));
  assert.equal(pinnedV110.resolvedTemplate?.rollbackVersion, "1.0.0");
  // v1.1.0 places Trending before CategoryGrid, while v1.0.0 stays unchanged
  assert.ok(html110.indexOf('id="trending"') < html110.indexOf('id="categories"'));
  assert.equal(html110.includes('data-override-key="fashion-minimal-header"'), false);

  // Safe rollback to v1.0.0
  const rolledBack = buildPayloadForTenant({
    tenantId: "tenant_fashion_110",
    businessName: "Heritage Looms 110",
    industry: "clothing",
    templateId: "fashion-couture",
    templateVersion: pinnedV110.resolvedTemplate?.rollbackVersion ?? "1.0.0",
  });
  const htmlRollback = renderWithStore(rolledBack, React.createElement(HomePageRouter));
  assert.ok(htmlRollback.includes('data-template-version="1.0.0"'));
});
