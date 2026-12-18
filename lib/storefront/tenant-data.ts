import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { activeClientConfig } from "@/config/active-client";
import { demoJewelleryClientConfig } from "@/clients/demo-jewellery/client.config";
import { APP_CONFIG } from "@/config/app.config";
import { getPackageFeatures } from "@/config/features.config";
import { getCloudflareDb, type AppDatabase } from "@/db";
import { productImages } from "@/db/schema";
import { createTenantDb, getPackageEntitlements } from "@/db/tenant";
import { measureDbQuery } from "@/lib/db/telemetry";
import { policyPages, type PolicyPageContent } from "@/data/policies";
import { getServerRoutingContext } from "@/lib/routing/server-context";
import type { ResolvedTemplateMetadata } from "@/lib/templates/contracts";
import {
  applyBusinessModeToEntitlements,
  resolveTenantTemplateSelection,
} from "@/lib/templates/metadata";
import type { CategoryItem, HeroSlide, InstagramPost, OccasionItem, Product, ProductColorSwatch } from "@/types";
import type {
  AppMode,
  BrandConfig,
  FeatureKey,
  IndustryType,
  PackageType,
  StorefrontDesignVariant,
} from "@/types/platform";

export type { StorefrontDesignVariant };

export interface BrandHighlightItem {
  id: string;
  title: string;
  detail: string;
  icon: "sparkles" | "globe" | "briefcase" | "message";
}

export interface SerializedStorefrontPayload {
  source: "d1_tenant" | "static_fallback";
  mode: AppMode;
  tenantId: string;
  tenantSlug: string;
  trustedHostname: string | null;
  packageType: PackageType;
  designVariant: StorefrontDesignVariant;
  resolvedTemplate?: ResolvedTemplateMetadata;
  enabledFeatures: FeatureKey[];
  brand: BrandConfig;
  categories: CategoryItem[];
  occasions: OccasionItem[];
  products: Product[];
  instagramPosts: InstagramPost[];
  brandHighlights: BrandHighlightItem[];
  policies: Record<string, PolicyPageContent>;
}

