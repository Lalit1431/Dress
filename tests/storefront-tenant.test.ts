import assert from "node:assert/strict";
import test from "node:test";
import React from "../webbharari-website/node_modules/react/index.js";
import { renderToStaticMarkup } from "../webbharari-website/node_modules/react-dom/server.js";
import { HomePageRouter } from "../webbharari-website/src/components/shared/routing/HomePageRouter.tsx";
import { PlatformProvider } from "../webbharari-website/src/components/shared/providers/PlatformProvider.tsx";
import { StoreProvider } from "../webbharari-website/src/components/shared/providers/StoreProvider.tsx";
import { getPackageFeatures } from "../webbharari-website/src/config/features.config.ts";
import {
  assertStorefrontFeature,
  buildStaticFallbackStorefront,
  buildTenantRootMetadata,
  getStorefrontProductBySlug,
  queryStorefrontCollection,
  type SerializedStorefrontPayload,
} from "../webbharari-website/src/lib/storefront/tenant-data.ts";
import type { PackageType } from "../shared/types/platform.ts";

function buildTenantPayload(params: {
  tenantId: string;
  tenantSlug: string;
  trustedHostname: string;
  packageType: PackageType;
  businessName: string;
  industryType: "clothing" | "jewellery";
  primaryColor: string;
  accentColor: string;
  seoTitle: string;
  seoDescription: string;
  category: { id: string; slug: string; name: string; image: string };
  products: Array<{
    id: string;
    slug: string;
    code: string;
    name: string;
    price: number;
    image: string;
  }>;
}): SerializedStorefrontPayload {
  const fallback = buildStaticFallbackStorefront("production");
  return {
    ...fallback,
    source: "d1_tenant",
    mode: "production",
    tenantId: params.tenantId,
    tenantSlug: params.tenantSlug,
    trustedHostname: params.trustedHostname,
    packageType: params.packageType,
    designVariant:
      params.packageType === "starter"
        ? "basic"
        : params.industryType === "jewellery"
          ? "jewellery"
          : "premium",
    enabledFeatures: getPackageFeatures(params.packageType),
    brand: {
      ...fallback.brand,
      businessName: params.businessName,
      shortName: params.businessName,
      description: params.seoDescription,
      logoTextTop: params.businessName.toUpperCase(),
      logoTextBottom: "ATELIER",
      industry: params.industryType,
      colors: {
        ...fallback.brand.colors,
        primary: params.primaryColor,
        accent: params.accentColor,
      },
      seo: {
        ...fallback.brand.seo,
        title: params.seoTitle,
        description: params.seoDescription,
        baseUrl: `https://${params.trustedHostname}`,
      },
    },
    categories: [
      {
        id: params.category.id,
        slug: params.category.slug,
        title: params.category.name,
        titleMr: params.category.name,
        name: params.category.name,
        nameMr: params.category.name,
        tagline: "",
        taglineMr: "",
        shortDescription: "",
      shortDescriptionMr: "",
      description: "",
        descriptionMr: "",
        image: params.category.image,
        sortOrder: 1,
        isActive: true,
        productCount: params.products.length,
      },
    ],
    products: params.products.map((p, idx) => ({
      id: p.id,
      slug: p.slug,
      code: p.code,
      name: p.name,
      nameMr: p.name,
      category: params.category.name,
      categoryMr: params.category.name,
      categorySlug: params.category.slug,
      occasion: [],
      price: p.price,
      hidePrice: false,
      isDemoPrice: false,
      isDemoAsset: false,
      isNewArrival: idx === 0,
      isBestSeller: true,
      isTrending: true,
      fabric: "Silk",
      fabricMr: "Silk",
      colors: ["Gold"],
      colorsMr: ["सोनेरी"],
      sizes: ["Free Size"],
      shortDescription: "",
      shortDescriptionMr: "",
      description: "",
      descriptionMr: "",
      deliveryNote: "",
      deliveryNoteMr: "",
      images: [p.image],
      isActive: true,
      inStock: true,
    })),
  };
}

function buildSeededStorefronts() {
  const storefrontA = buildTenantPayload({
    tenantId: "tenant_a",
    tenantSlug: "shop-a",
    trustedHostname: "shop-a.com",
    packageType: "starter",
    businessName: "Aanya Silk Couture",
    industryType: "clothing",
    primaryColor: "#651C32",
    accentColor: "#D4AF37",
    seoTitle: "Aanya Silk Couture",
    seoDescription: "Handwoven Banarasi Silk Sarees",
    category: {
      id: "cat_a_sarees",
      slug: "silk-sarees",
      name: "Silk Sarees",
      image: "/images/categories/cat-sarees.jpg",
    },
    products: [
      {
        id: "prod_a_1",
        slug: "crimson-banarasi-saree",
        code: "AA-001",
        name: "Crimson Katan Silk Saree",
        price: 18500,
        image: "/images/categories/cat-sarees.jpg",
      },
    ],
  });

  const storefrontB = buildTenantPayload({
    tenantId: "tenant_b",
    tenantSlug: "shop-b",
    trustedHostname: "shop-b.com",
    packageType: "business",
    businessName: "Zaveri Royal Jewels",
    industryType: "jewellery",
    primaryColor: "#0F5132",
    accentColor: "#C5A059",
    seoTitle: "Zaveri Royal Jewels",
    seoDescription: "Heritage Polki & Bridal Jewellery",
    category: {
      id: "cat_b_neck",
      slug: "necklaces",
      name: "Necklaces",
      image: "/images/categories/cat-gowns.jpg",
    },
    products: [
      {
        id: "prod_b_1",
        slug: "jadau-bridal-choker",
        code: "ZV-101",
        name: "Maharani Polki Choker",
        price: 42000,
        image: "/images/categories/cat-gowns.jpg",
      },
      {
        id: "prod_b_2",
        slug: "pearl-chandbali-drops",
        code: "ZV-102",
        name: "Pearl Chandbali Drops",
        price: 8900,
        image: "/images/categories/cat-gowns.jpg",
      },
    ],
  });

  return { storefrontA, storefrontB };
}

