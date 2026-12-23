import type { PublicStorefrontExtensionsResponse } from "@shared/extensions/contracts";
import type { PublicCustomFieldValue } from "@shared/extensions/types";
import { getConfiguredTenantSlug, resolveApiUrl } from "@/lib/clientApi";
import { applyBusinessModeToEntitlements, resolveTenantTemplateSelection } from "@/lib/templates/metadata";
import { getPackageFeatures } from "@/config/features.config";
import { policyPages, type PolicyPageContent } from "@/data/policies";
import type { CategoryItem, Product } from "@/types";
import type {
  BrandConfig,
  BusinessMode,
  FeatureKey,
  IndustryType,
  JewelleryStyleMode,
  JewelleryTemplateConfig,
  PackageType,
} from "@/types/platform";

export interface PublicProductVariant {
  sku: string;
  size: string;
  colorName: string;
  inStock: boolean;
  availableQuantity: number;
}

export interface RuntimeCategoryItem extends CategoryItem {
  count?: number;
}

export interface RuntimeProduct extends Product {
  inStock?: boolean;
  availableQuantity?: number;
  variants?: PublicProductVariant[];
}

export interface PublicBusinessResponse {
  ok: boolean;
  tenant: {
    slug: string;
    businessName: string;
    industryType: string;
    packageId: PackageType;
    businessMode: BusinessMode;
    defaultLocale: string;
    supportedLocales: string[];
  };
  brand: {
    businessName: string;
    businessNameMr?: string;
    shortName?: string;
    tagline?: string;
    taglineMr?: string;
    description?: string;
    descriptionMr?: string;
    logoUrl?: string;
    faviconUrl?: string;
    faviconUpdatedAt?: string;
    colors?: Record<string, unknown>;
    typography?: Record<string, unknown>;
  };
  contact: {
    email?: string;
    phoneNumber?: string;
    whatsappNumber?: string;
    whatsappDigits?: string;
    whatsappDefaultMessage?: string;
    address?: string;
    locationLabel?: string;
    businessHours?: string;
    social?: {
      instagramHandle?: string;
      instagramUrl?: string;
    };
  };
  homepage: {
    designVariant?: string;
    jewelleryTemplate?: Record<string, unknown>;
    basicHero?: Record<string, unknown>;
    heroSlides?: unknown[];
    editorialBanner?: Record<string, unknown>;
    instagramPosts?: unknown[];
  };
  seo: {
    title?: string;
    description?: string;
    ogImageUrl?: string;
  };
  policies?: Record<string, PolicyPageContent>;
  enabledFeatures: FeatureKey[];
  extensions?: PublicStorefrontExtensionsResponse;
}

export interface PublicCategoryRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  gridSpan: string;
  sortOrder: number;
  activeProductCount: number;
}

export interface PublicCategoriesResponse {
  ok: boolean;
  tenantSlug: string;
  items: PublicCategoryRecord[];
}

export interface PublicProductRecord {
  id: string;
  slug: string;
  code: string;
  name: string;
  category: {
    id: string;
    slug: string;
    title: string;
  };
  priceInr: number | null;
  originalPriceInr: number | null;
  priceVisible: boolean;
  shortDescription: string;
  craftDetails?: string[];
  publicCustomFields?: PublicCustomFieldValue[];
  fabric: string;
  colors: Array<{ name: string; hex: string }>;
  sizes: string[];
  isNewArrival: boolean;
  isBestSeller: boolean;
  isTrending: boolean;
  images: Array<{ url: string; r2Key?: string; altText?: string; sortOrder: number }>;
  inStock: boolean;
  availableQuantity: number;
  variants?: PublicProductVariant[];
}

