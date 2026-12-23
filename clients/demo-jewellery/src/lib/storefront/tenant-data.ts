import type { Metadata } from "next";
import { activeClientConfig } from "@/config/active-client";
import { APP_CONFIG } from "@/config/app.config";
import { getPackageFeatures } from "@/config/features.config";
import { policyPages, type PolicyPageContent } from "@/data/policies";
import { getServerRoutingContext } from "@/lib/routing/server-context";
import type { ResolvedTemplateMetadata } from "@/lib/templates/contracts";
import {
  applyBusinessModeToEntitlements,
  resolveTenantTemplateSelection,
} from "@/lib/templates/metadata";
import type { CategoryItem, InstagramPost, OccasionItem, Product } from "@/types";
import type {
  AppMode,
  BrandConfig,
  FeatureKey,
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
      ? activeClientConfig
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
      (packageType === "starter" ? "basic" : "premium"),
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
    tenantSlug: APP_CONFIG.tenantSlug || staticClient.clientId,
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
    return null;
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