const DEFAULT_FALLBACK_PRODUCT_IMAGE = "/images/categories/cat-lehengas.jpg";

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function buildNeutralTenantDefaults(params: {
  businessName: string;
  slug: string;
  industry: IndustryType;
  trustedHostname: string | null;
}): { brand: BrandConfig; brandHighlights: BrandHighlightItem[] } {
  const baseUrl = params.trustedHostname
    ? `https://${params.trustedHostname}`
    : `https://${params.slug}.example`;

  const shortWords = params.businessName.trim().split(/\s+/);
  const logoTop = shortWords[0]?.toUpperCase() || params.businessName.toUpperCase();
  const logoBottom = shortWords.slice(1).join(" ").toUpperCase() || "ATELIER";

  const brand: BrandConfig = {
    businessName: params.businessName,
    shortName: params.businessName,
    logoTextTop: logoTop,
    logoTextBottom: logoBottom,
    faviconUrl: "/favicon.ico",
    tagline: `${params.businessName} — Curated ${params.industry.replace("-", " ")}`,
    description: `Explore curated collections from ${params.businessName}.`,
    industry: params.industry,
    colors: {
      primary: "#651C32",
      primaryDeep: "#4E1325",
      secondary: "#5B112B",
      accent: "#C5A46D",
      accentLight: "#DFC89F",
      background: "#F9F5EF",
      backgroundMuted: "#F2ECE1",
      text: "#242124",
      mutedText: "#6E5A5E",
    },
    typography: {
      displayFont: "Playfair Display",
      editorialFont: "Cormorant Garamond",
      sansFont: "Poppins",
    },
    contact: {
      whatsappNumber: "",
      whatsappDigits: "",
      whatsappDefaultMessage: `Hello ${params.businessName}, I would like to enquire about your collection.`,
      phoneNumber: "",
      email: "",
      address: "",
      locationLabel: "",
      businessHours: "Mon - Sat · 10:30 AM - 7:30 PM",
    },
    social: {
      instagramHandle: `@${params.slug}`,
      instagramUrl: baseUrl,
      instagramNote: `${params.businessName} Lookbook`,
    },
    currency: {
      code: "INR",
      symbol: "₹",
      locale: "en-IN",
    },
    homepage: {
      announcements: [`Welcome to ${params.businessName}`],
      basicHero: {
        eyebrow: params.businessName,
        headline: params.businessName,
        subheadline: `Discover curated collections crafted by ${params.businessName}.`,
        primaryCtaLabel: "Browse Catalogue",
        secondaryCtaLabel: "Enquire on WhatsApp",
        heroImage:
          params.industry === "jewellery"
            ? "/images/jewellery/hero-luxury-bridal.jpg"
            : DEFAULT_FALLBACK_PRODUCT_IMAGE,
        heroImageAlt: `${params.businessName} hero showcase`,
      },
      premiumHero: {
        headlineLeft: logoTop,
        headlineRight: logoBottom,
        supportingHeading: params.businessName.toUpperCase(),
        modelImage:
          params.industry === "jewellery"
            ? "/images/jewellery/hero-luxury-bridal.jpg"
            : "/images/hero/hero-model-lehenga.png",
        modelImageAlt: `${params.businessName} signature showcase`,
        promoBadgeLabel: "Featured Collection",
        promoHeadline: params.businessName,
        promoSubtext: `Curated ${params.industry.replace("-", " ")} pieces.`,
        promoThumbnailImage:
          params.industry === "jewellery"
            ? "/images/jewellery/cat-diamond-jewellery.jpg"
            : DEFAULT_FALLBACK_PRODUCT_IMAGE,
        promoThumbnailAlt: `${params.businessName} featured preview`,
        rotatingBadgeText: `EXPLORE ${params.businessName.toUpperCase()} • `,
        ctaLabel: "Explore Collection",
        ctaHref: "/collections/all",
        description: `Discover handcrafted collections from ${params.businessName}.`,
      },
      about: {
        eyebrow: "Our Story",
        heading: params.businessName,
        headingHighlight: "Craft & Heritage",
        paragraphs: [`${params.businessName} brings timeless craftsmanship and modern elegance together.`],
        image:
          params.industry === "jewellery"
            ? "/images/jewellery/atelier-craft-banner.jpg"
            : DEFAULT_FALLBACK_PRODUCT_IMAGE,
        imageAlt: params.businessName,
      },
      editorialSlides: [] as HeroSlide[],
      instagramPosts: [] as InstagramPost[],
    },
    seo: {
      baseUrl,
      keywords: [params.businessName, params.industry],
      ogImage: DEFAULT_FALLBACK_PRODUCT_IMAGE,
    },
    policies: {
      shippingNote: "Shipping timelines vary by made-to-order customization.",
      returnNote: "Contact store concierge within 48 hours of delivery.",
      privacyNote: `${params.businessName} respects customer privacy.`,
      termsNote: `Standard store terms for ${params.businessName}.`,
    },
    demoDisclaimer: "",
  };

  const brandHighlights: BrandHighlightItem[] = [
    {
      id: "collections",
      title: `${params.businessName} Collections`,
      detail: `Curated ${params.industry.replace("-", " ")} designs`,
      icon: "sparkles",
    },
    {
      id: "shipping",
      title: "Worldwide Dispatch",
      detail: "Tracked delivery and boutique packaging",
      icon: "globe",
    },
    {
      id: "wholesale",
      title: "Boutique & Reseller Concierge",
      detail: "Direct enquiries and custom styling",
      icon: "briefcase",
    },
    {
      id: "whatsapp",
      title: "Personal Assistance",
      detail: "Guided sizing and WhatsApp support",
      icon: "message",
    },
  ];

  return { brand, brandHighlights };
}

