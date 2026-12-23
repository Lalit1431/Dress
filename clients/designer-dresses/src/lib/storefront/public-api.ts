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
  PackageType,
} from "@/types/platform";

export interface PublicProductVariant {
  id?: string;
  sku: string;
  size: string;
  colorId?: string;
  colorName: string;
  colorHex?: string;
  priceInr?: number | null;
  originalPriceInr?: number | null;
  inStock: boolean;
  availableQuantity: number;
  imageUrl?: string | null;
}

export interface RuntimeCategoryItem extends CategoryItem {
  count?: number;
}

export interface RuntimeProduct extends Product {
  inStock?: boolean;
  availableQuantity?: number;
  variants?: PublicProductVariant[];
  defaultImages?: string[];
  colorGalleries?: Record<string, string[]>;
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
  colors: Array<{
    id?: string;
    name: string;
    hex: string;
    images?: Array<{ url: string; r2Key: string; altText: string; sortOrder: number; isPrimary?: boolean }>;
  }>;
  defaultImages?: Array<{ url: string; r2Key: string; altText: string; sortOrder: number; isPrimary?: boolean }>;
  sizes: string[];
  isNewArrival: boolean;
  isBestSeller: boolean;
  isTrending: boolean;
  images: Array<{ url: string; r2Key?: string; altText?: string; sortOrder: number }>;
  inStock: boolean;
  availableQuantity: number;
  variants?: PublicProductVariant[];
}

export interface PublicProductFacets {
  fabrics: string[];
  sizes: string[];
  colors: string[];
}