export interface PublicProductsResponse {
  ok: boolean;
  tenantSlug: string;
  businessMode: BusinessMode;
  priceVisible: boolean;
  items: PublicProductRecord[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface PublicProductDetailResponse {
  ok: boolean;
  tenantSlug: string;
  businessMode: BusinessMode;
  priceVisible: boolean;
  product: PublicProductRecord;
}

const DEFAULT_FALLBACK_IMAGE = "/images/jewellery/cat-bridal-jewellery.jpg";

export function normalizePublicMediaUrl(
  urlOrKey: string | undefined | null,
  tenantSlug = getConfiguredTenantSlug()
): string {
  const raw = (urlOrKey ?? "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) {
    return raw;
  }
  if (raw.startsWith("/api/public/media")) {
    const parsed = new URL(raw, "https://placeholder.local");
    if (tenantSlug && !parsed.searchParams.has("tenant")) {
      parsed.searchParams.set("tenant", tenantSlug);
    }
    return resolveApiUrl(`${parsed.pathname}${parsed.search}`);
  }
  if (raw.startsWith("tenants/")) {
    const params = new URLSearchParams({ key: raw });
    if (tenantSlug) params.set("tenant", tenantSlug);
    return resolveApiUrl(`/api/public/media?${params.toString()}`);
  }
  return raw;
}

async function fetchPublicJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(resolveApiUrl(path), {
    method: "GET",
    credentials: "omit",
    cache: "no-store",
    signal,
  });
  const payload = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(payload?.error || `Request failed (${res.status})`);
  }
  return payload;
}

export function fetchPublicBusiness(
  tenantSlug: string,
  signal?: AbortSignal
): Promise<PublicBusinessResponse> {
  return fetchPublicJson<PublicBusinessResponse>(
    `/api/v1/storefront/${encodeURIComponent(tenantSlug)}/business`,
    signal
  );
}

export function fetchPublicCategories(
  tenantSlug: string,
  signal?: AbortSignal
): Promise<PublicCategoriesResponse> {
  return fetchPublicJson<PublicCategoriesResponse>(
    `/api/v1/storefront/${encodeURIComponent(tenantSlug)}/categories`,
    signal
  );
}

export function fetchPublicProducts(
  tenantSlug: string,
  params: {
    page?: number;
    pageSize?: number;
    category?: string;
    q?: string;
    newArrival?: boolean;
    bestSeller?: boolean;
    trending?: boolean;
    sort?: "newest" | "price_asc" | "price_desc";
    customFieldFilters?: Record<string, string>;
  } = {},
  signal?: AbortSignal
): Promise<PublicProductsResponse> {
  const qs = new URLSearchParams();
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));
  if (params.category) qs.set("category", params.category);
  if (params.q) qs.set("q", params.q);
  if (params.newArrival) qs.set("newArrival", "true");
  if (params.bestSeller) qs.set("bestSeller", "true");
  if (params.trending) qs.set("trending", "true");
  if (params.sort) qs.set("sort", params.sort);
  if (params.customFieldFilters) {
    for (const [key, val] of Object.entries(params.customFieldFilters)) {
      const cleanKey = key.trim();
      const cleanVal = val.trim();
      if (cleanKey && cleanVal) {
        qs.set(cleanKey.startsWith("cf.") ? cleanKey : `cf.${cleanKey}`, cleanVal);
      }
    }
  }
  const queryStr = qs.toString();
  return fetchPublicJson<PublicProductsResponse>(
    `/api/v1/storefront/${encodeURIComponent(tenantSlug)}/products${queryStr ? `?${queryStr}` : ""}`,
    signal
  );
}

export async function fetchAllPublicProducts(
  tenantSlug: string,
  signal?: AbortSignal
): Promise<PublicProductsResponse> {
  const first = await fetchPublicProducts(tenantSlug, { page: 1, pageSize: 100 }, signal);
  if (first.pagination.totalPages <= 1) {
    return first;
  }
  const allItems = [...first.items];
  for (let p = 2; p <= first.pagination.totalPages; p += 1) {
    const next = await fetchPublicProducts(tenantSlug, { page: p, pageSize: 100 }, signal);
    allItems.push(...next.items);
  }
  return {
    ...first,
    items: allItems,
  };
}

