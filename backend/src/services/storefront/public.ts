import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  categories,
  inventory,
  productImages,
  products,
  subscriptions,
  tenants,
  tenantSettings,
} from "@/db/schema";
import { getPackageEntitlements } from "@/db/tenant";
import {
  classifyHostAndRoute,
  type TenantHostResolver,
  type TrustedHostConfig,
} from "@/lib/routing/host-classifier";
import type { BusinessMode, FeatureKey, PackageType } from "@/types/platform";
import { normalizeColorEntries, resolveColorHexByName, slugifyColorId } from "@shared/contracts/variants";
import { resolveAllExtensionsForTenant, resolveExtensionAvailability } from "@/extensions/resolver";
import {
  findProductIdsMatchingCustomFilters,
  getPublicProductCustomFieldsMap,
} from "@/extensions/custom-fields/service";
import { CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY } from "@shared/extensions/types";

export interface PublicStorefrontDeps {
  db: AppDatabase;
  requestUrl: string;
  hostHeader?: string | null;
  hostConfig?: TrustedHostConfig;
  resolveTenantByHost: TenantHostResolver;
}

export interface PublicServiceResult {
  status: number;
  body: Record<string, unknown>;
}

const SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

const VALID_BUSINESS_MODES = new Set<BusinessMode>([
  "catalogue_only",
  "catalogue_whatsapp",
  "ecommerce",
]);

const ECOMMERCE_ONLY_FEATURES = new Set<FeatureKey>([
  "shoppingCart",
  "whatsappOrdering",
  "paymentGateway",
  "orderManagement",
  "orderTracking",
  "salesAnalytics",
  "couponManagement",
  "customerAuth",
]);

const WHATSAPP_FEATURES = new Set<FeatureKey>([
  "whatsappEnquiry",
  "resellerEnquiries",
]);

function deriveBusinessMode(features: readonly FeatureKey[]): BusinessMode {
  if (
    features.includes("shoppingCart") ||
    features.includes("paymentGateway") ||
    features.includes("orderManagement")
  ) {
    return "ecommerce";
  }
  if (features.includes("whatsappEnquiry") || features.includes("whatsappOrdering")) {
    return "catalogue_whatsapp";
  }
  return "catalogue_only";
}