export interface PublicProductsResponse {
  ok: boolean;
  tenantSlug: string;
  businessMode: BusinessMode;
  priceVisible: boolean;
  items: PublicProductRecord[];
  facets?: PublicProductFacets;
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

export const DEFAULT_FALLBACK_IMAGE = "/images/editorial/brand-story.jpg";
const DEFAULT_FETCH_TIMEOUT_MS = 15_000;

export function normalizePublicMediaUrl(
  urlOrKey: string | undefined | null,
  tenantSlug = getConfiguredTenantSlug()
): string {
  const raw = (urlOrKey ?? "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw) || raw.startsWith("data:")) {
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

export class PublicApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "PublicApiError";
    this.status = status;
    this.code = code;
  }
}

async function fetchPublicJson<T>(path: string, externalSignal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, DEFAULT_FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(resolveApiUrl(path), {
      method: "GET",
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
    });
    const payload = (await res.json().catch(() => ({}))) as T & {
      error?: string;
      code?: string;
    };
    if (!res.ok) {
      throw new PublicApiError(
        res.status,
        payload?.error || `Request failed (${res.status})`,
        payload?.code
      );
    }
    return payload;
  } catch (err) {
    if (timedOut) {
      throw new PublicApiError(
        408,
        "Request timed out while contacting the storefront API. Please retry.",
        "REQUEST_TIMEOUT"
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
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
    fabric?: string;
    size?: string;
    color?: string;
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
  if (params.fabric) qs.set("fabric", params.fabric);
  if (params.size) qs.set("size", params.size);
  if (params.color) qs.set("color", params.color);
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

  const colorGalleries: Record<string, string[]> = {};
  const mappedColors = prod.colors.map((c) => {
    const gallery = Array.isArray(c.images)
      ? [...c.images]
          .sort((a, b) => {
            if (Boolean(a.isPrimary) !== Boolean(b.isPrimary)) return a.isPrimary ? -1 : 1;
            return a.sortOrder - b.sortOrder;
          })
          .map((img) => normalizePublicMediaUrl(img.url || img.r2Key, tenantSlug))
          .filter(Boolean)
      : [];
    if (gallery.length > 0) {
      if (c.id) colorGalleries[c.id.toLowerCase()] = gallery;
      colorGalleries[c.name.trim().toLowerCase()] = gallery;
    }
    return { name: c.name, hex: c.hex };
  });

  const defaultImages = Array.isArray(prod.defaultImages)
    ? [...prod.defaultImages]
        .sort((a, b) => {
          if (Boolean(a.isPrimary) !== Boolean(b.isPrimary)) return a.isPrimary ? -1 : 1;
          return a.sortOrder - b.sortOrder;
        })
        .map((img) => normalizePublicMediaUrl(img.url || img.r2Key, tenantSlug))
        .filter(Boolean)
    : undefined;

  const variants = Array.isArray(prod.variants)
    ? prod.variants.map((v) => ({
        ...v,
        imageUrl: v.imageUrl ? normalizePublicMediaUrl(v.imageUrl, tenantSlug) : null,
      }))
    : undefined;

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
    fabric: prod.fabric ?? "",
    colors: mappedColors,
    sizes: prod.sizes,
    images,
    defaultImages,
    colorGalleries,
    inStock: prod.inStock,
    availableQuantity: prod.availableQuantity,
    variants,
  };
}

export function mapPublicBusinessToRuntime(
  biz: PublicBusinessResponse,
  fallbackBrand: BrandConfig
) {
  const tenantSlug = biz.tenant.slug;
  const rawHp = (biz.homepage ?? {}) as Record<string, unknown>;
  const rawBasicHero = (rawHp.basicHero ?? {}) as Record<string, string | undefined>;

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

  const normalizedBasicHeroImage = rawBasicHero.heroImage
    ? normalizePublicMediaUrl(rawBasicHero.heroImage, tenantSlug)
    : fallbackBrand.homepage.basicHero.heroImage;
  const normalizedHeroCutout =
    typeof rawHp.heroImage === "string" && rawHp.heroImage.trim()
      ? normalizePublicMediaUrl(rawHp.heroImage, tenantSlug)
      : fallbackBrand.homepage.premiumHero.modelImage;

  const headlineFromSettings =
    (typeof rawHp.heroHeadline === "string" && rawHp.heroHeadline.trim()) ||
    rawBasicHero.headline ||
    "";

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
    description: biz.brand.description ?? "",
    descriptionMr: biz.brand.descriptionMr || fallbackBrand.descriptionMr,
    industry: (biz.tenant.industryType as IndustryType) || fallbackBrand.industry,
    // Fashion design system (colours & typography) remains owned by the independent frontend
    colors: fallbackBrand.colors,
    typography: fallbackBrand.typography,
    contact: {
      ...fallbackBrand.contact,
      email: biz.contact.email ?? "",
      phoneNumber: biz.contact.phoneNumber ?? "",
      whatsappNumber: biz.contact.whatsappNumber ?? "",
      whatsappDigits: biz.contact.whatsappDigits ?? "",
      whatsappDefaultMessage:
        biz.contact.whatsappDefaultMessage ||
        `Hello ${biz.brand.businessName || biz.tenant.businessName}, I would like to enquire about your collection.`,
      address: biz.contact.address ?? "",
      locationLabel: biz.contact.locationLabel ?? "",
      businessHours: biz.contact.businessHours ?? "",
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
        ...fallbackBrand.homepage.jewelleryTemplate,
        styleMode: "fashion",
        showPrices: biz.tenant.businessMode !== "catalogue_only",
      },
      premiumHero: {
        ...fallbackBrand.homepage.premiumHero,
        ...(headlineFromSettings
          ? {
              headlineLeft: headlineFromSettings,
              headlineRight: "",
            }
          : {}),
        ...(typeof rawHp.heroSubheadline === "string" && rawHp.heroSubheadline.trim()
          ? { description: rawHp.heroSubheadline.trim() }
          : {}),
        modelImage: normalizedHeroCutout,
      },
      basicHero: {
        ...fallbackBrand.homepage.basicHero,
        ...rawBasicHero,
        ...(headlineFromSettings ? { headline: headlineFromSettings } : {}),
        heroImage: normalizedBasicHeroImage,
      },
      about: {
        ...fallbackBrand.homepage.about,
        heading: biz.brand.businessName || biz.tenant.businessName,
        headingHighlight: "",
        paragraphs: biz.brand.description?.trim() ? [biz.brand.description.trim()] : [],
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
      ogImage:
        (biz.seo.ogImageUrl ? normalizePublicMediaUrl(biz.seo.ogImageUrl, tenantSlug) : "") ||
        resolvedLogoUrl ||
        fallbackBrand.seo.ogImage,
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
