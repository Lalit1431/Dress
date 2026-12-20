import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HomePageRouter } from "../webbharari-website/src/components/shared/routing/HomePageRouter.tsx";
import { PlatformProvider } from "../webbharari-website/src/components/shared/providers/PlatformProvider.tsx";
import { StoreProvider } from "../webbharari-website/src/components/shared/providers/StoreProvider.tsx";
import { asc, eq } from "drizzle-orm";
import { createDb, type AppDatabase } from "../backend/src/database/index.ts";
import {
  categories,
  domains,
  productImages,
  products,
  tenants,
  tenantSettings,
} from "../backend/src/database/schema.ts";
import { createTenantDb, getPackageEntitlements, lookupTenantDomainOutcome } from "../backend/src/database/tenant.ts";
import { classifyHostAndRoute, getHostConfigFromEnv } from "../backend/src/middleware/host-classifier.ts";
import {
  assertStorefrontFeature,
  buildStaticFallbackStorefront,
  buildTenantRootMetadata,
  getStorefrontProductBySlug,
  queryStorefrontCollection,
  type SerializedStorefrontPayload,
} from "../webbharari-website/src/lib/storefront/tenant-data.ts";
import type { PackageType } from "../shared/types/platform.ts";

async function loadTestTenantStorefrontFromDb(
  db: AppDatabase,
  tenantId: string,
  trustedHostname: string
): Promise<SerializedStorefrontPayload | null> {
  const tenantDb = createTenantDb(db, tenantId);
  const tenant = await tenantDb.getTenantProfile();
  if (!tenant || tenant.status !== "active") {
    return null;
  }
  const packageType: PackageType =
    tenant.packageId === "basic" || tenant.packageId === "premium" || tenant.packageId === "advanced"
      ? tenant.packageId
      : "basic";
  const [settingsRow, categoryRows, productRows, enabledFeatures, imageRows] = await Promise.all([
    tenantDb.getSettings(),
    tenantDb.listCategories(),
    tenantDb.listProducts(),
    getPackageEntitlements(db, packageType),
    db
      .select()
      .from(productImages)
      .where(eq(productImages.tenantId, tenant.id))
      .orderBy(asc(productImages.sortOrder)),
  ]);
  const fallback = buildStaticFallbackStorefront("production");
  const brandJson = JSON.parse(settingsRow?.brandJson || "{}") as Record<string, unknown>;
  const seoJson = JSON.parse(settingsRow?.seoJson || "{}") as Record<string, unknown>;
  const imagesByProduct = new Map<string, string[]>();
  for (const img of imageRows) {
    const list = imagesByProduct.get(img.productId) ?? [];
    list.push(img.url);
    imagesByProduct.set(img.productId, list);
  }
  return {
    ...fallback,
    source: "d1_tenant",
    mode: "production",
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
    trustedHostname,
    packageType,
    designVariant: packageType === "basic" ? "basic" : tenant.industryType === "jewellery" ? "jewellery" : "premium",
    enabledFeatures,
    brand: {
      ...fallback.brand,
      ...brandJson,
      businessName: String(brandJson.businessName ?? tenant.businessName),
      colors: {
        ...fallback.brand.colors,
        ...((brandJson.colors as Record<string, string>) ?? {}),
      },
      seo: {
        ...fallback.brand.seo,
        ...seoJson,
      },
    },
    categories: categoryRows.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description ?? "",
      image: c.imageUrl ?? "",
      productCount: 0,
    })),
    products: productRows.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      code: p.code,
      price: p.priceInr,
      priceInr: p.priceInr,
      category: p.categoryId ?? "",
      categorySlug: p.categoryId ?? "",
      occasions: [],
      description: p.description ?? "",
      fabric: p.fabric ?? "",
      colors: [],
      sizes: [],
      images: imagesByProduct.get(p.id) ?? [],
      inStock: p.inStock,
      isNew: p.isNew,
      isBestSeller: p.isBestSeller,
      isFeatured: p.isFeatured,
    })),
  };
}