function filterFeaturesByBusinessMode(
  features: readonly FeatureKey[],
  mode: BusinessMode
): FeatureKey[] {
  if (mode === "ecommerce") return [...features];
  if (mode === "catalogue_whatsapp") {
    return features.filter((f) => !ECOMMERCE_ONLY_FEATURES.has(f));
  }
  return features.filter((f) => !ECOMMERCE_ONLY_FEATURES.has(f) && !WHATSAPP_FEATURES.has(f));
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizeWhatsappDigits(raw?: string | null): string {
  if (!raw) return "";
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return "";
  return digits.length === 10 ? `91${digits}` : digits;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

interface RawImageRow {
  productId?: string;
  r2Key: string;
  url: string;
  altText: string;
  sortOrder: number;
  colorId: string | null;
  colorName: string | null;
  variantSku: string | null;
  isPrimary: boolean;
}

interface RawInventoryRow {
  id: string;
  productId?: string;
  sku: string;
  size: string;
  colorName: string;
  colorId: string | null;
  colorHex: string | null;
  priceOverrideInr: number | null;
  originalPriceOverrideInr: number | null;
  isActive: boolean;
  quantity: number;
  reservedQuantity: number;
}

function buildPublicProductMediaAndVariants(params: {
  basePriceInr: number;
  baseOriginalPriceInr: number | null;
  priceVisible: boolean;
  rawColors: unknown;
  rawImages: RawImageRow[];
  rawInventory: RawInventoryRow[];
}) {
  const normalizedColors = normalizeColorEntries(params.rawColors);
  const colorById = new Map(normalizedColors.map((c) => [c.id, c]));
  const colorByName = new Map(normalizedColors.map((c) => [c.name.toLowerCase(), c]));

  const defaultImages: Array<{
    url: string;
    r2Key: string;
    altText: string;
    sortOrder: number;
    isPrimary: boolean;
  }> = [];

  const imagesByColorId = new Map<
    string,
    Array<{
      url: string;
      r2Key: string;
      altText: string;
      sortOrder: number;
      isPrimary: boolean;
    }>
  >();

  const imageByVariantSku = new Map<string, string>();

  for (const img of params.rawImages) {
    const publicImg = {
      url: img.url,
      r2Key: img.r2Key,
      altText: img.altText,
      sortOrder: img.sortOrder,
      isPrimary: Boolean(img.isPrimary),
    };

    if (img.variantSku && img.variantSku.trim()) {
      const skuKey = img.variantSku.trim().toUpperCase();
      if (!imageByVariantSku.has(skuKey) || img.isPrimary) {
        imageByVariantSku.set(skuKey, img.url);
      }
    }

    const cid = img.colorId?.trim();
    const cname = img.colorName?.trim().toLowerCase();
    const resolvedColor =
      (cid ? colorById.get(cid) : undefined) ??
      (cname ? colorByName.get(cname) : undefined);

    if (resolvedColor) {
      const list = imagesByColorId.get(resolvedColor.id) ?? [];
      list.push(publicImg);
      imagesByColorId.set(resolvedColor.id, list);
    } else if (cid) {
      const list = imagesByColorId.get(cid) ?? [];
      list.push(publicImg);
      imagesByColorId.set(cid, list);
    } else {
      defaultImages.push(publicImg);
    }
  }

  const sortGallery = <T extends { isPrimary: boolean; sortOrder: number }>(arr: T[]) =>
    arr.slice().sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return a.sortOrder - b.sortOrder;
    });

  const colors = normalizedColors.map((c) => ({
    id: c.id,
    name: c.name,
    hex: c.hex,
    images: sortGallery(imagesByColorId.get(c.id) ?? []),
  }));

  const sortedDefaultImages = sortGallery(defaultImages);

  const activeInv = params.rawInventory.filter((v) => v.isActive !== false);
  const variants = activeInv.map((inv) => {
    const avail = Math.max(0, inv.quantity - inv.reservedQuantity);
    const matchedColor =
      (inv.colorId ? colorById.get(inv.colorId) : undefined) ??
      colorByName.get(inv.colorName.trim().toLowerCase());
    const colorId = inv.colorId || matchedColor?.id || slugifyColorId(inv.colorName);
    const colorHex =
      inv.colorHex && /^#[0-9a-fA-F]{3,8}$/.test(inv.colorHex)
        ? inv.colorHex.toUpperCase()
        : matchedColor?.hex || resolveColorHexByName(inv.colorName);

    const effPrice =
      typeof inv.priceOverrideInr === "number" && inv.priceOverrideInr > 0
        ? inv.priceOverrideInr
        : params.basePriceInr;
    const effOrigPrice =
      typeof inv.originalPriceOverrideInr === "number" && inv.originalPriceOverrideInr > 0
        ? inv.originalPriceOverrideInr
        : params.baseOriginalPriceInr;

    const skuUpper = inv.sku.trim().toUpperCase();
    const colorGallery = imagesByColorId.get(colorId);
    const imageUrl =
      imageByVariantSku.get(skuUpper) ??
      (colorGallery && colorGallery.length > 0 ? sortGallery(colorGallery)[0].url : null) ??
      (sortedDefaultImages.length > 0 ? sortedDefaultImages[0].url : null);

    return {
      id: inv.id,
      sku: inv.sku,
      colorId,
      colorName: inv.colorName,
      colorHex,
      size: inv.size,
      priceInr: params.priceVisible ? effPrice : null,
      originalPriceInr: params.priceVisible ? effOrigPrice : null,
      inStock: avail > 0,
      availableQuantity: avail,
      imageUrl,
    };
  });

  const totalAvailable = variants.reduce((sum, v) => sum + v.availableQuantity, 0);

  return {
    colors,
    defaultImages: sortedDefaultImages,
    images: params.rawImages.map((img) => ({
      url: img.url,
      r2Key: img.r2Key,
      altText: img.altText,
      sortOrder: img.sortOrder,
      colorId: img.colorId ?? null,
      colorName: img.colorName ?? null,
      variantSku: img.variantSku ?? null,
      isPrimary: Boolean(img.isPrimary),
    })),
    variants,
    availableQuantity: totalAvailable,
    inStock: totalAvailable > 0,
  };
}

export async function assertActiveStorefrontSubscription(
  db: AppDatabase,
  tenantId: string
): Promise<{ ok: true } | { ok: false; status: 403; error: string; code: string }> {
  const subRows = await db
    .select({ status: subscriptions.status })
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, tenantId))
    .limit(1);
  const sub = subRows[0];
  if (sub && sub.status === "cancelled") {
    return {
      ok: false,
      status: 403,
      error: "Storefront subscription is cancelled.",
      code: "SUBSCRIPTION_CANCELLED",
    };
  }
  return { ok: true };
}

export async function resolvePublicStorefrontTenant(
  deps: PublicStorefrontDeps,
  rawTenantSlug: string
): Promise<
  | {
      ok: true;
      tenant: {
        id: string;
        slug: string;
        businessName: string;
        industryType: string;
        packageId: PackageType;
        businessMode: BusinessMode;
        defaultLocale: string;
        supportedLocales: string[];
        enabledFeatures: FeatureKey[];
      };
    }
  | { ok: false; res: PublicServiceResult }