test("Two verified tenants maintain isolated branding, catalogs, images, and tenant-specific SEO metadata", () => {
  const { storefrontA, storefrontB } = buildSeededStorefronts();

  assert.equal(storefrontA.brand.businessName, "Aanya Silk Couture");
  assert.equal(storefrontA.brand.colors.primary, "#651C32");
  assert.equal(storefrontB.brand.businessName, "Zaveri Royal Jewels");
  assert.equal(storefrontB.brand.colors.primary, "#0F5132");

  assert.deepEqual(
    storefrontA.products.map((p) => p.slug),
    ["crimson-banarasi-saree"]
  );
  assert.deepEqual(
    storefrontB.products.map((p) => p.slug).sort(),
    ["jadau-bridal-choker", "pearl-chandbali-drops"]
  );
  assert.equal(getStorefrontProductBySlug(storefrontA, "jadau-bridal-choker"), undefined);
  assert.equal(getStorefrontProductBySlug(storefrontB, "crimson-banarasi-saree"), undefined);

  assert.equal(storefrontA.products[0]?.images[0], "/images/categories/cat-sarees.jpg");
  assert.equal(
    storefrontA.products.some((p) => p.images.includes("/images/categories/cat-gowns.jpg")),
    false
  );

  const metaA = buildTenantRootMetadata(storefrontA);
  const metaB = buildTenantRootMetadata(storefrontB);
  assert.equal(metaA.metadataBase?.toString(), "https://shop-a.com/");
  assert.equal(metaB.metadataBase?.toString(), "https://shop-b.com/");
  assert.notEqual(metaA.description, metaB.description);
  assert.ok(JSON.stringify(metaA.title).includes("Aanya Silk Couture"));
  assert.ok(JSON.stringify(metaB.title).includes("Zaveri Royal Jewels"));
});

test("Starter and Business designs render properly and stay independent from package_features enforcement", () => {
  const { storefrontA: basicStorefront, storefrontB: premiumStorefront } = buildSeededStorefronts();

  assert.equal(assertStorefrontFeature(basicStorefront, "productCatalogue").ok, true);
  assert.equal(assertStorefrontFeature(basicStorefront, "shoppingCart").ok, false);
  assert.equal(assertStorefrontFeature(premiumStorefront, "shoppingCart").ok, true);

  const basicQuery = queryStorefrontCollection(basicStorefront, {
    slug: "all",
    sortBy: "price-asc",
    keyword: "crimson",
  });
  assert.equal(basicQuery.filtersApplied, false);

  const premiumQuery = queryStorefrontCollection(premiumStorefront, {
    slug: "all",
    sortBy: "price-asc",
    keyword: "choker",
  });
  assert.equal(premiumQuery.filtersApplied, true);
  assert.equal(premiumQuery.items.length, 1);

  const storeChild = (sf: SerializedStorefrontPayload) =>
    React.createElement(
      PlatformProvider,
      { initialStorefront: sf },
      React.createElement(StoreProvider, null, React.createElement(HomePageRouter))
    );

  const htmlA = renderToStaticMarkup(storeChild(basicStorefront));
  assert.ok(htmlA.includes('data-package-view="starter"'));
  assert.ok(htmlA.includes("Aanya Silk Couture"));
  assert.ok(htmlA.includes("Crimson Katan Silk Saree"));
  assert.equal(htmlA.includes("Maharani Polki Choker"), false);

  const htmlB = renderToStaticMarkup(storeChild(premiumStorefront));
  assert.ok(htmlB.includes('data-package-view="jewellery"'));
  assert.ok(htmlB.includes("Zaveri Royal Jewels"));
  assert.ok(htmlB.includes("Maharani Polki Choker"));
  assert.equal(htmlB.includes("Crimson Katan Silk Saree"), false);

  const basicWithPremiumDesign = {
    ...basicStorefront,
    designVariant: "premium" as const,
  };
  assert.equal(assertStorefrontFeature(basicWithPremiumDesign, "wishlist").ok, false);
  const htmlMixed = renderToStaticMarkup(storeChild(basicWithPremiumDesign));
  assert.ok(htmlMixed.includes('data-package-view="business"'));
  assert.equal(htmlMixed.includes('id="wedding-edit"'), false);
  assert.equal(htmlMixed.includes('id="instagram"'), false);
});

test("Demo Mode static fallback preserves existing showcase configuration", () => {
  const demo = buildStaticFallbackStorefront("demo");
  assert.equal(demo.source, "static_fallback");
  assert.equal(demo.mode, "demo");
  assert.ok(demo.products.length > 0);
  assert.ok(demo.categories.length > 0);
});