function buildTenantPolicies(
  businessName: string,
  basePolicies: BrandConfig["policies"],
  overrides: Record<string, Partial<PolicyPageContent>>
): Record<string, PolicyPageContent> {
  const result: Record<string, PolicyPageContent> = {};
  for (const [slug, template] of Object.entries(policyPages)) {
    const custom = overrides[slug];
    result[slug] = {
      ...template,
      eyebrow: custom?.eyebrow ?? businessName,
      title: custom?.title ?? template.title,
      summary: custom?.summary ?? template.summary,
      notice:
        custom?.notice ??
        (slug === "shipping-information"
          ? basePolicies.shippingNote
          : slug === "return-policy"
            ? basePolicies.returnNote
            : slug === "privacy-policy"
              ? basePolicies.privacyNote
              : slug === "terms-conditions"
                ? basePolicies.termsNote
                : `Concierge policy for ${businessName}.`),
      sections: custom?.sections ?? template.sections,
    };
  }
  return result;
}

/**
 * Loads an active, verified tenant's complete storefront strictly through `createTenantDb(db, tenantId)`.
 * Returns null if tenant does not exist or is suspended/archived/onboarding.
 */
export async function loadTenantStorefrontById(
  db: AppDatabase,
  tenantId: string,
  trustedHostname: string | null = null,
  options?: { allowPreview?: boolean }
): Promise<SerializedStorefrontPayload | null> {
  return measureDbQuery("storefront.loadTenantStorefront", { scope: "tenant", tenantId }, async () => {
    const tenantDb = createTenantDb(db, tenantId);
    const tenant = await tenantDb.getTenantProfile();

    if (!tenant || (!options?.allowPreview && tenant.status !== "active")) {
      return null;
    }

    const packageType = (
      tenant.packageId === "basic" ||
      tenant.packageId === "premium" ||
      tenant.packageId === "advanced"
        ? tenant.packageId
        : "basic"
    ) as PackageType;

    const [entitlementSet, settingsRow, categoryRows, productRows, imageRows] = await Promise.all([
      getPackageEntitlements(db, packageType),
      tenantDb.getSettings(),
      tenantDb.listCategories(true),
      tenantDb.listProducts(true),
      db
        .select()
        .from(productImages)
        .where(eq(productImages.tenantId, tenant.id))
        .orderBy(asc(productImages.sortOrder)),
    ]);

    return buildStorefrontPayloadFromRows({
      tenant,
      packageType,
      entitlementSet,
      settingsRow,
      categoryRows,
      productRows,
      imageRows,
      trustedHostname,
    });
  });
}