> {
  const tenantSlug = rawTenantSlug.trim().toLowerCase();
  if (!tenantSlug || !SLUG_REGEX.test(tenantSlug)) {
    return {
      ok: false,
      res: { status: 400, body: { error: "Invalid tenant slug.", code: "INVALID_TENANT_SLUG" } },
    };
  }

  const rows = await deps.db
    .select({
      id: tenants.id,
      slug: tenants.slug,
      businessName: tenants.businessName,
      industryType: tenants.industryType,
      packageId: tenants.packageId,
      businessMode: tenants.businessMode,
      status: tenants.status,
      defaultLocale: tenants.defaultLocale,
      supportedLocalesJson: tenants.supportedLocalesJson,
    })
    .from(tenants)
    .where(eq(tenants.slug, tenantSlug))
    .limit(1);

  const tenant = rows[0];
  if (!tenant || tenant.status !== "active") {
    return {
      ok: false,
      res: { status: 404, body: { error: "Storefront not found.", code: "STOREFRONT_NOT_FOUND" } },
    };
  }

  const subCheck = await assertActiveStorefrontSubscription(deps.db, tenant.id);
  if (!subCheck.ok) {
    return {
      ok: false,
      res: { status: subCheck.status, body: { error: subCheck.error, code: subCheck.code } },
    };
  }

  const decision = await classifyHostAndRoute({
    requestUrl: deps.requestUrl,
    hostHeader: deps.hostHeader,
    pathname: `/api/v1/storefront/${tenantSlug}`,
    hostConfig: deps.hostConfig,
    resolveTenantByHost: deps.resolveTenantByHost,
  });

  if (
    decision.hostKind === "verified_tenant" &&
    decision.tenantContext &&
    decision.tenantContext.tenantId !== tenant.id
  ) {
    return {
      ok: false,
      res: {
        status: 403,
        body: {
          error: "Conflicting verified host and tenant mapping.",
          code: "TENANT_HOST_MISMATCH",
        },
      },
    };
  }

  const packageId = tenant.packageId as PackageType;
  const rawFeatures = Array.from(await getPackageEntitlements(deps.db, packageId));
  const resolvedMode: BusinessMode =
    tenant.businessMode && VALID_BUSINESS_MODES.has(tenant.businessMode as BusinessMode)
      ? (tenant.businessMode as BusinessMode)
      : deriveBusinessMode(rawFeatures);
  const enabledFeatures = filterFeaturesByBusinessMode(rawFeatures, resolvedMode);
  const supportedLocales = asStringArray(safeJsonParse(tenant.supportedLocalesJson, ["en"]));

  return {
    ok: true,
    tenant: {
      id: tenant.id,
      slug: tenant.slug,
      businessName: tenant.businessName,
      industryType: tenant.industryType,
      packageId,
      businessMode: resolvedMode,
      defaultLocale: tenant.defaultLocale || "en",
      supportedLocales: supportedLocales.length > 0 ? supportedLocales : ["en"],
      enabledFeatures,
    },
  };
}

export async function getPublicStorefrontBusiness(
  deps: PublicStorefrontDeps,
  rawTenantSlug: string
): Promise<PublicServiceResult> {
  const resolved = await resolvePublicStorefrontTenant(deps, rawTenantSlug);
  if (!resolved.ok) return resolved.res;
  const { tenant } = resolved;

  const settingsRows = await deps.db
    .select({
      brandJson: tenantSettings.brandJson,
      contactJson: tenantSettings.contactJson,
      homepageJson: tenantSettings.homepageJson,
      seoJson: tenantSettings.seoJson,
      policiesJson: tenantSettings.policiesJson,
      updatedAt: tenantSettings.updatedAt,
    })
    .from(tenantSettings)
    .where(eq(tenantSettings.tenantId, tenant.id))
    .limit(1);

  const settings = settingsRows[0];
  const rawBrand = safeJsonParse<Record<string, unknown>>(settings?.brandJson, {});
  const rawContact = safeJsonParse<Record<string, unknown>>(settings?.contactJson, {});
  const rawHomepage = safeJsonParse<Record<string, unknown>>(settings?.homepageJson, {});
  const rawSeo = safeJsonParse<Record<string, unknown>>(settings?.seoJson, {});
  const rawPolicies = safeJsonParse<Record<string, unknown>>(settings?.policiesJson, {});
  const rawSocial = asRecord(rawContact.social);

  const phoneNumberRaw = asString(rawContact.phoneNumber) || asString(rawContact.mobile);
  const whatsappRaw =
    asString(rawContact.whatsappNumber) ||
    asString(rawContact.whatsapp) ||
    phoneNumberRaw;
  const whatsappDigits =
    asString(rawContact.whatsappDigits) || normalizeWhatsappDigits(whatsappRaw);

  const colors = asRecord(rawBrand.colors);
  const typography = asRecord(rawBrand.typography);

  const rawLogoR2Key = asString(rawBrand.logoR2Key);
  const resolvedLogoUrl =
    asString(rawBrand.logoUrl) ||
    (rawLogoR2Key ? `/api/public/media?key=${encodeURIComponent(rawLogoR2Key)}` : "");

  const rawFaviconR2Key = asString(rawBrand.faviconR2Key);
  const resolvedFaviconUrl =
    asString(rawBrand.faviconUrl) ||
    (rawFaviconR2Key ? `/api/public/media?key=${encodeURIComponent(rawFaviconR2Key)}` : "");
  const faviconUpdatedAt = asString(rawBrand.faviconUpdatedAt) || asString(settings?.updatedAt);

  return {
    status: 200,
    body: {
      ok: true,
      tenant: {
        slug: tenant.slug,
        businessName: tenant.businessName,
        industryType: tenant.industryType,
        packageId: tenant.packageId,
        businessMode: tenant.businessMode,
        defaultLocale: tenant.defaultLocale,
        supportedLocales: tenant.supportedLocales,
      },
      brand: {
        businessName: asString(rawBrand.businessName, tenant.businessName),
        businessNameMr: asString(rawBrand.businessNameMr),
        shortName: asString(rawBrand.shortName, tenant.businessName),
        tagline: asString(rawBrand.tagline),
        taglineMr: asString(rawBrand.taglineMr),
        description: asString(rawBrand.description),
        descriptionMr: asString(rawBrand.descriptionMr),
        logoUrl: resolvedLogoUrl,
        faviconUrl: resolvedFaviconUrl,
        faviconUpdatedAt,
        colors,
        typography,
      },
      contact: {
        email: asString(rawContact.email),
        phoneNumber: phoneNumberRaw,
        whatsappNumber: whatsappRaw,
        whatsappDigits,
        whatsappDefaultMessage: asString(rawContact.whatsappDefaultMessage),
        address: asString(rawContact.address),
        locationLabel: asString(rawContact.locationLabel),
        businessHours: asString(rawContact.businessHours),
        social: {
          instagramHandle: asString(rawSocial.instagramHandle),
          instagramUrl: asString(rawSocial.instagramUrl) || asString(rawContact.instagramUrl),
        },
      },
      homepage: {
        designVariant: asString(rawHomepage.designVariant, "premium"),
        jewelleryTemplate: asRecord(rawHomepage.jewelleryTemplate),
        basicHero: asRecord(rawHomepage.basicHero),
        heroSlides: Array.isArray(rawHomepage.heroSlides) ? rawHomepage.heroSlides : [],
        editorialBanner: asRecord(rawHomepage.editorialBanner),
        instagramPosts: Array.isArray(rawHomepage.instagramPosts) ? rawHomepage.instagramPosts : [],
      },
      seo: {
        title: asString(rawSeo.title, tenant.businessName),
        description: asString(rawSeo.description),
        ogImageUrl: asString(rawSeo.ogImageUrl),
      },
      policies: rawPolicies,
      enabledFeatures: tenant.enabledFeatures,
      extensions: await (async () => {
        const exts = await resolveAllExtensionsForTenant(deps.db, {
          tenantId: tenant.id,
          tenantStatus: "active",
          packageId: tenant.packageId,
          enabledFeatures: new Set(tenant.enabledFeatures),
        });
        const enabled = exts.filter((e) => e.effectiveEnabled);
        const cfExt = enabled.find((e) => e.key === CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY);
        const cfInfo = cfExt
          ? await getPublicProductCustomFieldsMap(deps.db, tenant.id, [])
          : { filterableFields: [] };
        return {
          enabledExtensions: enabled.map((e) => e.key),
          capabilities: Array.from(
            new Set(enabled.flatMap((e) => [...e.manifest.publicCapabilities]))
          ),
          customProductFields: {
            enabled: Boolean(cfExt),
            filterableFields: cfInfo.filterableFields,
          },
        };
      })(),
    },
  };
}