export function fetchPublicProductBySlug(
  tenantSlug: string,
  productSlug: string,
  signal?: AbortSignal
): Promise<PublicProductDetailResponse> {
  return fetchPublicJson<PublicProductDetailResponse>(
    `/api/v1/storefront/${encodeURIComponent(tenantSlug)}/products/${encodeURIComponent(productSlug)}`,
    signal
  );
}

const MAX_BATCH_IDS = 50;

export interface PublicBatchProductsResult {
  items: PublicProductRecord[];
  requestedIds: string[];
  priceVisible: boolean;
  businessMode: BusinessMode;
}

export async function fetchPublicProductsByIds(
  tenantSlug: string,
  ids: readonly string[],
  signal?: AbortSignal
): Promise<PublicBatchProductsResult> {
  const seen = new Set<string>();
  const requestedIds: string[] = [];
  for (const raw of ids) {
    const clean = raw.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    requestedIds.push(clean);
  }

  if (requestedIds.length === 0) {
    return {
      items: [],
      requestedIds: [],
      priceVisible: true,
      businessMode: "ecommerce",
    };
  }

  const chunks: string[][] = [];
  for (let i = 0; i < requestedIds.length; i += MAX_BATCH_IDS) {
    chunks.push(requestedIds.slice(i, i + MAX_BATCH_IDS));
  }

  const responses = await Promise.all(
    chunks.map((chunk) => {
      const encodedIds = chunk.map((id) => encodeURIComponent(id)).join(",");
      return fetchPublicJson<PublicProductsResponse>(
        `/api/v1/storefront/${encodeURIComponent(tenantSlug)}/products?ids=${encodedIds}`,
        signal
      );
    })
  );

  const byId = new Map<string, PublicProductRecord>();
  for (const res of responses) {
    for (const item of res.items) {
      byId.set(item.id, item);
    }
  }

  const orderedItems = requestedIds
    .map((id) => byId.get(id))
    .filter((item): item is PublicProductRecord => Boolean(item));

  return {
    items: orderedItems,
    requestedIds,
    priceVisible: responses[0]?.priceVisible ?? true,
    businessMode: responses[0]?.businessMode ?? "ecommerce",
  };
}

export function mapPublicCategoryToItem(
  cat: PublicCategoryRecord,
  tenantSlug: string
): RuntimeCategoryItem {
  const rawImage = (cat.imageUrl ?? "").trim();
  const isLegacyUnconfiguredDemo = rawImage.startsWith("/images/categories/");
  const normalizedImg =
    rawImage && !isLegacyUnconfiguredDemo
      ? normalizePublicMediaUrl(rawImage, tenantSlug)
      : "";
  return {
    slug: cat.slug,
    title: cat.title,
    subtitle: cat.subtitle,
    image: normalizedImg,
    gridSpan:
      cat.gridSpan === "tall" || cat.gridSpan === "wide" ? cat.gridSpan : "standard",
    count: typeof cat.activeProductCount === "number" ? cat.activeProductCount : 0,
  };
}