function buildStorefrontPayloadFromRows(params: {
  tenant: NonNullable<Awaited<ReturnType<ReturnType<typeof createTenantDb>["getTenantProfile"]>>>;
  packageType: PackageType;
  entitlementSet: ReadonlySet<FeatureKey>;
  settingsRow: Awaited<ReturnType<ReturnType<typeof createTenantDb>["getSettings"]>>;
  categoryRows: Awaited<ReturnType<ReturnType<typeof createTenantDb>["listCategories"]>>;
  productRows: Awaited<ReturnType<ReturnType<typeof createTenantDb>["listProducts"]>>;
  imageRows: Array<typeof productImages.$inferSelect>;
  trustedHostname: string | null;
}): SerializedStorefrontPayload {
  const {
    tenant,
    packageType,
    entitlementSet,
    settingsRow,
    categoryRows,
    productRows,
    imageRows,
    trustedHostname,
  } = params;

  const industry = (tenant.industryType || "clothing") as IndustryType;
  const { brand: baseBrand, brandHighlights: defaultHighlights } = buildNeutralTenantDefaults({
    businessName: tenant.businessName,
    slug: tenant.slug,
    industry,
    trustedHostname,
  });

  const brandOverrides = safeJsonParse<Partial<BrandConfig>>(settingsRow?.brandJson, {});
  const contactOverrides = safeJsonParse<Partial<BrandConfig["contact"]> & { social?: Partial<BrandConfig["social"]> }>(
    settingsRow?.contactJson,
    {}
  );
  const homepageOverrides = safeJsonParse<
    Partial<BrandConfig["homepage"]> & {
      occasions?: OccasionItem[];
      brandHighlights?: BrandHighlightItem[];
    }
  >(settingsRow?.homepageJson, {});
  const seoOverrides = safeJsonParse<Partial<BrandConfig["seo"]>>(settingsRow?.seoJson, {});
  const policyOverrides = safeJsonParse<{
    policies?: Partial<BrandConfig["policies"]>;
    pages?: Record<string, Partial<PolicyPageContent>>;
  }>(settingsRow?.policiesJson, {});

  const mergedBrand: BrandConfig = {
    ...baseBrand,
    ...brandOverrides,
    businessName: brandOverrides.businessName || tenant.businessName,
    shortName: brandOverrides.shortName || brandOverrides.businessName || tenant.businessName,
    colors: {
      ...baseBrand.colors,
      ...(brandOverrides.colors ?? {}),
    },
    typography: {
      ...baseBrand.typography,
      ...(brandOverrides.typography ?? {}),
    },
    contact: {
      ...baseBrand.contact,
      ...contactOverrides,
    },
    social: {
      ...baseBrand.social,
      ...(brandOverrides.social ?? {}),
      ...(contactOverrides.social ?? {}),
    },
    currency: {
      ...baseBrand.currency,
      ...(brandOverrides.currency ?? {}),
    },
    homepage: {
      ...baseBrand.homepage,
      ...homepageOverrides,
      basicHero: {
        ...baseBrand.homepage.basicHero,
        ...(homepageOverrides.basicHero ?? {}),
      },
      premiumHero: {
        ...baseBrand.homepage.premiumHero,
        ...(homepageOverrides.premiumHero ?? {}),
      },
      about: {
        ...baseBrand.homepage.about,
        ...(homepageOverrides.about ?? {}),
      },
    },
    seo: {
      ...baseBrand.seo,
      ...seoOverrides,
      baseUrl: trustedHostname
        ? `https://${trustedHostname}`
        : seoOverrides.baseUrl ?? baseBrand.seo.baseUrl,
    },
    policies: {
      ...baseBrand.policies,
      ...(policyOverrides.policies ?? {}),
    },
  };

  // Map categories scoped strictly to this tenant
  const categoriesById = new Map<string, CategoryItem>();
  const categories: CategoryItem[] = categoryRows.map((row) => {
    const gridSpan =
      row.gridSpan === "tall" || row.gridSpan === "wide" ? row.gridSpan : "standard";
    const item: CategoryItem = {
      slug: row.slug,
      title: row.title,
      subtitle: row.subtitle,
      image: row.imageUrl || DEFAULT_FALLBACK_PRODUCT_IMAGE,
      gridSpan,
    };
    categoriesById.set(row.id, item);
    return item;
  });

  // Group tenant-owned product_images strictly by product_id
  const imagesByProductId = new Map<string, string[]>();
  for (const img of imageRows) {
    const list = imagesByProductId.get(img.productId) ?? [];
    list.push(img.url);
    imagesByProductId.set(img.productId, list);
  }

  const products: Product[] = productRows.map((row) => {
    const category = categoriesById.get(row.categoryId);
    const urls = imagesByProductId.get(row.id) ?? [];
    const primaryImg = urls[0] ?? category?.image ?? DEFAULT_FALLBACK_PRODUCT_IMAGE;
    const secondaryImg = urls[1] ?? primaryImg;
    const normalizedImages: [string, ...string[]] =
      urls.length >= 2
        ? [urls[0], ...urls.slice(1)]
        : [primaryImg, secondaryImg];

    const colors = safeJsonParse<ProductColorSwatch[]>(row.colorsJson, [
      { name: "Signature", hex: mergedBrand.colors.primary },
    ]);
    const sizes = safeJsonParse<string[]>(row.sizesJson, ["Free Size"]);
    const craftDetails = safeJsonParse<string[]>(row.craftDetailsJson, []);

    return {
      id: row.id,
      slug: row.slug,
      code: row.code,
      name: row.name,
      category: category?.title ?? "Collection",
      categorySlug: category?.slug ?? "all",
      occasion: [],
      price: row.priceInr,
      originalPrice: row.originalPriceInr ?? undefined,
      isDemoPrice: false,
      isNewArrival: row.isNewArrival,
      isBestSeller: row.isBestSeller,
      isTrending: row.isTrending,
      shortDescription: row.shortDescription,
      craftDetails,
      fabric: row.fabric,
      deliveryNote: mergedBrand.policies.shippingNote,
      images: normalizedImages,
      colors: colors.length > 0 ? colors : [{ name: "Signature", hex: mergedBrand.colors.primary }],
      sizes: sizes.length > 0 ? sizes : ["Free Size"],
    };
  });

  const baseEntitlements = Array.from(entitlementSet);
  const persistedOverrides = safeJsonParse<Record<string, string>>(
    settingsRow?.overrideBindingsJson,
    {}
  );
  const mergedOverrides =
    Object.keys(persistedOverrides).length > 0
      ? persistedOverrides
      : mergedBrand.homepage.overrideBindings;
  const hasPersistedH3Template = Boolean(tenant.templateId);
  const persistedSupportedLocales = safeJsonParse<string[]>(
    hasPersistedH3Template ? tenant.supportedLocalesJson : undefined,
    mergedBrand.homepage.supportedLocales ?? ["en"]
  );
  const effectiveDefaultLocale = hasPersistedH3Template
    ? tenant.defaultLocale || mergedBrand.homepage.defaultLocale
    : mergedBrand.homepage.defaultLocale ?? tenant.defaultLocale;

  const resolvedTemplate = resolveTenantTemplateSelection({
    tenantId: tenant.id,
    industryType: industry,
    packageType,
    entitledFeatures: baseEntitlements,
    designVariant: mergedBrand.homepage.designVariant,
    templateId: tenant.templateId ?? mergedBrand.homepage.templateId,
    templateVersion: tenant.templateVersion ?? mergedBrand.homepage.templateVersion,
    themeId: tenant.themeId ?? mergedBrand.homepage.themeId,
    businessMode: tenant.businessMode ?? mergedBrand.homepage.businessMode,
    defaultLocale: effectiveDefaultLocale,
    supportedLocales: persistedSupportedLocales,
    overrideBindings: mergedOverrides,
  });

  // Business modes actively restrict effective server-side entitlements, never merely UI flags.
  const effectiveFeatures = applyBusinessModeToEntitlements(
    baseEntitlements,
    resolvedTemplate.businessMode
  );
  const designVariant: StorefrontDesignVariant = resolvedTemplate.designVariant;

  const occasions: OccasionItem[] = homepageOverrides.occasions ?? [];
  const brandHighlights: BrandHighlightItem[] =
    homepageOverrides.brandHighlights ?? defaultHighlights;

  return {
    source: "d1_tenant",
    mode: "production",
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
    trustedHostname,
    packageType,
    designVariant,
    resolvedTemplate,
    enabledFeatures: effectiveFeatures,
    brand: mergedBrand,
    categories,
    occasions,
    products,
    instagramPosts: mergedBrand.homepage.instagramPosts ?? [],
    brandHighlights,
    policies: buildTenantPolicies(
      mergedBrand.businessName,
      mergedBrand.policies,
      policyOverrides.pages ?? {}
    ),
  };
}