function setupStorefrontTestDb() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");

  const migrationsDir = path.join(process.cwd(), "backend", "migrations");
  for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    const sqlText = fs
      .readFileSync(path.join(migrationsDir, file), "utf8")
      .replace(/--> statement-breakpoint/g, "");
    sqlite.exec(sqlText);
  }

  const d1 = {
    prepare(query: string) {
      const stmt = sqlite.prepare(query);
      const make = (params: SQLInputValue[] = []) => ({
        bind(...vals: unknown[]) {
          return make(
            vals.map((v) =>
              v === undefined || v === null
                ? null
                : typeof v === "boolean"
                  ? v
                    ? 1
                    : 0
                  : (v as SQLInputValue)
            )
          );
        },
        async raw() {
          stmt.setReturnArrays(true);
          try {
            return stmt.all(...params);
          } finally {
            stmt.setReturnArrays(false);
          }
        },
        async all() {
          return { success: true, results: stmt.all(...params), meta: {} };
        },
        async run() {
          const info = stmt.run(...params);
          return {
            success: true,
            results: [],
            meta: { changes: Number(info.changes ?? 0) },
          };
        },
      });
      return make();
    },
  } as unknown as D1Database;

  return createDb(d1);
}

async function seedTwoTenants(db: ReturnType<typeof createDb>) {
  await db.insert(tenants).values([
    {
      id: "tenant_a",
      slug: "aanya-couture",
      businessName: "Aanya Silk Couture",
      industryType: "clothing",
      packageId: "basic",
      status: "active",
    },
    {
      id: "tenant_b",
      slug: "zaveri-jewels",
      businessName: "Zaveri Royal Jewels",
      industryType: "jewellery",
      packageId: "premium",
      status: "active",
    },
    {
      id: "tenant_suspended",
      slug: "suspended-shop",
      businessName: "Suspended Couture",
      industryType: "clothing",
      packageId: "basic",
      status: "suspended",
    },
  ]);

  await db.insert(domains).values([
    {
      id: "dom_a",
      tenantId: "tenant_a",
      hostname: "shop-a.com",
      verificationStatus: "verified",
      sslStatus: "active",
    },
    {
      id: "dom_b",
      tenantId: "tenant_b",
      hostname: "shop-b.com",
      verificationStatus: "verified",
      sslStatus: "active",
    },
    {
      id: "dom_susp",
      tenantId: "tenant_suspended",
      hostname: "suspended.com",
      verificationStatus: "verified",
      sslStatus: "active",
    },
    {
      id: "dom_unverified",
      tenantId: "tenant_a",
      hostname: "unverified-alias.com",
      verificationStatus: "pending",
      sslStatus: "pending",
    },
  ]);

  await db.insert(tenantSettings).values([
    {
      id: "set_a",
      tenantId: "tenant_a",
      brandJson: JSON.stringify({
        businessName: "Aanya Silk Couture",
        shortName: "Aanya",
        tagline: "Handwoven Banarasi & Bridal Drapes",
        description: "Surat & Jaipur bridal couture storefront.",
        colors: {
          primary: "#651C32",
          primaryDeep: "#4E1325",
          secondary: "#5B112B",
          accent: "#C5A46D",
        },
      }),
      contactJson: JSON.stringify({
        whatsappNumber: "+91 9811111111",
        whatsappDigits: "919811111111",
        email: "hello@shop-a.com",
      }),
      homepageJson: JSON.stringify({
        designVariant: "basic",
        basicHero: {
          eyebrow: "Banarasi Atelier",
          headline: "Heirloom Silks by Aanya",
          subheadline: "Pure handloom drapes crafted in India.",
          primaryCtaLabel: "Browse Silks",
          secondaryCtaLabel: "Enquire on WhatsApp",
          heroImage: "/images/categories/cat-sarees.jpg",
          heroImageAlt: "Aanya Silk hero",
        },
      }),
      seoJson: JSON.stringify({
        baseUrl: "https://shop-a.com",
        keywords: ["banarasi sarees", "aanya couture"],
      }),
      policiesJson: JSON.stringify({}),
    },
    {
      id: "set_b",
      tenantId: "tenant_b",
      brandJson: JSON.stringify({
        businessName: "Zaveri Royal Jewels",
        shortName: "Zaveri",
        tagline: "Heirloom Kundan & Polki Fine Jewellery",
        description: "22k bespoke bridal jewellery house.",
        colors: {
          primary: "#0F5132",
          primaryDeep: "#0A3622",
          secondary: "#146C43",
          accent: "#D4AF37",
        },
      }),
      contactJson: JSON.stringify({
        whatsappNumber: "+91 9822222222",
        whatsappDigits: "919822222222",
        email: "concierge@shop-b.com",
      }),
      homepageJson: JSON.stringify({
        designVariant: "premium",
        premiumHero: {
          headlineLeft: "HERITAGE",
          headlineRight: "POLKI",
          supportingHeading: "ZAVERI FINE JEWELLERY",
          ctaLabel: "Explore Jewels",
          ctaHref: "/collections/all",
          description: "Handcrafted Jadau Kundan & bridal sets.",
        },
      }),
      seoJson: JSON.stringify({
        baseUrl: "https://shop-b.com",
        keywords: ["polki jewellery", "kundan bridal"],
      }),
      policiesJson: JSON.stringify({}),
    },
  ]);

  await db.insert(categories).values([
    {
      id: "cat_a_sarees",
      tenantId: "tenant_a",
      slug: "bridal-sarees",
      title: "Bridal Sarees",
      subtitle: "Zari woven silk",
      imageUrl: "/images/categories/cat-sarees.jpg",
      sortOrder: 1,
      isActive: true,
    },
    {
      id: "cat_b_necklaces",
      tenantId: "tenant_b",
      slug: "kundan-necklaces",
      title: "Kundan Necklaces",
      subtitle: "22k Polki chokers",
      imageUrl: "/images/categories/cat-lehengas.jpg",
      sortOrder: 1,
      isActive: true,
    },
  ]);

  await db.insert(products).values([
    {
      id: "prod_a_1",
      tenantId: "tenant_a",
      categoryId: "cat_a_sarees",
      slug: "crimson-banarasi-saree",
      code: "ANYA-01",
      name: "Crimson Katan Silk Saree",
      priceInr: 28500,
      shortDescription: "Pure katan silk weave.",
      fabric: "Katan Silk",
      isTrending: true,
      isActive: true,
    },
    {
      id: "prod_b_1",
      tenantId: "tenant_b",
      categoryId: "cat_b_necklaces",
      slug: "jadau-bridal-choker",
      code: "ZAV-01",
      name: "Maharani Polki Choker",
      priceInr: 95000,
      shortDescription: "Uncut diamond jadau choker.",
      fabric: "22k Gold & Polki",
      isTrending: true,
      isNewArrival: true,
      isActive: true,
    },
    {
      id: "prod_b_2",
      tenantId: "tenant_b",
      categoryId: "cat_b_necklaces",
      slug: "pearl-chandbali-drops",
      code: "ZAV-02",
      name: "Pearl Chandbali Earrings",
      priceInr: 32000,
      shortDescription: "Handcrafted Basra-style drops.",
      fabric: "Gold Vermeil",
      isNewArrival: true,
      isActive: true,
    },
  ]);

  await db.insert(productImages).values([
    {
      id: "img_a_1",
      tenantId: "tenant_a",
      productId: "prod_a_1",
      r2Key: "tenants/tenant_a/products/saree.webp",
      url: "/images/categories/cat-sarees.jpg",
      sortOrder: 0,
    },
    {
      id: "img_b_1",
      tenantId: "tenant_b",
      productId: "prod_b_1",
      r2Key: "tenants/tenant_b/products/choker.webp",
      url: "/images/categories/cat-lehengas.jpg",
      sortOrder: 0,
    },
    {
      id: "img_b_2",
      tenantId: "tenant_b",
      productId: "prod_b_2",
      r2Key: "tenants/tenant_b/products/earrings.webp",
      url: "/images/categories/cat-gowns.jpg",
      sortOrder: 0,
    },
  ]);
}