export function mapPublicProductToProduct(
  prod: PublicProductRecord,
  tenantSlug: string
): RuntimeProduct {
  const sortedImages = [...prod.images]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((img) => normalizePublicMediaUrl(img.url || img.r2Key, tenantSlug))
    .filter(Boolean);

  const images: [string, ...string[]] =
    sortedImages.length > 0
      ? [sortedImages[0], ...sortedImages.slice(1)]
      : [DEFAULT_FALLBACK_IMAGE];

  return {
    id: prod.id,
    slug: prod.slug,
    code: prod.code,
    name: prod.name,
    category: prod.category.title,
    categorySlug: prod.category.slug,
    occasion: [],
    price: prod.priceInr ?? 0,
    originalPrice: prod.originalPriceInr ?? undefined,
    hidePrice: !prod.priceVisible,
    isDemoPrice: false,
    deliveryNote: "",
    isNewArrival: prod.isNewArrival,
    isBestSeller: prod.isBestSeller,
    isTrending: prod.isTrending,
    shortDescription: prod.shortDescription,
    craftDetails: prod.craftDetails ?? [],
    publicCustomFields: Array.isArray(prod.publicCustomFields) ? prod.publicCustomFields : [],
    fabric: prod.fabric,
    colors: prod.colors.length > 0 ? prod.colors : [{ name: "Default", hex: "#C5A059" }],
    sizes: prod.sizes.length > 0 ? prod.sizes : ["Free Size"],
    images,
    inStock: prod.inStock,
    availableQuantity: prod.availableQuantity,
    variants: prod.variants,
  };
}