/**
 * Preserved static / Demo Mode storefront payload backed by active client config.
 */
export function buildStaticFallbackStorefront(
  forcedMode?: AppMode,
  demoTemplateHint?: "fashion" | "jewellery"
): SerializedStorefrontPayload {
  const mode = forcedMode ?? APP_CONFIG.mode;
  const staticClient =
    mode === "demo" && demoTemplateHint === "jewellery"
      ? demoJewelleryClientConfig
      : activeClientConfig;

  const packageType: PackageType =
    mode === "demo" ? APP_CONFIG.defaultPackage : staticClient.purchasedPackage;
  const baseEntitlements = getPackageFeatures(packageType);
  const hp = staticClient.brand.homepage;
  const resolvedTemplate = resolveTenantTemplateSelection({
    tenantId: staticClient.clientId,
    industryType: staticClient.brand.industry,
    packageType,
    entitledFeatures: baseEntitlements,
    designVariant:
      hp.designVariant ??
      (packageType === "basic" ? "basic" : "premium"),
    templateId: hp.templateId,
    templateVersion: hp.templateVersion,
    themeId: hp.themeId,
    businessMode: hp.businessMode,
    defaultLocale: hp.defaultLocale,
    supportedLocales: hp.supportedLocales,
    overrideBindings: hp.overrideBindings,
  });
  const enabledFeatures = applyBusinessModeToEntitlements(
    baseEntitlements,
    resolvedTemplate.businessMode
  );
  const designVariant: StorefrontDesignVariant = resolvedTemplate.designVariant;

  return {
    source: "static_fallback",
    mode,
    tenantId: staticClient.clientId,
    tenantSlug: staticClient.clientId,
    trustedHostname: null,
    packageType,
    designVariant,
    resolvedTemplate,
    enabledFeatures,
    brand: staticClient.brand,
    categories: staticClient.categories,
    occasions: staticClient.occasions,
    products: staticClient.products,
    instagramPosts: staticClient.brand.homepage.instagramPosts,
    brandHighlights: [
      {
        id: "collections",
        title:
          staticClient.brand.industry === "jewellery"
            ? "Royal Maharashtrian Bridal"
            : "Designer Ethnic Collections",
        detail:
          staticClient.brand.industry === "jewellery"
            ? "Nath, Thushi, Tanmani, Kolhapuri Saaj & Bridal Sets"
            : "Curated bridal, festive & couture silhouettes",
        icon: "sparkles",
      },
      {
        id: "whatsapp",
        title: "WhatsApp Enquiry",
        detail: "Direct piece-by-piece consultation & availability",
        icon: "message",
      },
    ],
    policies: policyPages,
  };
}