test("Two verified tenants load isolated branding, catalogs, images, and tenant-specific SEO metadata", async () => {
  const db = setupStorefrontTestDb();
  await seedTwoTenants(db);

  const storefrontA = await loadTestTenantStorefrontFromDb(db, "tenant_a", "shop-a.com");
  const storefrontB = await loadTestTenantStorefrontFromDb(db, "tenant_b", "shop-b.com");

  assert.ok(storefrontA);
  assert.ok(storefrontB);

  // Distinct brand identity & dynamic CSS theme colors
  assert.equal(storefrontA.brand.businessName, "Aanya Silk Couture");
  assert.equal(storefrontA.brand.colors.primary, "#651C32");
  assert.equal(storefrontB.brand.businessName, "Zaveri Royal Jewels");
  assert.equal(storefrontB.brand.colors.primary, "#0F5132");

  // Strict cross-tenant product & image isolation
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

  // Tenant-specific SEO metadata
  const metaA = buildTenantRootMetadata(storefrontA);
  const metaB = buildTenantRootMetadata(storefrontB);
  assert.equal(metaA.metadataBase?.toString(), "https://shop-a.com/");
  assert.equal(metaB.metadataBase?.toString(), "https://shop-b.com/");
  assert.notEqual(metaA.description, metaB.description);
  assert.ok(JSON.stringify(metaA.title).includes("Aanya Silk Couture"));
  assert.ok(JSON.stringify(metaB.title).includes("Zaveri Royal Jewels"));
});