export function mapPublicBusinessToRuntime(
  biz: PublicBusinessResponse,
  fallbackBrand: BrandConfig
) {
  const tenantSlug = biz.tenant.slug;
  const rawColors = (biz.brand.colors ?? {}) as Record<string, string | undefined>;
  const rawTypography = (biz.brand.typography ?? {}) as Record<string, string | undefined>;
  const rawHp = biz.homepage ?? {};

  const primary = rawColors.primary || fallbackBrand.colors.primary;
  const accent = rawColors.accent || rawColors.secondary || fallbackBrand.colors.accent;
  const background = rawColors.background || fallbackBrand.colors.background;

  const rawJt = rawHp.jewelleryTemplate as Partial<JewelleryTemplateConfig> | undefined;
  const fallbackJt = fallbackBrand.homepage.jewelleryTemplate;
  const rawStyleMode = rawJt?.styleMode ?? fallbackJt?.styleMode;
  const styleMode: JewelleryStyleMode =
    rawStyleMode === "luxury" || rawStyleMode === "fashion" || rawStyleMode === "both"
      ? rawStyleMode
      : "both";
  const resolvedLogoUrl = biz.brand.logoUrl
    ? normalizePublicMediaUrl(biz.brand.logoUrl, tenantSlug)
    : undefined;
  const rawNormalizedFaviconUrl = biz.brand.faviconUrl
    ? normalizePublicMediaUrl(biz.brand.faviconUrl, tenantSlug)
    : "";
  const isCustomFavicon =
    Boolean(rawNormalizedFaviconUrl) && rawNormalizedFaviconUrl !== fallbackBrand.faviconUrl;
  const resolvedFaviconUrl = (() => {
    if (!isCustomFavicon) return fallbackBrand.faviconUrl;
    const version = (biz.brand.faviconUpdatedAt ?? "").trim();
    if (!version || rawNormalizedFaviconUrl.startsWith("data:")) {
      return rawNormalizedFaviconUrl;
    }
    const sep = rawNormalizedFaviconUrl.includes("?") ? "&" : "?";
    return `${rawNormalizedFaviconUrl}${sep}v=${encodeURIComponent(version)}`;
  })();
  const seoTitle = biz.seo.title || biz.brand.businessName || biz.tenant.businessName;
  const seoDescription = biz.seo.description || biz.brand.description || fallbackBrand.description;

  const brand: BrandConfig = {
    ...fallbackBrand,
    businessName: biz.brand.businessName || biz.tenant.businessName,
    businessNameMr: biz.brand.businessNameMr || fallbackBrand.businessNameMr,
    shortName: biz.brand.shortName || biz.brand.businessName || biz.tenant.businessName,
    logoUrl: resolvedLogoUrl,
    logoTextTop: (biz.brand.businessName || biz.tenant.businessName).toUpperCase(),
    logoTextBottom: biz.brand.tagline || fallbackBrand.logoTextBottom,
    faviconUrl: resolvedFaviconUrl,
    tagline: biz.brand.tagline || fallbackBrand.tagline,
    taglineMr: biz.brand.taglineMr || fallbackBrand.taglineMr,
    description: biz.brand.description || fallbackBrand.description,
    descriptionMr: biz.brand.descriptionMr || fallbackBrand.descriptionMr,
    industry: (biz.tenant.industryType as IndustryType) || fallbackBrand.industry,
    colors: {
      ...fallbackBrand.colors,
      primary,
      primaryDeep: rawColors.primaryDeep || primary,
      accent,
      accentLight: rawColors.accentLight || accent,
      background,
    },
    typography: {
      ...fallbackBrand.typography,
      displayFont: rawTypography.displayFont || fallbackBrand.typography.displayFont,
      editorialFont: rawTypography.editorialFont || fallbackBrand.typography.editorialFont,
      sansFont: rawTypography.sansFont || fallbackBrand.typography.sansFont,
    },
    contact: {
      ...fallbackBrand.contact,
      email: biz.contact.email ?? "",
      phoneNumber: biz.contact.phoneNumber ?? "",
      whatsappNumber: biz.contact.whatsappNumber ?? "",
      whatsappDigits: biz.contact.whatsappDigits ?? "",
      whatsappDefaultMessage:
        biz.contact.whatsappDefaultMessage || fallbackBrand.contact.whatsappDefaultMessage,
      address: biz.contact.address ?? "",
      locationLabel: biz.contact.locationLabel ?? "",
      businessHours: biz.contact.businessHours || fallbackBrand.contact.businessHours,
    },
    social: {
      ...fallbackBrand.social,
      instagramHandle: biz.contact.social?.instagramHandle ?? "",
      instagramUrl: biz.contact.social?.instagramUrl ?? "",
    },
    homepage: {
      ...fallbackBrand.homepage,
      designVariant:
        rawHp.designVariant === "basic" ||
        rawHp.designVariant === "premium" ||
        rawHp.designVariant === "jewellery"
          ? rawHp.designVariant
          : fallbackBrand.homepage.designVariant,
      jewelleryTemplate: {
        ...fallbackJt,
        ...rawJt,
        styleMode,
        showPrices: biz.tenant.businessMode !== "catalogue_only",
      },
      basicHero: {
        ...fallbackBrand.homepage.basicHero,
        ...(rawHp.basicHero ?? {}),
      },
      defaultLocale: (biz.tenant.defaultLocale as "en" | "mr") || "en",
      supportedLocales:
        biz.tenant.supportedLocales.length > 0
          ? (biz.tenant.supportedLocales as Array<"en" | "mr">)
          : ["en"],
      businessMode: biz.tenant.businessMode,
    },
    seo: {
      ...fallbackBrand.seo,
      ogImage: resolvedLogoUrl || fallbackBrand.seo.ogImage,
    },
  };

  const packageType = biz.tenant.packageId;
  const baseEntitlements = getPackageFeatures(packageType);
  const resolvedTemplate = resolveTenantTemplateSelection({
    tenantId: biz.tenant.slug,
    industryType: brand.industry,
    packageType,
    entitledFeatures: baseEntitlements,
    designVariant: brand.homepage.designVariant,
    businessMode: biz.tenant.businessMode,
    defaultLocale: brand.homepage.defaultLocale,
    supportedLocales: brand.homepage.supportedLocales,
  });

  const enabledFeatures = new Set<FeatureKey>(
    biz.enabledFeatures.length > 0
      ? biz.enabledFeatures
      : applyBusinessModeToEntitlements(baseEntitlements, resolvedTemplate.businessMode)
  );

  return {
    tenantSlug: biz.tenant.slug,
    packageType,
    brand,
    logoUrl: resolvedLogoUrl,
    seoTitle,
    seoDescription,
    resolvedTemplate,
    enabledFeatures,
    policies:
      biz.policies && Object.keys(biz.policies).length > 0
        ? { ...policyPages, ...biz.policies }
        : policyPages,
  };
}