export async function listPublicStorefrontCategories(
  deps: PublicStorefrontDeps,
  rawTenantSlug: string
): Promise<PublicServiceResult> {
  const resolved = await resolvePublicStorefrontTenant(deps, rawTenantSlug);
  if (!resolved.ok) return resolved.res;
  const { tenant } = resolved;

  const [catRows, activeProductRows] = await Promise.all([
    deps.db
      .select({
        id: categories.id,
        slug: categories.slug,
        title: categories.title,
        subtitle: categories.subtitle,
        imageUrl: categories.imageUrl,
        gridSpan: categories.gridSpan,
        sortOrder: categories.sortOrder,
      })
      .from(categories)
      .where(and(eq(categories.tenantId, tenant.id), eq(categories.isActive, true)))
      .orderBy(asc(categories.sortOrder), asc(categories.createdAt)),
    deps.db
      .select({ categoryId: products.categoryId })
      .from(products)
      .where(and(eq(products.tenantId, tenant.id), eq(products.isActive, true))),
  ]);

  const countByCategory = new Map<string, number>();
  for (const row of activeProductRows) {
    countByCategory.set(row.categoryId, (countByCategory.get(row.categoryId) ?? 0) + 1);
  }

  return {
    status: 200,
    body: {
      ok: true,
      tenantSlug: tenant.slug,
      items: catRows.map((c) => ({
        id: c.id,
        slug: c.slug,
        title: c.title,
        subtitle: c.subtitle,
        imageUrl: c.imageUrl,
        gridSpan: c.gridSpan,
        sortOrder: c.sortOrder,
        activeProductCount: countByCategory.get(c.id) ?? 0,
      })),
    },
  };
}

export interface PublicProductListQuery {
  page?: number;
  pageSize?: number;
  category?: string | null;
  q?: string | null;
  fabric?: string | null;
  size?: string | null;
  color?: string | null;
  newArrival?: boolean;
  bestSeller?: boolean;
  trending?: boolean;
  sort?: "newest" | "price_asc" | "price_desc";
  customFilters?: Record<string, string>;
}