test("Suspended, unverified, and unknown domains remain rejected", async () => {
  const db = setupStorefrontTestDb();
  await seedTwoTenants(db);

  // Suspended tenant cannot be loaded even if its ID were supplied internally
  assert.equal(await loadTestTenantStorefrontFromDb(db, "tenant_suspended", "suspended.com"), null);

  const hostConfig = getHostConfigFromEnv({
    PLATFORM_PRIMARY_HOSTS: "platform.ourdomain.com",
    PLATFORM_DEMO_HOSTS: "demo.ourdomain.com",
  });

  for (const host of ["suspended.com", "unverified-alias.com", "unknown-domain.example"]) {
    const res = await classifyHostAndRoute({
      requestUrl: `https://${host}/`,
      hostConfig,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    });
    assert.equal(res.action, "reject");
    assert.equal(res.tenantContext, undefined);
  }
});

test("Basic and Premium designs render properly and stay independent from package_features enforcement", async () => {
  const db = setupStorefrontTestDb();
  await seedTwoTenants(db);

  const basicStorefront = await loadTestTenantStorefrontFromDb(db, "tenant_a", "shop-a.com");
  const premiumStorefront = await loadTestTenantStorefrontFromDb(db, "tenant_b", "shop-b.com");
  assert.ok(basicStorefront);
  assert.ok(premiumStorefront);

  // Server-side feature checks enforce D1 `package_features`
  assert.equal(assertStorefrontFeature(basicStorefront, "productCatalogue").ok, true);
  assert.equal(assertStorefrontFeature(basicStorefront, "shoppingCart").ok, false);
  assert.equal(assertStorefrontFeature(premiumStorefront, "shoppingCart").ok, true);

  // Basic tenant ignores sort/search filters on server even if caller attempts filter params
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

  const storeChild = (sf: NonNullable<typeof basicStorefront>) =>
    React.createElement(
      PlatformProvider,
      { initialStorefront: sf },
      React.createElement(StoreProvider, null, React.createElement(HomePageRouter))
    );

  // SSR render of BasicHomepage for Tenant A & PremiumHomepage for Tenant B
  const htmlA = renderToStaticMarkup(storeChild(basicStorefront));
  assert.ok(htmlA.includes('data-package-view="basic"'));
  assert.ok(htmlA.includes("Heirloom Silks by Aanya"));
  assert.ok(htmlA.includes("Crimson Katan Silk Saree"));
  assert.equal(htmlA.includes("Maharani Polki Choker"), false);

  const htmlB = renderToStaticMarkup(storeChild(premiumStorefront));
  assert.ok(htmlB.includes('data-package-view="premium"'));
  assert.ok(htmlB.includes("ZAVERI FINE JEWELLERY"));
  assert.ok(htmlB.includes("Maharani Polki Choker"));
  assert.equal(htmlB.includes("Crimson Katan Silk Saree"), false);

  // Design variant separated from entitlements: Basic tenant electing "premium" design still keeps Basic entitlements!
  const basicWithPremiumDesign = {
    ...basicStorefront,
    designVariant: "premium" as const,
  };
  assert.equal(assertStorefrontFeature(basicWithPremiumDesign, "wishlist").ok, false);
  const htmlMixed = renderToStaticMarkup(storeChild(basicWithPremiumDesign));
  assert.ok(htmlMixed.includes('data-package-view="premium"'));
  // Basic tier lacks editorialBanner & instagramGallery features, so FeatureGate withholds them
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