/**
 * Resolves storefront payload cleanly for the current Next.js Server Component render.
 * - During `STATIC_EXPORT=true` or Demo hosts: returns static Demo/client payload.
 * - During `verified_tenant`: queries D1 exclusively via `createTenantDb` (never client tenant_id).
 * - Rejects unknown/unverified/suspended tenant contexts (`null`).
 */
export async function getStorefrontForCurrentRequest(): Promise<SerializedStorefrontPayload | null> {
  if (process.env.STATIC_EXPORT === "true") {
    return buildStaticFallbackStorefront();
  }

  const routingCtx = await getServerRoutingContext();

  if (routingCtx.hostKind === "verified_tenant") {
    if (!routingCtx.tenantId) {
      return null;
    }
    const db = await getCloudflareDb();
    return loadTenantStorefrontById(db, routingCtx.tenantId, routingCtx.trustedHostname);
  }

  if (routingCtx.hostKind === "rejected_unknown") {
    return null;
  }

  let demoHint: "fashion" | "jewellery" | undefined;
  try {
    const { cookies, headers } = await import("next/headers");
    const h = await headers();
    const invokePath = h.get("x-invoke-path") ?? h.get("next-url") ?? "";
    if (invokePath.includes("/demo/jewellery-maison")) {
      demoHint = "jewellery";
    } else {
      const c = await cookies();
      const tplCookie = c.get("ddo_demo_template_v1")?.value;
      if (tplCookie === "jewellery") demoHint = "jewellery";
      else if (tplCookie === "fashion") demoHint = "fashion";
    }
  } catch {
    // Ignore headers/cookies outside request scope
  }

  return buildStaticFallbackStorefront(
    routingCtx.hostKind === "platform_demo" ? "demo" : undefined,
    demoHint
  );
}

/**
 * Server-side entitlement guard for storefront features.
 */
export function assertStorefrontFeature(
  storefront: SerializedStorefrontPayload,
  feature: FeatureKey
): { ok: true } | { ok: false; status: 403; error: string } {
  if (!storefront.enabledFeatures.includes(feature)) {
    return {
      ok: false,
      status: 403,
      error: `Feature '${feature}' is not enabled on package '${storefront.packageType}'.`,
    };
  }
  return { ok: true };
}

/**
 * Resolves a collection page catalog strictly within the active storefront while enforcing
 * server-side `productFilters` and `productSearch` entitlements.
 */