export async function listPublicStorefrontProducts(
  deps: PublicStorefrontDeps,
  rawTenantSlug: string,
  query: PublicProductListQuery = {}
): Promise<PublicServiceResult> {
  const resolved = await resolvePublicStorefrontTenant(deps, rawTenantSlug);
  if (!resolved.ok) return resolved.res;
  const { tenant } = resolved;

  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 24)));
  const search = query.q?.trim().toLowerCase() ?? "";
  const categorySlug = query.category?.trim().toLowerCase() ?? "";
  const fabricFilter = query.fabric?.trim().toLowerCase() ?? "";
  const sizeFilter = query.size?.trim().toLowerCase() ?? "";
  const colorFilter = query.color?.trim().toLowerCase() ?? "";
  const priceVisible = tenant.businessMode !== "catalogue_only";

  const orderClause =
    query.sort === "price_asc"
      ? [asc(products.priceInr), desc(products.createdAt)]
      : query.sort === "price_desc"
        ? [desc(products.priceInr), desc(products.createdAt)]
        : [desc(products.createdAt), asc(products.id)];

  const rows = await deps.db
    .select({
      id: products.id,
      slug: products.slug,
      code: products.code,
      name: products.name,
      priceInr: products.priceInr,
      originalPriceInr: products.originalPriceInr,
      shortDescription: products.shortDescription,
      craftDetailsJson: products.craftDetailsJson,
      fabric: products.fabric,
      colorsJson: products.colorsJson,
      sizesJson: products.sizesJson,
      isNewArrival: products.isNewArrival,
      isBestSeller: products.isBestSeller,
      isTrending: products.isTrending,
      categoryId: categories.id,
      categorySlug: categories.slug,
      categoryTitle: categories.title,
    })
    .from(products)
    .innerJoin(
      categories,
      and(
        eq(products.categoryId, categories.id),
        eq(categories.tenantId, tenant.id),
        eq(categories.isActive, true)
      )
    )
    .where(and(eq(products.tenantId, tenant.id), eq(products.isActive, true)))
    .orderBy(...orderClause);

  const baseFiltered = rows.filter((p) => {
    if (categorySlug && categorySlug !== "all" && p.categorySlug.toLowerCase() !== categorySlug) {
      return false;
    }
    if (query.newArrival && !p.isNewArrival) return false;
    if (query.bestSeller && !p.isBestSeller) return false;
    if (query.trending && !p.isTrending) return false;
    if (search) {
      const hay = `${p.name} ${p.code} ${p.shortDescription} ${p.fabric} ${p.categoryTitle}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const facetFabrics = new Set<string>();
  const facetSizes = new Set<string>();
  const facetColors = new Set<string>();
  for (const p of baseFiltered) {
    const cleanFabric = p.fabric?.trim();
    if (cleanFabric) facetFabrics.add(cleanFabric);
    for (const s of safeJsonParse<string[]>(p.sizesJson, [])) {
      const cleanSize = typeof s === "string" ? s.trim() : "";
      if (cleanSize) facetSizes.add(cleanSize);
    }
    for (const c of safeJsonParse<Array<{ name?: unknown }>>(p.colorsJson, [])) {
      const cleanColor = typeof c?.name === "string" ? c.name.trim() : "";
      if (cleanColor) facetColors.add(cleanColor);
    }
  }

  // Fetch active inventory rows up front when filtering by size + color so combined filters require one matching active variant
  const needsVariantFilter = Boolean(sizeFilter || colorFilter);
  const preloadedInvByProduct = new Map<string, RawInventoryRow[]>();
  if (needsVariantFilter && baseFiltered.length > 0) {
    const invRowsAll = await deps.db
      .select({
        id: inventory.id,
        productId: inventory.productId,
        sku: inventory.sku,
        size: inventory.size,
        colorName: inventory.colorName,
        colorId: inventory.colorId,
        colorHex: inventory.colorHex,
        priceOverrideInr: inventory.priceOverrideInr,
        originalPriceOverrideInr: inventory.originalPriceOverrideInr,
        isActive: inventory.isActive,
        quantity: inventory.quantity,
        reservedQuantity: inventory.reservedQuantity,
      })
      .from(inventory)
      .where(
        and(
          eq(inventory.tenantId, tenant.id),
          inArray(
            inventory.productId,
            baseFiltered.map((p) => p.id)
          )
        )
      );
    for (const inv of invRowsAll) {
      const list = preloadedInvByProduct.get(inv.productId) ?? [];
      list.push(inv);
      preloadedInvByProduct.set(inv.productId, list);
    }
  }

  const customFieldsExt = await resolveExtensionAvailability(
    deps.db,
    {
      tenantId: tenant.id,
      tenantStatus: "active",
      packageId: tenant.packageId,
      enabledFeatures: new Set(tenant.enabledFeatures),
    },
    CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY
  );
  const customFieldsEnabled = Boolean(customFieldsExt?.effectiveEnabled);

  let customMatchedIds: Set<string> | null = null;
  const customFilterEntries = Object.entries(query.customFilters ?? {}).filter(
    ([, v]) => v.trim() !== ""
  );
  if (customFilterEntries.length > 0) {
    if (!customFieldsEnabled) {
      return {
        status: 400,
        body: {
          error: "Custom field filtering is not enabled for this store.",
          code: "UNSUPPORTED_CUSTOM_FILTER",
        },
      };
    }
    const matchRes = await findProductIdsMatchingCustomFilters({
      db: deps.db,
      tenantId: tenant.id,
      filters: query.customFilters!,
    });
    if (!matchRes.ok) {
      return {
        status: matchRes.status,
        body: { error: matchRes.error, code: matchRes.code },
      };
    }
    customMatchedIds = matchRes.matchedProductIds;
  }

  const filtered = baseFiltered.filter((p) => {
    if (customMatchedIds !== null && !customMatchedIds.has(p.id)) {
      return false;
    }
    if (fabricFilter && !p.fabric.trim().toLowerCase().includes(fabricFilter)) {
      return false;
    }
    if (sizeFilter || colorFilter) {
      const prodVariants = (preloadedInvByProduct.get(p.id) ?? []).filter(
        (v) => v.isActive !== false
      );
      if (prodVariants.length > 0 && sizeFilter && colorFilter) {
        return prodVariants.some(
          (v) =>
            v.size.trim().toLowerCase() === sizeFilter &&
            (v.colorName.trim().toLowerCase() === colorFilter ||
              (v.colorId ?? "").trim().toLowerCase() === colorFilter)
        );
      }
      if (sizeFilter) {
        const variantHit = prodVariants.some(
          (v) => v.size.trim().toLowerCase() === sizeFilter
        );
        const sizesList = safeJsonParse<string[]>(p.sizesJson, []);
        const productHit = sizesList.some(
          (s) => typeof s === "string" && s.trim().toLowerCase() === sizeFilter
        );
        if (!variantHit && !productHit) return false;
      }
      if (colorFilter) {
        const variantHit = prodVariants.some(
          (v) =>
            v.colorName.trim().toLowerCase() === colorFilter ||
            (v.colorId ?? "").trim().toLowerCase() === colorFilter
        );
        const colorsList = safeJsonParse<Array<{ name?: unknown; id?: unknown }>>(p.colorsJson, []);
        const productHit = colorsList.some(
          (c) =>
            (typeof c?.name === "string" && c.name.trim().toLowerCase() === colorFilter) ||
            (typeof c?.id === "string" && c.id.trim().toLowerCase() === colorFilter)
        );
        if (!variantHit && !productHit) return false;
      }
    }
    return true;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);
  const pageIds = pageRows.map((p) => p.id);

  const imagesByProduct = new Map<string, RawImageRow[]>();
  const invByProduct = new Map<string, RawInventoryRow[]>();

  if (pageIds.length > 0) {
    const [imgRows, invRows] = await Promise.all([
      deps.db
        .select({
          productId: productImages.productId,
          r2Key: productImages.r2Key,
          url: productImages.url,
          altText: productImages.altText,
          sortOrder: productImages.sortOrder,
          colorId: productImages.colorId,
          colorName: productImages.colorName,
          variantSku: productImages.variantSku,
          isPrimary: productImages.isPrimary,
        })
        .from(productImages)
        .where(
          and(
            eq(productImages.tenantId, tenant.id),
            inArray(productImages.productId, pageIds)
          )
        )
        .orderBy(asc(productImages.sortOrder)),
      needsVariantFilter
        ? Promise.resolve(pageIds.flatMap((pid) => preloadedInvByProduct.get(pid) ?? []))
        : deps.db
            .select({
              id: inventory.id,
              productId: inventory.productId,
              sku: inventory.sku,
              size: inventory.size,
              colorName: inventory.colorName,
              colorId: inventory.colorId,
              colorHex: inventory.colorHex,
              priceOverrideInr: inventory.priceOverrideInr,
              originalPriceOverrideInr: inventory.originalPriceOverrideInr,
              isActive: inventory.isActive,
              quantity: inventory.quantity,
              reservedQuantity: inventory.reservedQuantity,
            })
            .from(inventory)
            .where(
              and(
                eq(inventory.tenantId, tenant.id),
                inArray(inventory.productId, pageIds)
              )
            ),
    ]);

    for (const img of imgRows) {
      const list = imagesByProduct.get(img.productId) ?? [];
      list.push(img);
      imagesByProduct.set(img.productId, list);
    }

    for (const inv of invRows) {
      const pid = inv.productId!;
      const list = invByProduct.get(pid) ?? [];
      list.push(inv);
      invByProduct.set(pid, list);
    }
  }

  const publicCustomFieldsMap =
    customFieldsEnabled && pageIds.length > 0
      ? (await getPublicProductCustomFieldsMap(deps.db, tenant.id, pageIds)).valuesByProduct
      : new Map();

  return {
    status: 200,
    body: {
      ok: true,
      tenantSlug: tenant.slug,
      businessMode: tenant.businessMode,
      priceVisible,
      items: pageRows.map((p) => {
        const mv = buildPublicProductMediaAndVariants({
          basePriceInr: p.priceInr,
          baseOriginalPriceInr: p.originalPriceInr,
          priceVisible,
          rawColors: safeJsonParse<unknown>(p.colorsJson, []),
          rawImages: imagesByProduct.get(p.id) ?? [],
          rawInventory: invByProduct.get(p.id) ?? [],
        });
        return {
          id: p.id,
          slug: p.slug,
          code: p.code,
          name: p.name,
          category: {
            id: p.categoryId,
            slug: p.categorySlug,
            title: p.categoryTitle,
          },
          priceInr: priceVisible ? p.priceInr : null,
          originalPriceInr: priceVisible ? p.originalPriceInr : null,
          priceVisible,
          shortDescription: p.shortDescription,
          craftDetails: safeJsonParse<string[]>(p.craftDetailsJson, []),
          fabric: p.fabric,
          colors: mv.colors,
          sizes: safeJsonParse<string[]>(p.sizesJson, []),
          isNewArrival: p.isNewArrival,
          isBestSeller: p.isBestSeller,
          isTrending: p.isTrending,
          images: mv.images,
          defaultImages: mv.defaultImages,
          inStock: mv.inStock,
          availableQuantity: mv.availableQuantity,
          variants: mv.variants,
          publicCustomFields: publicCustomFieldsMap.get(p.id) ?? [],
        };
      }),
      facets: {
        fabrics: Array.from(facetFabrics).sort((a, b) => a.localeCompare(b)),
        sizes: Array.from(facetSizes),
        colors: Array.from(facetColors).sort((a, b) => a.localeCompare(b)),
      },
      pagination: {
        page: safePage,
        pageSize,
        total,
        totalPages,
      },
    },
  };
}

export async function listPublicStorefrontProductsByIds(
  deps: PublicStorefrontDeps,
  rawTenantSlug: string,
  requestedIds: readonly string[]
): Promise<PublicServiceResult> {
  const resolved = await resolvePublicStorefrontTenant(deps, rawTenantSlug);
  if (!resolved.ok) return resolved.res;
  const { tenant } = resolved;

  const priceVisible = tenant.businessMode !== "catalogue_only";
  if (requestedIds.length === 0) {
    return {
      status: 200,
      body: {
        ok: true,
        tenantSlug: tenant.slug,
        businessMode: tenant.businessMode,
        priceVisible,
        items: [],
        pagination: {
          page: 1,
          pageSize: 0,
          total: 0,
          totalPages: 1,
        },
      },
    };
  }

  const rows = await deps.db
    .select({
      id: products.id,
      slug: products.slug,
      code: products.code,
      name: products.name,
      priceInr: products.priceInr,
      originalPriceInr: products.originalPriceInr,
      shortDescription: products.shortDescription,
      fabric: products.fabric,
      colorsJson: products.colorsJson,
      sizesJson: products.sizesJson,
      isNewArrival: products.isNewArrival,
      isBestSeller: products.isBestSeller,
      isTrending: products.isTrending,
      categoryId: categories.id,
      categorySlug: categories.slug,
      categoryTitle: categories.title,
    })
    .from(products)
    .innerJoin(
      categories,
      and(
        eq(products.categoryId, categories.id),
        eq(categories.tenantId, tenant.id),
        eq(categories.isActive, true)
      )
    )
    .where(
      and(
        eq(products.tenantId, tenant.id),
        eq(products.isActive, true),
        inArray(products.id, [...requestedIds])
      )
    );

  const rowById = new Map(rows.map((r) => [r.id, r]));
  const orderedRows = requestedIds
    .map((id) => rowById.get(id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r));

  const matchedIds = orderedRows.map((p) => p.id);
  const imagesByProduct = new Map<string, RawImageRow[]>();
  const invByProduct = new Map<string, RawInventoryRow[]>();

  if (matchedIds.length > 0) {
    const [imgRows, invRows] = await Promise.all([
      deps.db
        .select({
          productId: productImages.productId,
          r2Key: productImages.r2Key,
          url: productImages.url,
          altText: productImages.altText,
          sortOrder: productImages.sortOrder,
          colorId: productImages.colorId,
          colorName: productImages.colorName,
          variantSku: productImages.variantSku,
          isPrimary: productImages.isPrimary,
        })
        .from(productImages)
        .where(
          and(
            eq(productImages.tenantId, tenant.id),
            inArray(productImages.productId, matchedIds)
          )
        )
        .orderBy(asc(productImages.sortOrder)),
      deps.db
        .select({
          id: inventory.id,
          productId: inventory.productId,
          sku: inventory.sku,
          size: inventory.size,
          colorName: inventory.colorName,
          colorId: inventory.colorId,
          colorHex: inventory.colorHex,
          priceOverrideInr: inventory.priceOverrideInr,
          originalPriceOverrideInr: inventory.originalPriceOverrideInr,
          isActive: inventory.isActive,
          quantity: inventory.quantity,
          reservedQuantity: inventory.reservedQuantity,
        })
        .from(inventory)
        .where(
          and(
            eq(inventory.tenantId, tenant.id),
            inArray(inventory.productId, matchedIds)
          )
        ),
    ]);

    for (const img of imgRows) {
      const list = imagesByProduct.get(img.productId) ?? [];
      list.push(img);
      imagesByProduct.set(img.productId, list);
    }

    for (const inv of invRows) {
      const list = invByProduct.get(inv.productId) ?? [];
      list.push(inv);
      invByProduct.set(inv.productId, list);
    }
  }

  return {
    status: 200,
    body: {
      ok: true,
      tenantSlug: tenant.slug,
      businessMode: tenant.businessMode,
      priceVisible,
      items: orderedRows.map((p) => {
        const mv = buildPublicProductMediaAndVariants({
          basePriceInr: p.priceInr,
          baseOriginalPriceInr: p.originalPriceInr,
          priceVisible,
          rawColors: safeJsonParse<unknown>(p.colorsJson, []),
          rawImages: imagesByProduct.get(p.id) ?? [],
          rawInventory: invByProduct.get(p.id) ?? [],
        });
        return {
          id: p.id,
          slug: p.slug,
          code: p.code,
          name: p.name,
          category: {
            id: p.categoryId,
            slug: p.categorySlug,
            title: p.categoryTitle,
          },
          priceInr: priceVisible ? p.priceInr : null,
          originalPriceInr: priceVisible ? p.originalPriceInr : null,
          priceVisible,
          shortDescription: p.shortDescription,
          fabric: p.fabric,
          colors: mv.colors,
          sizes: safeJsonParse<string[]>(p.sizesJson, []),
          isNewArrival: p.isNewArrival,
          isBestSeller: p.isBestSeller,
          isTrending: p.isTrending,
          images: mv.images,
          defaultImages: mv.defaultImages,
          inStock: mv.inStock,
          availableQuantity: mv.availableQuantity,
          variants: mv.variants,
        };
      }),
      pagination: {
        page: 1,
        pageSize: requestedIds.length,
        total: orderedRows.length,
        totalPages: 1,
      },
    },
  };
}

export async function getPublicStorefrontProductBySlug(
  deps: PublicStorefrontDeps,
  rawTenantSlug: string,
  rawProductSlug: string
): Promise<PublicServiceResult> {
  const resolved = await resolvePublicStorefrontTenant(deps, rawTenantSlug);
  if (!resolved.ok) return resolved.res;
  const { tenant } = resolved;

  const productSlug = rawProductSlug.trim().toLowerCase();
  if (!productSlug || !SLUG_REGEX.test(productSlug)) {
    return {
      status: 400,
      body: { error: "Invalid product slug.", code: "INVALID_PRODUCT_SLUG" },
    };
  }

  const rows = await deps.db
    .select({
      id: products.id,
      slug: products.slug,
      code: products.code,
      name: products.name,
      priceInr: products.priceInr,
      originalPriceInr: products.originalPriceInr,
      shortDescription: products.shortDescription,
      craftDetailsJson: products.craftDetailsJson,
      fabric: products.fabric,
      colorsJson: products.colorsJson,
      sizesJson: products.sizesJson,
      isNewArrival: products.isNewArrival,
      isBestSeller: products.isBestSeller,
      isTrending: products.isTrending,
      categoryId: categories.id,
      categorySlug: categories.slug,
      categoryTitle: categories.title,
    })
    .from(products)
    .innerJoin(
      categories,
      and(
        eq(products.categoryId, categories.id),
        eq(categories.tenantId, tenant.id),
        eq(categories.isActive, true)
      )
    )
    .where(
      and(
        eq(products.tenantId, tenant.id),
        eq(products.slug, productSlug),
        eq(products.isActive, true)
      )
    )
    .limit(1);

  const product = rows[0];
  if (!product) {
    return {
      status: 404,
      body: { error: "Product not found.", code: "PRODUCT_NOT_FOUND" },
    };
  }

  const [imgRows, invRows] = await Promise.all([
    deps.db
      .select({
        r2Key: productImages.r2Key,
        url: productImages.url,
        altText: productImages.altText,
        sortOrder: productImages.sortOrder,
        colorId: productImages.colorId,
        colorName: productImages.colorName,
        variantSku: productImages.variantSku,
        isPrimary: productImages.isPrimary,
      })
      .from(productImages)
      .where(and(eq(productImages.tenantId, tenant.id), eq(productImages.productId, product.id)))
      .orderBy(asc(productImages.sortOrder)),
    deps.db
      .select({
        id: inventory.id,
        sku: inventory.sku,
        size: inventory.size,
        colorName: inventory.colorName,
        colorId: inventory.colorId,
        colorHex: inventory.colorHex,
        priceOverrideInr: inventory.priceOverrideInr,
        originalPriceOverrideInr: inventory.originalPriceOverrideInr,
        isActive: inventory.isActive,
        quantity: inventory.quantity,
        reservedQuantity: inventory.reservedQuantity,
      })
      .from(inventory)
      .where(and(eq(inventory.tenantId, tenant.id), eq(inventory.productId, product.id))),
  ]);

  const priceVisible = tenant.businessMode !== "catalogue_only";
  const mv = buildPublicProductMediaAndVariants({
    basePriceInr: product.priceInr,
    baseOriginalPriceInr: product.originalPriceInr,
    priceVisible,
    rawColors: safeJsonParse<unknown>(product.colorsJson, []),
    rawImages: imgRows,
    rawInventory: invRows,
  });

  const customFieldsExt = await resolveExtensionAvailability(
    deps.db,
    {
      tenantId: tenant.id,
      tenantStatus: "active",
      packageId: tenant.packageId,
      enabledFeatures: new Set(tenant.enabledFeatures),
    },
    CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY
  );
  const publicCustomFields = customFieldsExt?.effectiveEnabled
    ? (await getPublicProductCustomFieldsMap(deps.db, tenant.id, [product.id])).valuesByProduct.get(
        product.id
      ) ?? []
    : [];

  return {
    status: 200,
    body: {
      ok: true,
      tenantSlug: tenant.slug,
      businessMode: tenant.businessMode,
      priceVisible,
      product: {
        id: product.id,
        slug: product.slug,
        code: product.code,
        name: product.name,
        category: {
          id: product.categoryId,
          slug: product.categorySlug,
          title: product.categoryTitle,
        },
        priceInr: priceVisible ? product.priceInr : null,
        originalPriceInr: priceVisible ? product.originalPriceInr : null,
        priceVisible,
        shortDescription: product.shortDescription,
        craftDetails: safeJsonParse<string[]>(product.craftDetailsJson, []),
        fabric: product.fabric,
        colors: mv.colors,
        sizes: safeJsonParse<string[]>(product.sizesJson, []),
        isNewArrival: product.isNewArrival,
        isBestSeller: product.isBestSeller,
        isTrending: product.isTrending,
        images: mv.images,
        defaultImages: mv.defaultImages,
        inStock: mv.inStock,
        availableQuantity: mv.availableQuantity,
        variants: mv.variants,
        publicCustomFields,
      },
    },
  };
}