export function queryStorefrontCollection(
  storefront: SerializedStorefrontPayload,
  params: {
    slug: string;
    sortBy?: string | null;
    keyword?: string | null;
  }
): {
  title: string;
  subtitle: string;
  items: Product[];
  filtersApplied: boolean;
} {
  const { slug } = params;
  const canFilter = storefront.enabledFeatures.includes("productFilters");
  const canSearch = storefront.enabledFeatures.includes("productSearch");

  let title = "All Collections";
  let subtitle = `Curated catalog from ${storefront.brand.businessName}.`;
  let items = [...storefront.products];

  if (slug === "new-arrivals") {
    title = "New Arrivals";
    subtitle = "Latest seasonal silhouettes and handcrafted additions.";
    items = items.filter((p) => p.isNewArrival);
  } else if (slug === "best-sellers") {
    title = "Best Sellers";
    subtitle = "Most loved silhouettes by clients.";
    items = items.filter((p) => p.isBestSeller || p.isTrending);
  } else if (slug !== "all") {
    const matchedCat = storefront.categories.find((c) => c.slug === slug);
    const matchedOcc = storefront.occasions.find((o) => o.slug === slug);

    if (matchedCat) {
      title = matchedCat.title;
      subtitle = matchedCat.subtitle;
      items = items.filter((p) => p.categorySlug === slug);
    } else if (matchedOcc) {
      title = matchedOcc.title;
      subtitle = matchedOcc.description;
      items = items.filter((p) => p.occasion.includes(slug));
    } else {
      items = items.filter((p) => p.categorySlug === slug);
    }
  }

  let filtersApplied = false;
  if (canSearch && params.keyword?.trim()) {
    const q = params.keyword.trim().toLowerCase();
    items = items.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q)
    );
    filtersApplied = true;
  }

  if (canFilter && params.sortBy === "price-asc") {
    items.sort((a, b) => a.price - b.price);
    filtersApplied = true;
  } else if (canFilter && params.sortBy === "price-desc") {
    items.sort((a, b) => b.price - a.price);
    filtersApplied = true;
  }

  return { title, subtitle, items, filtersApplied };
}

export function getStorefrontProductBySlug(
  storefront: SerializedStorefrontPayload,
  slug: string
): Product | undefined {
  return storefront.products.find((p) => p.slug === slug);
}

/**
 * Generates tenant-specific Next.js SEO metadata (zero hardcoded client names).
 */
export function buildTenantRootMetadata(storefront: SerializedStorefrontPayload): Metadata {
  const { brand } = storefront;
  let metadataBase: URL | undefined;
  try {
    metadataBase = new URL(brand.seo.baseUrl);
  } catch {
    metadataBase = undefined;
  }

  return {
    ...(metadataBase ? { metadataBase } : {}),
    title: {
      default: `${brand.businessName} | ${brand.tagline}`,
      template: `%s | ${brand.businessName}`,
    },
    description: brand.description,
    keywords: brand.seo.keywords,
    icons: {
      icon: brand.faviconUrl,
    },
    openGraph: {
      type: "website",
      locale: "en_IN",
      siteName: brand.businessName,
      title: `${brand.businessName} — ${brand.tagline}`,
      description: brand.description,
      images: [
        {
          url: brand.seo.ogImage,
          width: 864,
          height: 1152,
          alt: `${brand.businessName} — ${brand.tagline}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: brand.businessName,
      description: brand.description,
      images: [brand.seo.ogImage],
    },
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Builds tenant-specific sitemap XML for verified custom domains in Cloudflare Workers.
 */
export function buildTenantSitemapXml(storefront: SerializedStorefrontPayload): string {
  const baseUrl = storefront.brand.seo.baseUrl.replace(/\/+$/g, "");
  const urls = [
    baseUrl,
    `${baseUrl}/about`,
    `${baseUrl}/contact`,
    `${baseUrl}/collections/all`,
    `${baseUrl}/collections/new-arrivals`,
    `${baseUrl}/collections/best-sellers`,
    ...storefront.categories.map((c) => `${baseUrl}/collections/${c.slug}`),
    ...storefront.products.map((p) => `${baseUrl}/products/${p.slug}`),
    ...Object.keys(storefront.policies).map((slug) => `${baseUrl}/care/${slug}`),
  ];

  const entries = urls
    .map((u) => `  <url><loc>${escapeXml(u)}</loc></url>`)
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export function buildTenantRobotsTxt(trustedHostname: string): string {
  return `User-Agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /store-admin/\nDisallow: /demo/\nDisallow: /internal/\nSitemap: https://${trustedHostname}/sitemap.xml\n`;
}
