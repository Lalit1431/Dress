import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  customers,
  customerSessions,
  domains,
  inventory,
  memberships,
  packages,
  permissions,
  productImages,
  products,
  roles,
  sessions,
  tenants,
  users,
} from "@/db/schema";
import {
  resolveTenantWebsiteConfiguration,
  stripInternalWebsiteConfigFromHomepage,
} from "@/lib/super-admin/website-config";
import {
  getPackageEntitlements,
  resolveUserMemberships,
  validateHostScopedSession,
} from "@/db/tenant";
import { extractSessionTokenFromHeaders } from "@/lib/auth/cookies";
import { generateSecureToken, hashPassword, sha256Base64Url } from "@/lib/auth/crypto";
import {
  requireStoreMember,
  requireTenantMembership,
  type AuthGuardInput,
} from "@/lib/auth/guards";
import { recordAuditLog } from "@/lib/auth/session";
import {
  assertTenantOwnedR2Key,
  isPrivateAgencyDocumentKey,
} from "@/lib/media/r2";
import {
  cleanupUnreferencedTenantMediaKeys,
  executeAtomicD1Run,
  getTenantResourceUsage,
} from "@/services/quotas/usage";
import { classifyHostAndRoute } from "@/lib/routing/host-classifier";
import { getPackageFeatures } from "@/config/features.config";
import type { BusinessMode, FeatureKey, PackageType } from "@/types/platform";
import { resolveAllExtensionsForTenant, resolveExtensionAvailability } from "@/extensions/resolver";
import {
  getProductCustomFieldsMap,
  listTenantCustomFieldDefinitions,
  validateAndSaveProductCustomFields,
} from "@/extensions/custom-fields/service";
import { CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY } from "@shared/extensions/types";
import {
  normalizeColorEntries,
  resolveColorHexByName,
  slugifyColorId,
} from "@shared/contracts/variants";

async function insertProductWithinQuota(
  db: AuthGuardInput["db"],
  input: {
    id: string;
    tenantId: string;
    categoryId: string;
    slug: string;
    code: string;
    name: string;
    priceInr: number;
    originalPriceInr: number | null;
    shortDescription: string;
    craftDetailsJson: string;
    fabric: string;
    colorsJson: string;
    sizesJson: string;
    isNewArrival: boolean;
    isBestSeller: boolean;
    isTrending: boolean;
    isActive: boolean;
  }
): Promise<boolean> {
  const changes = await executeAtomicD1Run(
    db,
    `INSERT INTO products (
      id, tenant_id, category_id, slug, code, name, price_inr, original_price_inr,
      short_description, craft_details_json, fabric, colors_json, sizes_json,
      is_new_arrival, is_best_seller, is_trending, is_active
    )
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE (
      SELECT COUNT(*) FROM products WHERE tenant_id = ?
    ) < COALESCE(
      (SELECT p.max_products FROM tenants t INNER JOIN packages p ON t.package_id = p.id WHERE t.id = ?),
      9223372036854775807
    )`,
    [
      input.id,
      input.tenantId,
      input.categoryId,
      input.slug,
      input.code,
      input.name,
      input.priceInr,
      input.originalPriceInr,
      input.shortDescription,
      input.craftDetailsJson,
      input.fabric,
      input.colorsJson,
      input.sizesJson,
      input.isNewArrival ? 1 : 0,
      input.isBestSeller ? 1 : 0,
      input.isTrending ? 1 : 0,
      input.isActive ? 1 : 0,
      input.tenantId,
      input.tenantId,
    ]
  );
  return changes > 0;
}

async function countStoreOwners(
  db: AuthGuardInput["db"],
  tenantId: string,
  onlyActive = false
): Promise<number> {
  const rows = await db
    .select({ total: sql<number>`count(*)` })
    .from(memberships)
    .where(
      onlyActive
        ? and(
            eq(memberships.tenantId, tenantId),
            eq(memberships.roleId, "store_owner"),
            eq(memberships.status, "active")
          )
        : and(eq(memberships.tenantId, tenantId), eq(memberships.roleId, "store_owner"))
    );
  return Number(rows[0]?.total ?? 0);
}

async function revokeTenantUserSessions(
  db: AuthGuardInput["db"],
  userId: string,
  tenantId: string
): Promise<void> {
  await db
    .update(sessions)
    .set({
      revokedAt: new Date().toISOString(),
      activeTenantId: null,
    })
    .where(
      and(
        eq(sessions.userId, userId),
        eq(sessions.activeTenantId, tenantId),
        isNull(sessions.revokedAt)
      )
    );
}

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

function deriveBusinessModeFromEntitlements(features: readonly FeatureKey[]): BusinessMode {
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

function applyBusinessModeToEntitlements(
  features: readonly FeatureKey[],
  mode: BusinessMode
): FeatureKey[] {
  if (mode === "ecommerce") {
    return [...features];
  }
  if (mode === "catalogue_whatsapp") {
    return features.filter((f) => !ECOMMERCE_ONLY_FEATURES.has(f));
  }
  return features.filter((f) => !ECOMMERCE_ONLY_FEATURES.has(f) && !WHATSAPP_FEATURES.has(f));
}

const TENANT_ASSIGNABLE_ROLES = new Set([
  "store_owner",
  "store_manager",
  "product_manager",
  "order_manager",
] as const);

type TenantAssignableRole =
  | "store_owner"
  | "store_manager"
  | "product_manager"
  | "order_manager";

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export interface StoreAdminResult {
  status: number;
  body: Record<string, unknown>;
}

async function getEffectiveTenantEntitlements(
  db: AuthGuardInput["db"],
  tenant: { id: string; packageId: string; businessMode?: string | null },
  tenantDb?: ReturnType<typeof import("@/db/tenant").createTenantDb>
): Promise<{ entitlements: ReadonlySet<FeatureKey>; businessMode: BusinessMode }> {
  const pkg = tenant.packageId as PackageType;
  const rawSet = await getPackageEntitlements(db, pkg);
  const rawList = Array.from(rawSet);

  let configuredMode: BusinessMode | null = null;
  if (tenant.businessMode && VALID_BUSINESS_MODES.has(tenant.businessMode as BusinessMode)) {
    configuredMode = tenant.businessMode as BusinessMode;
  } else if (tenantDb) {
    const settingsRow = await tenantDb.getSettings();
    const hp = parseJsonSafe<Record<string, unknown>>(settingsRow?.homepageJson, {});
    if (
      typeof hp.businessMode === "string" &&
      VALID_BUSINESS_MODES.has(hp.businessMode as BusinessMode)
    ) {
      configuredMode = hp.businessMode as BusinessMode;
    }
  }

  const businessMode = configuredMode ?? deriveBusinessModeFromEntitlements(rawList);
  const narrowed = applyBusinessModeToEntitlements(rawList, businessMode);
  return { entitlements: new Set(narrowed), businessMode };
}

export async function assertPackageFeature(
  guardInput: AuthGuardInput,
  packageId: PackageType,
  requiredFeature: FeatureKey,
  tenantContext?: { id: string; businessMode?: string | null }
): Promise<{ ok: true; entitlements: ReadonlySet<FeatureKey> } | { ok: false; res: StoreAdminResult }> {
  const rawEntitlements = await getPackageEntitlements(guardInput.db, packageId);
  const rawList = Array.from(rawEntitlements);
  const businessMode =
    tenantContext?.businessMode && VALID_BUSINESS_MODES.has(tenantContext.businessMode as BusinessMode)
      ? (tenantContext.businessMode as BusinessMode)
      : deriveBusinessModeFromEntitlements(rawList);
  const entitlements = new Set(applyBusinessModeToEntitlements(rawList, businessMode));

  if (!entitlements.has(requiredFeature)) {
    return {
      ok: false,
      res: {
        status: 403,
        body: {
          error: `Feature '${requiredFeature}' is restricted under your package (${packageId}) or businessMode (${businessMode}).`,
          code: "PACKAGE_FEATURE_RESTRICTED",
          requiredFeature,
          businessMode,
        },
      },
    };
  }
  return { ok: true, entitlements };
}

function slugify(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Resolves full Store Admin context for either `/store-admin` (Platform URL) or `/admin` (Custom Domain).
 */
export async function getStoreAdminContext(
  guardInput: AuthGuardInput,
  options?: { bucket?: R2Bucket }
): Promise<StoreAdminResult> {
  const decision = await classifyHostAndRoute({
    requestUrl: guardInput.requestUrl,
    hostHeader: guardInput.hostHeader,
    pathname: "/",
    hostConfig: guardInput.hostConfig,
    resolveTenantByHost: guardInput.resolveTenantByHost,
  });

  if (!decision.trustedHostname) {
    return { status: 400, body: { error: "Invalid host.", code: "INVALID_HOST" } };
  }

  // Handle /store-admin authenticated session that still needs store selection cleanly
  const memberCheck = await requireTenantMembership(guardInput);
  if (!memberCheck.ok) {
    if (memberCheck.code === "STORE_SELECTION_REQUIRED" && decision.hostKind === "platform_primary") {
      const sessionToken = extractSessionTokenFromHeaders(guardInput.headers);
      if (sessionToken) {
        const tokenHash = await sha256Base64Url(sessionToken);
        const sessionValid = await validateHostScopedSession(guardInput.db, {
          tokenHash,
          requestHost: decision.trustedHostname,
          expectedHostKind: "platform_store_admin",
          nowIso: guardInput.nowIso,
        });
        if (sessionValid) {
          const stores = await resolveUserMemberships(guardInput.db, sessionValid.user.id);
          return {
            status: 200,
            body: {
              ok: true,
              authenticated: true,
              needsStoreSelection: true,
              accessMode: "platform_store_admin",
              user: {
                id: sessionValid.user.id,
                email: sessionValid.user.email,
                fullName: sessionValid.user.fullName,
              },
              stores: stores.map((s) => ({
                tenantId: s.tenant.id,
                slug: s.tenant.slug,
                businessName: s.tenant.businessName,
                packageId: s.tenant.packageId,
                roleId: s.role.id,
              })),
            },
          };
        }
      }
    }

    return {
      status: memberCheck.status,
      body: { error: memberCheck.message, code: memberCheck.code },
    };
  }

  const packageType = memberCheck.tenant.packageId as PackageType;
  const [
    { entitlements, businessMode },
    stores,
    tenantDomains,
    settingsRow,
    products,
    categories,
    inventoryItems,
    orders,
    usage,
  ] = await Promise.all([
    getEffectiveTenantEntitlements(guardInput.db, memberCheck.tenant, memberCheck.tenantDb),
    memberCheck.accessMode === "platform_store_admin"
      ? resolveUserMemberships(guardInput.db, memberCheck.user.id)
      : Promise.resolve([]),
    guardInput.db
      .select()
      .from(domains)
      .where(eq(domains.tenantId, memberCheck.tenant.id)),
    memberCheck.tenantDb.getSettings(),
    memberCheck.tenantDb.listProducts(false),
    memberCheck.tenantDb.listCategories(false),
    memberCheck.tenantDb.listInventory(),
    memberCheck.tenantDb.listOrders(),
    getTenantResourceUsage({
      db: guardInput.db,
      tenantId: memberCheck.tenant.id,
      bucket: options?.bucket,
    }),
  ]);

  const websiteConfig = resolveTenantWebsiteConfiguration({
    homepageJson: settingsRow?.homepageJson,
    tenantDomains,
  });

  const resolvedExtensions = await resolveAllExtensionsForTenant(guardInput.db, {
    tenantId: memberCheck.tenant.id,
    tenantStatus: memberCheck.tenant.status,
    packageId: packageType,
    enabledFeatures: entitlements,
    userPermissions: memberCheck.permissions,
  });
  const assignedExtensions = resolvedExtensions.filter((ext) => ext.assigned);
  const customFieldsExt = resolvedExtensions.find(
    (ext) => ext.key === CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY
  );
  const activeCustomFieldDefs = customFieldsExt?.effectiveEnabled
    ? await listTenantCustomFieldDefinitions(guardInput.db, memberCheck.tenant.id, {
        activeOnly: true,
      })
    : [];

  return {
    status: 200,
    body: {
      ok: true,
      authenticated: true,
      needsStoreSelection: false,
      accessMode: memberCheck.accessMode,
      trustedHostname: memberCheck.trustedHostname,
      websiteUrl: websiteConfig.resolvedWebsiteUrl,
      websiteConfigStatus: websiteConfig.status,
      websiteStatusMessage: websiteConfig.statusMessage,
      websiteDomainLabel: websiteConfig.domainLabel,
      user: {
        id: memberCheck.user.id,
        email: memberCheck.user.email,
        fullName: memberCheck.user.fullName,
      },
      tenant: {
        id: memberCheck.tenant.id,
        slug: memberCheck.tenant.slug,
        businessName: memberCheck.tenant.businessName,
        industryType: memberCheck.tenant.industryType,
        packageId: packageType,
        businessMode,
        status: memberCheck.tenant.status,
        primaryDomain: websiteConfig.domainLabel,
        websiteUrl: websiteConfig.resolvedWebsiteUrl,
        websiteConfigStatus: websiteConfig.status,
      },
      role: {
        id: memberCheck.role.id,
        name: memberCheck.role.name,
        isConfigurable: memberCheck.role.isConfigurable,
      },
      permissions: Array.from(memberCheck.permissions),
      enabledFeatures: Array.from(entitlements),
      extensions: assignedExtensions,
      customFieldDefinitions: activeCustomFieldDefs,
      stores: stores.map((s) => ({
        tenantId: s.tenant.id,
        slug: s.tenant.slug,
        businessName: s.tenant.businessName,
        packageId: s.tenant.packageId,
        roleId: s.role.id,
      })),
      summary: {
        productCount: usage.products.used,
        activeProductCount: products.filter((p) => p.isActive).length,
        categoryCount: categories.length,
        staffCount: usage.staff.used,
        storageUsedBytes: usage.storage.usedBytes,
        lowStockCount: inventoryItems.filter(
          (i) => i.quantity > 0 && i.quantity <= i.lowStockThreshold
        ).length,
        outOfStockCount: inventoryItems.filter((i) => i.quantity === 0).length,
        orderCount: orders.length,
      },
      usage,
    },
  };
}

export async function listAdminProducts(
  guardInput: AuthGuardInput,
  query: {
    q?: string | null;
    categoryId?: string | null;
    status?: string | null;
    cursor?: string | null;
    page?: number;
    pageSize?: number;
  } = {}
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:products:read");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "productManagement"
  );
  if (!feature.ok) return feature.res;

  const pageSize = Math.min(50, Math.max(1, Number(query.pageSize ?? 12)));
  const search = query.q?.trim().toLowerCase() ?? "";

  let paged = [];
  let total = 0;
  let totalPages = 1;
  let page = 1;
  let nextCursor: string | null = null;
  let hasMore = false;

  // Fast SQL keyset path when not performing unstructured substring search
  if (!search && query.cursor !== undefined) {
    const activeOnly = query.status === "active" ? true : undefined;
    const result = await member.tenantDb.listProductsPage({
      activeOnly,
      categoryId: query.categoryId ?? undefined,
      limit: pageSize,
      cursor: query.cursor,
    });
    paged = query.status === "hidden" ? result.items.filter((p) => !p.isActive) : result.items;
    nextCursor = result.pageInfo.nextCursor;
    hasMore = result.pageInfo.hasMore;
    total = paged.length;
  } else {
    const allProducts = await member.tenantDb.listProducts(false);
    let filtered = allProducts;
    if (search) {
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          p.code.toLowerCase().includes(search) ||
          p.slug.toLowerCase().includes(search)
      );
    }
    if (query.categoryId?.trim()) {
      filtered = filtered.filter((p) => p.categoryId === query.categoryId!.trim());
    }
    if (query.status === "active") {
      filtered = filtered.filter((p) => p.isActive);
    } else if (query.status === "hidden") {
      filtered = filtered.filter((p) => !p.isActive);
    }

    total = filtered.length;
    totalPages = Math.max(1, Math.ceil(total / pageSize));
    page = Math.min(totalPages, Math.max(1, Number(query.page ?? 1)));
    paged = filtered.slice((page - 1) * pageSize, page * pageSize);
    hasMore = page < totalPages;
  }

  // Fetch images & inventory ONLY for the current page's product IDs (prevents N+1 & full-table hydration)
  const pagedIds = paged.map((p) => p.id);
  const [pagedImages, pagedInventory, customFieldsExt] = await Promise.all([
    member.tenantDb.listProductImagesByProductIds(pagedIds),
    member.tenantDb.listInventoryByProductIds(pagedIds),
    resolveExtensionAvailability(
      guardInput.db,
      {
        tenantId: member.tenant.id,
        tenantStatus: member.tenant.status,
        packageId: member.tenant.packageId,
        userPermissions: member.permissions,
      },
      CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY
    ),
  ]);
  const customFieldsByProd =
    customFieldsExt?.effectiveEnabled && pagedIds.length > 0
      ? await getProductCustomFieldsMap(guardInput.db, member.tenant.id, pagedIds)
      : new Map();

  const imagesByProd = new Map<string, typeof pagedImages>();
  for (const img of pagedImages) {
    const arr = imagesByProd.get(img.productId) ?? [];
    arr.push(img);
    imagesByProd.set(img.productId, arr);
  }
  const stockByProd = new Map<string, number>();
  const variantsByProd = new Map<
    string,
    Array<{
      id: string;
      sku: string;
      size: string;
      colorId: string;
      colorName: string;
      colorHex: string;
      quantity: number;
      reservedQuantity: number;
      availableQuantity: number;
      lowStockThreshold: number;
      priceOverrideInr: number | null;
      originalPriceOverrideInr: number | null;
      isActive: boolean;
    }>
  >();
  for (const inv of pagedInventory) {
    const isActive = inv.isActive !== false;
    if (isActive) {
      stockByProd.set(inv.productId, (stockByProd.get(inv.productId) ?? 0) + inv.quantity);
    }
    const list = variantsByProd.get(inv.productId) ?? [];
    list.push({
      id: inv.id,
      sku: inv.sku,
      size: inv.size,
      colorId: inv.colorId || slugifyColorId(inv.colorName),
      colorName: inv.colorName,
      colorHex: inv.colorHex || resolveColorHexByName(inv.colorName),
      quantity: inv.quantity,
      reservedQuantity: inv.reservedQuantity,
      availableQuantity: Math.max(0, inv.quantity - inv.reservedQuantity),
      lowStockThreshold: inv.lowStockThreshold,
      priceOverrideInr: inv.priceOverrideInr ?? null,
      originalPriceOverrideInr: inv.originalPriceOverrideInr ?? null,
      isActive,
    });
    variantsByProd.set(inv.productId, list);
  }

  return {
    status: 200,
    body: {
      ok: true,
      page,
      pageSize,
      total,
      totalPages,
      nextCursor,
      hasMore,
      items: paged.map((p) => ({
        ...p,
        colors: normalizeColorEntries(parseJsonSafe(p.colorsJson, [])),
        sizes: parseJsonSafe(p.sizesJson, []),
        craftDetails: parseJsonSafe(p.craftDetailsJson, []),
        images: (imagesByProd.get(p.id) ?? []).map((img) => ({
          ...img,
          colorId: img.colorId ?? null,
          colorName: img.colorName ?? null,
          variantSku: img.variantSku ?? null,
          isPrimary: Boolean(img.isPrimary),
        })),
        variants: variantsByProd.get(p.id) ?? [],
        totalStock: stockByProd.get(p.id) ?? 0,
        customFields: customFieldsByProd.get(p.id) ?? {},
      })),
    },
  };
}

function validateProductImagesForTenant(
  tenantId: string,
  fallbackAlt: string,
  rawImages: unknown
):
  | {
      ok: true;
      images: Array<{
        id: string;
        r2Key: string;
        url: string;
        sortOrder: number;
        altText: string;
        colorId: string | null;
        colorName: string | null;
        variantSku: string | null;
        isPrimary: boolean;
      }>;
    }
  | { ok: false; res: StoreAdminResult } {
  if (!Array.isArray(rawImages)) {
    return { ok: true, images: [] };
  }

  const validImages: Array<{
    id: string;
    r2Key: string;
    url: string;
    sortOrder: number;
    altText: string;
    colorId: string | null;
    colorName: string | null;
    variantSku: string | null;
    isPrimary: boolean;
  }> = [];

  for (let i = 0; i < rawImages.length; i++) {
    const item = rawImages[i] as {
      r2Key?: unknown;
      url?: unknown;
      altText?: unknown;
      colorId?: unknown;
      colorName?: unknown;
      variantSku?: unknown;
      isPrimary?: unknown;
    };
    let r2Key = typeof item?.r2Key === "string" ? item.r2Key.trim() : "";
    const url = typeof item?.url === "string" ? item.url.trim() : "";
    if (!url) continue;

    // Inspect embedded R2 keys in relative/absolute media API URLs so cross-tenant keys cannot slip through URL-only payloads
    if (!r2Key && (url.includes("/api/public/media") || url.includes("/api/media/object"))) {
      try {
        const parsed = new URL(url, "https://placeholder.local");
        const embeddedKey = parsed.searchParams.get("key")?.trim() ?? "";
        if (embeddedKey) {
          r2Key = embeddedKey;
        }
      } catch {
        // Ignore URL parse error and treat as external URL check below
      }
    }

    if (r2Key && !r2Key.startsWith("external:") && !assertTenantOwnedR2Key(tenantId, r2Key)) {
      return {
        ok: false,
        res: {
          status: 403,
          body: { error: "Cross-tenant product image key rejected." },
        },
      };
    }

    const rawColorName = typeof item.colorName === "string" ? item.colorName.trim() : "";
    const rawColorId = typeof item.colorId === "string" ? item.colorId.trim() : "";
    const rawVariantSku = typeof item.variantSku === "string" ? item.variantSku.trim().toUpperCase() : "";

    validImages.push({
      id: `pimg_${generateSecureToken(10)}`,
      r2Key: r2Key || `external:${i}`,
      url,
      sortOrder: i,
      altText: typeof item.altText === "string" ? item.altText.trim() : fallbackAlt,
      colorId: rawColorId || (rawColorName ? slugifyColorId(rawColorName) : null),
      colorName: rawColorName || null,
      variantSku: rawVariantSku || null,
      isPrimary: Boolean(item.isPrimary),
    });
  }

  return { ok: true, images: validImages };
}

interface NormalizedVariantPayload {
  id?: string;
  sku: string;
  size: string;
  colorId: string;
  colorName: string;
  colorHex: string;
  quantity: number;
  lowStockThreshold: number;
  priceOverrideInr: number | null;
  originalPriceOverrideInr: number | null;
  isActive: boolean;
}

function validateVariantPayloads(
  rawVariants: unknown,
  normalizedColors: Array<{ id: string; name: string; hex: string }>
):
  | { ok: true; variants: NormalizedVariantPayload[] }
  | { ok: false; error: string } {
  if (!Array.isArray(rawVariants)) return { ok: true, variants: [] };
  const colorById = new Map(normalizedColors.map((c) => [c.id, c]));
  const colorByName = new Map(normalizedColors.map((c) => [c.name.toLowerCase(), c]));
  const seenSkus = new Set<string>();
  const seenCombos = new Set<string>();
  const out: NormalizedVariantPayload[] = [];

  for (const raw of rawVariants) {
    if (!raw || typeof raw !== "object") continue;
    const rec = raw as Record<string, unknown>;
    const sku = typeof rec.sku === "string" ? rec.sku.trim().toUpperCase() : "";
    if (!sku) return { ok: false, error: "Every variant must have a non-empty SKU." };
    if (seenSkus.has(sku)) return { ok: false, error: `Duplicate variant SKU "${sku}".` };
    seenSkus.add(sku);

    const size = typeof rec.size === "string" && rec.size.trim() ? rec.size.trim() : "Free Size";
    const rawColorName =
      typeof rec.colorName === "string" && rec.colorName.trim() ? rec.colorName.trim() : "Default";
    const rawColorId = typeof rec.colorId === "string" ? rec.colorId.trim() : "";
    const matchedColor =
      (rawColorId ? colorById.get(rawColorId) : undefined) ??
      colorByName.get(rawColorName.toLowerCase());
    const colorId = rawColorId || matchedColor?.id || slugifyColorId(rawColorName);
    const colorName = matchedColor?.name || rawColorName;
    const rawHex = typeof rec.colorHex === "string" ? rec.colorHex.trim() : "";
    const colorHex = /^#[0-9a-fA-F]{3,8}$/.test(rawHex)
      ? rawHex.toUpperCase()
      : matchedColor?.hex || resolveColorHexByName(colorName);

    const comboKey = `${colorId.toLowerCase()}::${size.toLowerCase()}`;
    if (seenCombos.has(comboKey)) {
      return {
        ok: false,
        error: `Duplicate variant combination (${colorName} / ${size}).`,
      };
    }
    seenCombos.add(comboKey);

    const quantity = Math.round(Number(rec.quantity ?? 0));
    if (!Number.isFinite(quantity) || quantity < 0) {
      return { ok: false, error: `Variant "${sku}" stock quantity cannot be negative.` };
    }

    const lowStockThreshold = Math.max(0, Math.round(Number(rec.lowStockThreshold ?? 5) || 5));
    const priceOverrideInr =
      typeof rec.priceOverrideInr === "number" && rec.priceOverrideInr > 0
        ? Math.round(rec.priceOverrideInr)
        : null;
    const originalPriceOverrideInr =
      typeof rec.originalPriceOverrideInr === "number" && rec.originalPriceOverrideInr > 0
        ? Math.round(rec.originalPriceOverrideInr)
        : null;

    out.push({
      id: typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : undefined,
      sku,
      size,
      colorId,
      colorName,
      colorHex,
      quantity,
      lowStockThreshold,
      priceOverrideInr,
      originalPriceOverrideInr,
      isActive: rec.isActive !== false,
    });
  }

  return { ok: true, variants: out };
}

export async function createAdminProduct(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:products:write");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "productManagement"
  );
  if (!feature.ok) return feature.res;

  const name = typeof payload.name === "string" ? payload.name.trim() : "";
  const categoryId = typeof payload.categoryId === "string" ? payload.categoryId.trim() : "";
  const code = typeof payload.code === "string" ? payload.code.trim().toUpperCase() : "";
  const rawSlug = typeof payload.slug === "string" && payload.slug.trim() ? payload.slug : name;
  const slug = slugify(rawSlug);
  const priceInr = Math.round(Number(payload.priceInr));

  if (!name || !categoryId || !code || !slug || !Number.isFinite(priceInr) || priceInr <= 0) {
    return {
      status: 400,
      body: { error: "Valid name, categoryId, SKU code, slug, and positive INR price are required." },
    };
  }

  // Enforce same-tenant category ownership
  const ownedCategory = await member.tenantDb.getCategoryById(categoryId);
  if (!ownedCategory) {
    return {
      status: 400,
      body: { error: "Category does not exist for this store." },
    };
  }

  // Validate all product image keys BEFORE writing the product row
  const imageCheck = validateProductImagesForTenant(member.tenant.id, name, payload.images);
  if (!imageCheck.ok) return imageCheck.res;

  const colors = normalizeColorEntries(payload.colors);
  const sizes = Array.isArray(payload.sizes)
    ? payload.sizes.filter((s): s is string => typeof s === "string" && s.trim().length > 0).map((s) => s.trim())
    : ["Free Size"];
  const craftDetails = Array.isArray(payload.craftDetails) ? payload.craftDetails : [];

  const variantCheck = Array.isArray(payload.variants) && payload.variants.length > 0
    ? validateVariantPayloads(payload.variants, colors)
    : null;
  if (variantCheck && !variantCheck.ok) {
    return { status: 400, body: { error: variantCheck.error } };
  }

  const productId = `prod_${generateSecureToken(10)}`;
  const initialStock = Math.max(0, Math.round(Number(payload.initialStock ?? 0) || 0));

  let inserted = false;
  try {
    inserted = await insertProductWithinQuota(guardInput.db, {
      id: productId,
      tenantId: member.tenant.id,
      categoryId,
      slug,
      code,
      name,
      priceInr,
      originalPriceInr:
        typeof payload.originalPriceInr === "number" && payload.originalPriceInr > priceInr
          ? Math.round(payload.originalPriceInr)
          : null,
      shortDescription:
        typeof payload.shortDescription === "string" ? payload.shortDescription.trim() : "",
      craftDetailsJson: JSON.stringify(craftDetails),
      fabric: typeof payload.fabric === "string" ? payload.fabric.trim() : "",
      colorsJson: JSON.stringify(colors),
      sizesJson: JSON.stringify(sizes),
      isNewArrival: Boolean(payload.isNewArrival),
      isBestSeller: Boolean(payload.isBestSeller),
      isTrending: Boolean(payload.isTrending),
      isActive: payload.isActive !== false,
    });
  } catch {
    return {
      status: 409,
      body: { error: "A product with that slug or code already exists in this store." },
    };
  }

  if (!inserted) {
    const usage = await getTenantResourceUsage({
      db: guardInput.db,
      tenantId: member.tenant.id,
    });
    return {
      status: 403,
      body: {
        error: `Product limit (${usage.products.limit ?? 0}) reached for package '${member.tenant.packageId}'.`,
        code: "PACKAGE_QUOTA_EXCEEDED",
        usage: usage.products,
      },
    };
  }

  try {
    const customFieldsExt = await resolveExtensionAvailability(
      guardInput.db,
      {
        tenantId: member.tenant.id,
        tenantStatus: member.tenant.status,
        packageId: member.tenant.packageId,
        userPermissions: member.permissions,
      },
      CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY
    );
    if (payload.customFields !== undefined && !customFieldsExt?.effectiveEnabled) {
      throw Object.assign(new Error("Custom Product Fields extension is not enabled."), {
        extStatus: 403,
        extCode: customFieldsExt?.reasonCode ?? "EXTENSION_NOT_ENABLED",
      });
    }
    if (customFieldsExt?.effectiveEnabled) {
      const cfSave = await validateAndSaveProductCustomFields({
        db: guardInput.db,
        tenantId: member.tenant.id,
        productId,
        rawCustomFields: payload.customFields,
        mode: "create",
      });
      if (!cfSave.ok) {
        throw Object.assign(new Error(cfSave.error), {
          extStatus: cfSave.status,
          extCode: cfSave.code,
        });
      }
    }

    if (imageCheck.images.length > 0) {
      await member.tenantDb.replaceProductImages(productId, imageCheck.images);
    }

    if (variantCheck && variantCheck.ok && variantCheck.variants.length > 0) {
      for (const v of variantCheck.variants) {
        await member.tenantDb.createInventoryItem({
          id: `inv_${generateSecureToken(10)}`,
          productId,
          sku: v.sku,
          size: v.size,
          colorId: v.colorId,
          colorName: v.colorName,
          colorHex: v.colorHex,
          quantity: v.quantity,
          reservedQuantity: 0,
          lowStockThreshold: v.lowStockThreshold,
          priceOverrideInr: v.priceOverrideInr,
          originalPriceOverrideInr: v.originalPriceOverrideInr,
          isActive: v.isActive,
        });
      }
    } else {
      // Create default SKU inventory entry
      const firstColor = colors[0];
      await member.tenantDb.createInventoryItem({
        id: `inv_${generateSecureToken(10)}`,
        productId,
        sku: code,
        size: sizes[0] ?? "Free Size",
        colorId: firstColor?.id ?? "clr_default",
        colorName: firstColor?.name ?? "Default",
        colorHex: firstColor?.hex ?? "#0F172A",
        quantity: initialStock,
        reservedQuantity: 0,
        lowStockThreshold: 5,
        isActive: true,
      });
    }
  } catch (err) {
    await member.tenantDb.deleteProduct(productId).catch(() => undefined);
    const e = err as { extStatus?: number; extCode?: string; message?: string };
    if (e?.extStatus && e?.extCode) {
      return { status: e.extStatus, body: { error: e.message ?? "Validation error", code: e.extCode } };
    }
    throw err;
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "product.created",
    targetType: "product",
    targetId: productId,
    host: member.trustedHostname,
    metadata: { name, code, slug },
  });

  const created = await member.tenantDb.getProductById(productId);
  return { status: 201, body: { ok: true, product: created } };
}

const MAX_BULK_IMPORT_BATCH = 25;
const MAX_SQL_IN_CLAUSE_ITEMS = 80;
const SQLITE_SAFE_PRODUCT_INSERT_ROWS = 5;
const SQLITE_SAFE_IMAGE_INSERT_ROWS = 12;

function chunkList<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export async function bulkValidateAdminProducts(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:products:read");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "productManagement"
  );
  if (!feature.ok) return feature.res;

  const rawSkus = Array.isArray(payload.skus) ? payload.skus : [];
  const rawSlugs = Array.isArray(payload.slugs) ? payload.slugs : [];

  const uniqueSkus = Array.from(
    new Set(
      rawSkus
        .filter((s): s is string => typeof s === "string")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    )
  ).slice(0, 5000);

  const uniqueSlugs = Array.from(
    new Set(
      rawSlugs
        .filter((s): s is string => typeof s === "string")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, 10000);

  const skuChunks = chunkList(uniqueSkus, MAX_SQL_IN_CLAUSE_ITEMS);
  const slugChunks = chunkList(uniqueSlugs, MAX_SQL_IN_CLAUSE_ITEMS);

  const [countRows, pkgRows, storeCategories, skuMatchesList, slugMatchesList] = await Promise.all([
    guardInput.db
      .select({ total: sql<number>`count(*)` })
      .from(products)
      .where(eq(products.tenantId, member.tenant.id)),
    guardInput.db
      .select({ maxProducts: packages.maxProducts })
      .from(packages)
      .where(eq(packages.id, member.tenant.packageId))
      .limit(1),
    member.tenantDb.listCategories(false),
    Promise.all(
      skuChunks.map((chunk) =>
        guardInput.db
          .select({ code: products.code })
          .from(products)
          .where(
            and(
              eq(products.tenantId, member.tenant.id),
              inArray(sql`upper(${products.code})`, chunk)
            )
          )
      )
    ),
    Promise.all(
      slugChunks.map((chunk) =>
        guardInput.db
          .select({ slug: products.slug })
          .from(products)
          .where(and(eq(products.tenantId, member.tenant.id), inArray(products.slug, chunk)))
      )
    ),
  ]);

  const existingProductCount = Number(countRows[0]?.total ?? 0);
  const maxProducts = pkgRows[0]?.maxProducts ?? null;
  const remainingQuota =
    maxProducts !== null && maxProducts !== undefined
      ? Math.max(0, maxProducts - existingProductCount)
      : null;

  const existingSkus = Array.from(
    new Set(
      skuMatchesList
        .flat()
        .map((row) => row.code.trim().toUpperCase())
        .filter(Boolean)
    )
  );
  const existingSlugs = Array.from(
    new Set(
      slugMatchesList
        .flat()
        .map((row) => row.slug.trim().toLowerCase())
        .filter(Boolean)
    )
  );

  return {
    status: 200,
    body: {
      ok: true,
      existingProductCount,
      maxProducts,
      remainingQuota,
      existingSkus,
      existingSlugs,
      categories: storeCategories,
    },
  };
}

export async function bulkImportAdminProducts(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:products:write");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "productManagement"
  );
  if (!feature.ok) return feature.res;

  const rawItems = payload.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { status: 400, body: { error: "items array must contain at least one product." } };
  }
  if (rawItems.length > MAX_BULK_IMPORT_BATCH) {
    return {
      status: 400,
      body: {
        error: `Bulk import batch size cannot exceed ${MAX_BULK_IMPORT_BATCH} products per request.`,
        code: "BATCH_LIMIT_EXCEEDED",
      },
    };
  }

  const candidateSkus = Array.from(
    new Set(
      rawItems
        .map((item) =>
          item && typeof item === "object" && typeof (item as { code?: unknown }).code === "string"
            ? (item as { code: string }).code.trim().toUpperCase()
            : ""
        )
        .filter(Boolean)
    )
  );

  const candidateSlugs = Array.from(
    new Set(
      rawItems
        .map((item) => {
          if (!item || typeof item !== "object") return "";
          const rec = item as { slug?: unknown; name?: unknown };
          const rawSlug =
            typeof rec.slug === "string" && rec.slug.trim()
              ? rec.slug
              : typeof rec.name === "string"
                ? rec.name
                : "";
          return rawSlug ? slugify(rawSlug) : "";
        })
        .filter(Boolean)
    )
  );

  const [countRows, pkgRows, storeCategories, existingSkuRows, existingSlugRows] = await Promise.all([
    guardInput.db
      .select({ total: sql<number>`count(*)` })
      .from(products)
      .where(eq(products.tenantId, member.tenant.id)),
    guardInput.db
      .select({ maxProducts: packages.maxProducts })
      .from(packages)
      .where(eq(packages.id, member.tenant.packageId))
      .limit(1),
    member.tenantDb.listCategories(false),
    candidateSkus.length > 0
      ? guardInput.db
          .select({ code: products.code })
          .from(products)
          .where(
            and(
              eq(products.tenantId, member.tenant.id),
              inArray(sql`upper(${products.code})`, candidateSkus)
            )
          )
      : Promise.resolve([]),
    candidateSlugs.length > 0
      ? guardInput.db
          .select({ slug: products.slug })
          .from(products)
          .where(and(eq(products.tenantId, member.tenant.id), inArray(products.slug, candidateSlugs)))
      : Promise.resolve([]),
  ]);

  const existingCount = Number(countRows[0]?.total ?? 0);
  const maxProducts = pkgRows[0]?.maxProducts ?? null;
  const ownedCategoryIds = new Set(storeCategories.map((c) => c.id));
  const existingSkuSet = new Set(existingSkuRows.map((r) => r.code.trim().toUpperCase()));
  const existingSlugSet = new Set(existingSlugRows.map((r) => r.slug.trim().toLowerCase()));

  interface BatchItemResult {
    index: number;
    code: string;
    ok: boolean;
    productId?: string;
    error?: string;
    codeName?: string;
  }

  interface PreparedProductInsert {
    index: number;
    code: string;
    slug: string;
    rawCustomFields?: unknown;
    productRow: typeof products.$inferInsert;
    imageRows: Array<typeof productImages.$inferInsert>;
    inventoryRow: typeof inventory.$inferInsert;
  }

  const customFieldsExt = await resolveExtensionAvailability(
    guardInput.db,
    {
      tenantId: member.tenant.id,
      tenantStatus: member.tenant.status,
      packageId: member.tenant.packageId,
      userPermissions: member.permissions,
    },
    CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY
  );
  const customFieldsEnabled = Boolean(customFieldsExt?.effectiveEnabled);

  const results: BatchItemResult[] = new Array(rawItems.length);
  const prepared: PreparedProductInsert[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    if (!raw || typeof raw !== "object") {
      results[i] = { index: i, code: "", ok: false, error: "Invalid product entry." };
      continue;
    }

    const item = raw as Record<string, unknown>;
    const name = typeof item.name === "string" ? item.name.trim() : "";
    const categoryId = typeof item.categoryId === "string" ? item.categoryId.trim() : "";
    const code = typeof item.code === "string" ? item.code.trim().toUpperCase() : "";
    const rawSlug = typeof item.slug === "string" && item.slug.trim() ? item.slug : name;
    const slug = slugify(rawSlug);
    const priceInr = Math.round(Number(item.priceInr));

    if (!name || !categoryId || !code || !slug || !Number.isFinite(priceInr) || priceInr <= 0) {
      results[i] = {
        index: i,
        code,
        ok: false,
        error: "Valid name, categoryId, SKU code, slug, and positive INR price are required.",
      };
      continue;
    }

    if (!ownedCategoryIds.has(categoryId)) {
      results[i] = {
        index: i,
        code,
        ok: false,
        error: "Category does not exist or has not been approved for this store.",
      };
      continue;
    }

    if (item.customFields !== undefined && !customFieldsEnabled) {
      results[i] = {
        index: i,
        code,
        ok: false,
        error: "Custom Product Fields extension is not enabled for this store.",
        codeName: customFieldsExt?.reasonCode ?? "EXTENSION_NOT_ENABLED",
      };
      continue;
    }

    const imageCheck = validateProductImagesForTenant(member.tenant.id, name, item.images);
    if (!imageCheck.ok) {
      const errMsg =
        typeof imageCheck.res.body.error === "string"
          ? imageCheck.res.body.error
          : "Invalid product image.";
      results[i] = { index: i, code, ok: false, error: errMsg };
      continue;
    }

    if (existingSkuSet.has(code)) {
      results[i] = {
        index: i,
        code,
        ok: false,
        error: `A product with SKU "${code}" already exists in this store.`,
        codeName: "DUPLICATE_SKU",
      };
      continue;
    }

    if (existingSlugSet.has(slug)) {
      results[i] = {
        index: i,
        code,
        ok: false,
        error: `A product with slug "${slug}" already exists in this store.`,
        codeName: "DUPLICATE_SLUG",
      };
      continue;
    }

    if (maxProducts !== null && maxProducts !== undefined && existingCount + prepared.length >= maxProducts) {
      results[i] = {
        index: i,
        code,
        ok: false,
        error: `Product limit (${maxProducts}) reached for package '${member.tenant.packageId}'.`,
        codeName: "PACKAGE_QUOTA_EXCEEDED",
      };
      continue;
    }

    const colors = Array.isArray(item.colors) ? item.colors : [];
    const sizes = Array.isArray(item.sizes) ? item.sizes : ["Free Size"];
    const craftDetails = Array.isArray(item.craftDetails) ? item.craftDetails : [];
    const initialStock = Math.max(0, Math.round(Number(item.initialStock ?? 0) || 0));
    const productId = `prod_${generateSecureToken(10)}`;
    const now = new Date().toISOString();

    existingSkuSet.add(code);
    existingSlugSet.add(slug);

    prepared.push({
      index: i,
      code,
      slug,
      rawCustomFields: item.customFields,
      productRow: {
        id: productId,
        tenantId: member.tenant.id,
        categoryId,
        slug,
        code,
        name,
        priceInr,
        originalPriceInr:
          typeof item.originalPriceInr === "number" && item.originalPriceInr > priceInr
            ? Math.round(item.originalPriceInr)
            : null,
        shortDescription:
          typeof item.shortDescription === "string" ? item.shortDescription.trim() : "",
        craftDetailsJson: JSON.stringify(craftDetails),
        fabric: typeof item.fabric === "string" ? item.fabric.trim() : "",
        colorsJson: JSON.stringify(colors),
        sizesJson: JSON.stringify(sizes),
        isNewArrival: Boolean(item.isNewArrival),
        isBestSeller: Boolean(item.isBestSeller),
        isTrending: Boolean(item.isTrending),
        isActive: item.isActive !== false,
        createdAt: now,
      },
      imageRows: imageCheck.images.map((img) => ({
        id: img.id,
        tenantId: member.tenant.id,
        productId,
        r2Key: img.r2Key,
        url: img.url,
        sortOrder: img.sortOrder,
        altText: img.altText,
      })),
      inventoryRow: {
        id: `inv_${generateSecureToken(10)}`,
        tenantId: member.tenant.id,
        productId,
        sku: code,
        size: typeof sizes[0] === "string" && sizes[0].trim() ? sizes[0].trim() : "Free Size",
        colorName:
          typeof (colors[0] as { name?: unknown } | undefined)?.name === "string"
            ? String((colors[0] as { name: string }).name)
            : "Default",
        quantity: initialStock,
        reservedQuantity: 0,
        lowStockThreshold: 5,
        updatedAt: now,
      },
    });
  }

  let createdCount = 0;
  const createdIds: string[] = [];

  for (const p of prepared) {
    let inserted = false;
    try {
      inserted = await insertProductWithinQuota(guardInput.db, {
        id: p.productRow.id,
        tenantId: member.tenant.id,
        categoryId: p.productRow.categoryId,
        slug: p.productRow.slug,
        code: p.productRow.code,
        name: p.productRow.name,
        priceInr: p.productRow.priceInr,
        originalPriceInr: p.productRow.originalPriceInr ?? null,
        shortDescription: p.productRow.shortDescription ?? "",
        craftDetailsJson: p.productRow.craftDetailsJson ?? "[]",
        fabric: p.productRow.fabric ?? "",
        colorsJson: p.productRow.colorsJson ?? "[]",
        sizesJson: p.productRow.sizesJson ?? "[]",
        isNewArrival: Boolean(p.productRow.isNewArrival),
        isBestSeller: Boolean(p.productRow.isBestSeller),
        isTrending: Boolean(p.productRow.isTrending),
        isActive: p.productRow.isActive !== false,
      });
    } catch {
      results[p.index] = {
        index: p.index,
        code: p.code,
        ok: false,
        error: "A product with that slug or code already exists in this store.",
        codeName: "DUPLICATE_CONFLICT",
      };
      continue;
    }

    if (!inserted) {
      results[p.index] = {
        index: p.index,
        code: p.code,
        ok: false,
        error: `Product limit (${maxProducts ?? 0}) reached for package '${member.tenant.packageId}'.`,
        codeName: "PACKAGE_QUOTA_EXCEEDED",
      };
      continue;
    }

    try {
      if (p.imageRows.length > 0) {
        await member.tenantDb.replaceProductImages(
          p.productRow.id,
          p.imageRows.map((img) => ({
            id: img.id,
            r2Key: img.r2Key,
            url: img.url,
            sortOrder: img.sortOrder,
            altText: img.altText ?? p.productRow.name,
          }))
        );
      }
      await member.tenantDb.createInventoryItem({
        id: p.inventoryRow.id,
        productId: p.inventoryRow.productId,
        sku: p.inventoryRow.sku,
        size: p.inventoryRow.size ?? "Free Size",
        colorName: p.inventoryRow.colorName ?? "Default",
        quantity: p.inventoryRow.quantity ?? 0,
        reservedQuantity: 0,
        lowStockThreshold: 5,
      });
      if (customFieldsEnabled) {
        const cfSave = await validateAndSaveProductCustomFields({
          db: guardInput.db,
          tenantId: member.tenant.id,
          productId: p.productRow.id,
          rawCustomFields: p.rawCustomFields,
          mode: "create",
        });
        if (!cfSave.ok) {
          throw Object.assign(new Error(cfSave.error), {
            cfCode: cfSave.code,
          });
        }
      }
      results[p.index] = {
        index: p.index,
        code: p.code,
        ok: true,
        productId: p.productRow.id,
      };
      createdCount += 1;
      createdIds.push(p.productRow.id);
    } catch {
      await member.tenantDb.deleteProduct(p.productRow.id).catch(() => undefined);
      results[p.index] = {
        index: p.index,
        code: p.code,
        ok: false,
        error: "Failed writing product images or inventory; product rolled back cleanly.",
        codeName: "IMPORT_FAILED",
      };
    }
  }

  const failedCount = results.filter((r) => !r?.ok).length;

  const postCountRows = await guardInput.db
    .select({ total: sql<number>`count(*)` })
    .from(products)
    .where(eq(products.tenantId, member.tenant.id));
  const finalProductCount = Number(postCountRows[0]?.total ?? existingCount + createdCount);

  if (createdCount > 0) {
    await recordAuditLog(guardInput.db, {
      actorUserId: member.user.id,
      tenantId: member.tenant.id,
      scope: "tenant",
      action: "product.bulk_imported",
      targetType: "product",
      targetId: createdIds[0] ?? member.tenant.id,
      host: member.trustedHostname,
      metadata: {
        requested: rawItems.length,
        createdCount,
        failedCount,
      },
    });
  }

  return {
    status: 200,
    body: {
      ok: true,
      createdCount,
      failedCount,
      remainingQuota:
        maxProducts !== null && maxProducts !== undefined
          ? Math.max(0, maxProducts - finalProductCount)
          : null,
      results,
    },
  };
}

export async function updateAdminProduct(
  guardInput: AuthGuardInput,
  productId: string,
  payload: Record<string, unknown>,
  options?: { bucket?: R2Bucket }
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:products:write");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "productManagement"
  );
  if (!feature.ok) return feature.res;

  const existing = await member.tenantDb.getProductById(productId);
  if (!existing) {
    return { status: 404, body: { error: "Product not found in this store." } };
  }

  if (typeof payload.categoryId === "string" && payload.categoryId.trim()) {
    const ownedCat = await member.tenantDb.getCategoryById(payload.categoryId.trim());
    if (!ownedCat) {
      return { status: 400, body: { error: "Category does not belong to this store." } };
    }
  }

  const patch: Record<string, unknown> = {};
  if (typeof payload.name === "string" && payload.name.trim()) patch.name = payload.name.trim();
  if (typeof payload.categoryId === "string" && payload.categoryId.trim()) {
    patch.categoryId = payload.categoryId.trim();
  }
  if (typeof payload.slug === "string" && payload.slug.trim()) patch.slug = slugify(payload.slug);
  if (typeof payload.code === "string" && payload.code.trim()) {
    patch.code = payload.code.trim().toUpperCase();
  }
  if (typeof payload.priceInr === "number" && payload.priceInr > 0) {
    patch.priceInr = Math.round(payload.priceInr);
  }
  if (payload.originalPriceInr === null || typeof payload.originalPriceInr === "number") {
    patch.originalPriceInr =
      typeof payload.originalPriceInr === "number" ? Math.round(payload.originalPriceInr) : null;
  }
  if (typeof payload.shortDescription === "string") {
    patch.shortDescription = payload.shortDescription.trim();
  }
  if (typeof payload.fabric === "string") patch.fabric = payload.fabric.trim();
  const normalizedColors = Array.isArray(payload.colors)
    ? normalizeColorEntries(payload.colors)
    : normalizeColorEntries(parseJsonSafe(existing.colorsJson, []));

  if (Array.isArray(payload.colors)) patch.colorsJson = JSON.stringify(normalizedColors);
  if (Array.isArray(payload.sizes)) patch.sizesJson = JSON.stringify(payload.sizes);
  if (Array.isArray(payload.craftDetails)) {
    patch.craftDetailsJson = JSON.stringify(payload.craftDetails);
  }
  if (typeof payload.isActive === "boolean") patch.isActive = payload.isActive;
  if (typeof payload.isNewArrival === "boolean") patch.isNewArrival = payload.isNewArrival;
  if (typeof payload.isBestSeller === "boolean") patch.isBestSeller = payload.isBestSeller;
  if (typeof payload.isTrending === "boolean") patch.isTrending = payload.isTrending;

  const variantCheck = Array.isArray(payload.variants)
    ? validateVariantPayloads(payload.variants, normalizedColors)
    : null;
  if (variantCheck && !variantCheck.ok) {
    return { status: 400, body: { error: variantCheck.error } };
  }

  const imageCheck = Array.isArray(payload.images)
    ? validateProductImagesForTenant(member.tenant.id, existing.name, payload.images)
    : null;
  if (imageCheck && !imageCheck.ok) return imageCheck.res;

  // Validate reservedQuantity constraint before mutating any variants
  if (variantCheck && variantCheck.ok && variantCheck.variants.length > 0) {
    const existingInv = await member.tenantDb.listInventory(productId);
    const byId = new Map(existingInv.map((i) => [i.id, i]));
    const bySku = new Map(existingInv.map((i) => [i.sku.toUpperCase(), i]));
    for (const v of variantCheck.variants) {
      const match = (v.id ? byId.get(v.id) : undefined) ?? bySku.get(v.sku);
      if (match && v.quantity < match.reservedQuantity) {
        return {
          status: 400,
          body: {
            error: `Variant "${v.sku}" stock (${v.quantity}) cannot be less than reserved quantity (${match.reservedQuantity}).`,
            code: "STOCK_BELOW_RESERVED",
          },
        };
      }
    }
  }

  const previousImages =
    imageCheck && imageCheck.ok ? await member.tenantDb.listProductImages(productId) : [];

  if (Object.keys(patch).length > 0) {
    await member.tenantDb.updateProduct(productId, patch);
  }

  if (variantCheck && variantCheck.ok && variantCheck.variants.length > 0) {
    const existingInv = await member.tenantDb.listInventory(productId);
    const byId = new Map(existingInv.map((i) => [i.id, i]));
    const bySku = new Map(existingInv.map((i) => [i.sku.toUpperCase(), i]));
    const byCombo = new Map(
      existingInv.map((i) => [
        `${(i.colorId || slugifyColorId(i.colorName)).toLowerCase()}::${i.size.toLowerCase()}`,
        i,
      ])
    );

    for (const v of variantCheck.variants) {
      const comboKey = `${v.colorId.toLowerCase()}::${v.size.toLowerCase()}`;
      const match =
        (v.id ? byId.get(v.id) : undefined) ??
        bySku.get(v.sku) ??
        byCombo.get(comboKey);

      if (match) {
        await member.tenantDb.updateInventoryItem(match.id, {
          sku: v.sku,
          size: v.size,
          colorId: v.colorId,
          colorName: v.colorName,
          colorHex: v.colorHex,
          quantity: v.quantity,
          lowStockThreshold: v.lowStockThreshold,
          priceOverrideInr: v.priceOverrideInr,
          originalPriceOverrideInr: v.originalPriceOverrideInr,
          isActive: v.isActive,
        });
      } else {
        await member.tenantDb.createInventoryItem({
          id: `inv_${generateSecureToken(10)}`,
          productId,
          sku: v.sku,
          size: v.size,
          colorId: v.colorId,
          colorName: v.colorName,
          colorHex: v.colorHex,
          quantity: v.quantity,
          reservedQuantity: 0,
          lowStockThreshold: v.lowStockThreshold,
          priceOverrideInr: v.priceOverrideInr,
          originalPriceOverrideInr: v.originalPriceOverrideInr,
          isActive: v.isActive,
        });
      }
    }
  }

  if (imageCheck && imageCheck.ok) {
    await member.tenantDb.replaceProductImages(productId, imageCheck.images);
    if (options?.bucket && previousImages.length > 0) {
      const nextKeySet = new Set(imageCheck.images.map((i) => i.r2Key));
      const removedKeys = previousImages
        .map((img) => img.r2Key)
        .filter((k) => Boolean(k) && !nextKeySet.has(k));
      await cleanupUnreferencedTenantMediaKeys({
        db: guardInput.db,
        bucket: options.bucket,
        tenantId: member.tenant.id,
        candidateKeys: removedKeys,
      });
    }
  }

  if (payload.customFields !== undefined) {
    const customFieldsExt = await resolveExtensionAvailability(
      guardInput.db,
      {
        tenantId: member.tenant.id,
        tenantStatus: member.tenant.status,
        packageId: member.tenant.packageId,
        userPermissions: member.permissions,
      },
      CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY
    );
    if (!customFieldsExt?.effectiveEnabled) {
      return {
        status: 403,
        body: {
          error: "Custom Product Fields extension is not enabled.",
          code: customFieldsExt?.reasonCode ?? "EXTENSION_NOT_ENABLED",
        },
      };
    }
    const cfSave = await validateAndSaveProductCustomFields({
      db: guardInput.db,
      tenantId: member.tenant.id,
      productId,
      rawCustomFields: payload.customFields,
      mode: "update",
    });
    if (!cfSave.ok) {
      return { status: cfSave.status, body: { error: cfSave.error, code: cfSave.code } };
    }
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "product.updated",
    targetType: "product",
    targetId: productId,
    host: member.trustedHostname,
  });

  const updated = await member.tenantDb.getProductById(productId);
  return { status: 200, body: { ok: true, product: updated } };
}

export async function deleteAdminProduct(
  guardInput: AuthGuardInput,
  productId: string,
  options?: { bucket?: R2Bucket }
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:products:write");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "productManagement"
  );
  if (!feature.ok) return feature.res;

  const existing = await member.tenantDb.getProductById(productId);
  if (!existing) {
    return { status: 404, body: { error: "Product not found in this store." } };
  }

  const existingImages = await member.tenantDb.listProductImages(productId);
  await member.tenantDb.deleteProduct(productId);

  if (options?.bucket && existingImages.length > 0) {
    await cleanupUnreferencedTenantMediaKeys({
      db: guardInput.db,
      bucket: options.bucket,
      tenantId: member.tenant.id,
      candidateKeys: existingImages.map((img) => img.r2Key),
    });
  }
  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "product.deleted",
    targetType: "product",
    targetId: productId,
    host: member.trustedHostname,
  });

  return { status: 200, body: { ok: true, deletedId: productId } };
}

export async function listAdminCategories(guardInput: AuthGuardInput): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:categories:read");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "categoryManagement"
  );
  if (!feature.ok) return feature.res;

  const items = await member.tenantDb.listCategories(false);
  return { status: 200, body: { ok: true, items } };
}

function validateCategoryImageForTenant(
  tenantId: string,
  rawImageUrl: unknown
): { ok: true; imageUrl: string } | { ok: false; status: 400 | 403; error: string } {
  if (rawImageUrl === null || rawImageUrl === undefined) {
    return { ok: true, imageUrl: "" };
  }
  if (typeof rawImageUrl !== "string") {
    return { ok: false, status: 400, error: "Invalid category image URL." };
  }
  const trimmed = rawImageUrl.trim();
  if (!trimmed) {
    return { ok: true, imageUrl: "" };
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("javascript:") || lower.startsWith("data:") || trimmed.includes("@")) {
    return { ok: false, status: 400, error: "Unsupported category image URL." };
  }

  if (trimmed.startsWith("tenants/")) {
    if (!assertTenantOwnedR2Key(tenantId, trimmed) || isPrivateAgencyDocumentKey(trimmed)) {
      return {
        ok: false,
        status: 403,
        error: "Cross-tenant or private category image asset rejected.",
      };
    }
    return {
      ok: true,
      imageUrl: `/api/public/media?key=${encodeURIComponent(trimmed)}`,
    };
  }

  try {
    const parsed =
      trimmed.startsWith("http://") || trimmed.startsWith("https://")
        ? new URL(trimmed)
        : new URL(trimmed, "https://placeholder.local");

    if (parsed.pathname === "/api/public/media" || parsed.pathname === "/api/media/object") {
      const keyParam = parsed.searchParams.get("key")?.trim() ?? "";
      if (!keyParam || !assertTenantOwnedR2Key(tenantId, keyParam) || isPrivateAgencyDocumentKey(keyParam)) {
        return {
          ok: false,
          status: 403,
          error: "Cross-tenant or invalid media reference rejected.",
        };
      }
      return {
        ok: true,
        imageUrl: `/api/public/media?key=${encodeURIComponent(keyParam)}`,
      };
    }

    if (parsed.protocol === "https:" && parsed.hostname) {
      return { ok: true, imageUrl: trimmed };
    }
  } catch {
    return { ok: false, status: 400, error: "Malformed category image URL." };
  }

  return {
    ok: false,
    status: 400,
    error: "Category image must be an uploaded tenant R2 image or valid HTTPS URL.",
  };
}

function computeRebalancedCategoryOrders(
  others: Array<{ id: string; sortOrder: number; title: string }>,
  targetSortOrder: number
): Array<{ id: string; sortOrder: number }> {
  const sorted = [...others].sort(
    (a, b) =>
      a.sortOrder - b.sortOrder ||
      a.title.localeCompare(b.title) ||
      a.id.localeCompare(b.id)
  );
  const rawBefore = sorted.filter((c) => c.sortOrder < targetSortOrder);
  const rawAfter = sorted.filter((c) => c.sortOrder >= targetSortOrder);

  const updates: Array<{ id: string; sortOrder: number }> = [];
  const overflowAfter: typeof rawAfter = [];

  let prev = -1;
  for (const cat of rawBefore) {
    const candidate = cat.sortOrder <= prev ? prev + 1 : cat.sortOrder;
    if (candidate >= targetSortOrder) {
      overflowAfter.push(cat);
      continue;
    }
    prev = candidate;
    if (candidate !== cat.sortOrder) {
      updates.push({ id: cat.id, sortOrder: candidate });
    }
  }

  let afterPrev = targetSortOrder;
  for (const cat of [...overflowAfter, ...rawAfter]) {
    const minNeeded = afterPrev + 1;
    const candidate =
      cat.sortOrder >= targetSortOrder
        ? Math.max(cat.sortOrder + 1, minNeeded)
        : minNeeded;
    afterPrev = candidate;
    if (candidate !== cat.sortOrder) {
      updates.push({ id: cat.id, sortOrder: candidate });
    }
  }

  return updates;
}

export async function createAdminCategory(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:categories:write");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "categoryManagement"
  );
  if (!feature.ok) return feature.res;

  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const rawSlug = typeof payload.slug === "string" && payload.slug.trim() ? payload.slug : title;
  const slug = slugify(rawSlug);
  const imageCheck = validateCategoryImageForTenant(member.tenant.id, payload.imageUrl);
  if (!imageCheck.ok) {
    return { status: imageCheck.status, body: { error: imageCheck.error } };
  }

  if (!title || !slug) {
    return { status: 400, body: { error: "Category title and slug are required." } };
  }

  const existingCategories = await member.tenantDb.listCategories(false);
  const maxExistingSort = existingCategories.reduce(
    (max, cat) => (cat.sortOrder > max ? cat.sortOrder : max),
    0
  );
  const parsedSortOrder =
    typeof payload.sortOrder === "number" && Number.isFinite(payload.sortOrder)
      ? Math.max(0, Math.round(payload.sortOrder))
      : existingCategories.length > 0
        ? maxExistingSort + 1
        : 1;
  const normalizedTargetTitle = title.replace(/\s+/g, " ").toLowerCase();
  const duplicateExisting = existingCategories.find(
    (c) =>
      c.slug === slug ||
      c.title.trim().replace(/\s+/g, " ").toLowerCase() === normalizedTargetTitle
  );
  if (duplicateExisting) {
    return {
      status: 409,
      body: {
        error: `Category "${duplicateExisting.title}" already exists in this store.`,
        code: "CATEGORY_DUPLICATE",
        category: duplicateExisting,
      },
    };
  }

  const rebalanced = computeRebalancedCategoryOrders(existingCategories, parsedSortOrder);
  for (const item of rebalanced) {
    await member.tenantDb.updateCategory(item.id, { sortOrder: item.sortOrder });
  }

  const id = `cat_${generateSecureToken(10)}`;
  try {
    await member.tenantDb.createCategory({
      id,
      slug,
      title,
      subtitle: typeof payload.subtitle === "string" ? payload.subtitle.trim() : "",
      imageUrl: imageCheck.imageUrl,
      gridSpan:
        payload.gridSpan === "tall" || payload.gridSpan === "wide"
          ? payload.gridSpan
          : "standard",
      sortOrder: parsedSortOrder,
      isActive: payload.isActive !== false,
    });
  } catch {
    const concurrentList = await member.tenantDb.listCategories(false);
    const concurrentMatch = concurrentList.find(
      (cat) => cat.slug.toLowerCase() === slug.toLowerCase()
    );
    return {
      status: 409,
      body: {
        error: "Category slug already exists in this store.",
        code: "CATEGORY_DUPLICATE",
        ...(concurrentMatch ? { category: concurrentMatch } : {}),
      },
    };
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "category.created",
    targetType: "category",
    targetId: id,
    host: member.trustedHostname,
  });

  const created = await member.tenantDb.getCategoryById(id);
  return { status: 201, body: { ok: true, category: created } };
}

export async function updateAdminCategory(
  guardInput: AuthGuardInput,
  categoryId: string,
  payload: Record<string, unknown>,
  options?: { bucket?: R2Bucket }
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:categories:write");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "categoryManagement"
  );
  if (!feature.ok) return feature.res;

  const existing = await member.tenantDb.getCategoryById(categoryId);
  if (!existing) {
    return { status: 404, body: { error: "Category not found in this store." } };
  }

  const patch: Record<string, unknown> = {};
  if (typeof payload.title === "string" && payload.title.trim()) patch.title = payload.title.trim();
  if (typeof payload.slug === "string" && payload.slug.trim()) patch.slug = slugify(payload.slug);
  if (typeof payload.subtitle === "string") patch.subtitle = payload.subtitle.trim();
  if ("imageUrl" in payload) {
    const imageCheck = validateCategoryImageForTenant(member.tenant.id, payload.imageUrl);
    if (!imageCheck.ok) {
      return { status: imageCheck.status, body: { error: imageCheck.error } };
    }
    patch.imageUrl = imageCheck.imageUrl;
  }
  if (
    payload.gridSpan === "standard" ||
    payload.gridSpan === "tall" ||
    payload.gridSpan === "wide"
  ) {
    patch.gridSpan = payload.gridSpan;
  }
  if (typeof payload.isActive === "boolean") patch.isActive = payload.isActive;
  if (typeof payload.sortOrder === "number" && Number.isFinite(payload.sortOrder)) {
    const nextOrder = Math.max(0, Math.round(payload.sortOrder));
    patch.sortOrder = nextOrder;
    const allCats = await member.tenantDb.listCategories(false);
    const rebalanced = computeRebalancedCategoryOrders(
      allCats.filter((c) => c.id !== categoryId),
      nextOrder
    );
    for (const item of rebalanced) {
      await member.tenantDb.updateCategory(item.id, { sortOrder: item.sortOrder });
    }
  }

  if (Object.keys(patch).length > 0) {
    await member.tenantDb.updateCategory(categoryId, patch);
  }

  if (options?.bucket && "imageUrl" in patch && existing.imageUrl && existing.imageUrl !== patch.imageUrl) {
    await cleanupUnreferencedTenantMediaKeys({
      db: guardInput.db,
      bucket: options.bucket,
      tenantId: member.tenant.id,
      candidateKeys: [existing.imageUrl],
    });
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "category.updated",
    targetType: "category",
    targetId: categoryId,
    host: member.trustedHostname,
  });

  const updated = await member.tenantDb.getCategoryById(categoryId);
  return { status: 200, body: { ok: true, category: updated } };
}

export async function deleteAdminCategory(
  guardInput: AuthGuardInput,
  categoryId: string,
  options?: { bucket?: R2Bucket }
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:categories:write");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "categoryManagement"
  );
  if (!feature.ok) return feature.res;

  const existing = await member.tenantDb.getCategoryById(categoryId);
  if (!existing) {
    return { status: 404, body: { error: "Category not found in this store." } };
  }

  try {
    await member.tenantDb.deleteCategory(categoryId);
  } catch {
    return {
      status: 409,
      body: { error: "Remove or reassign products using this category before deleting it." },
    };
  }

  if (options?.bucket && existing.imageUrl) {
    await cleanupUnreferencedTenantMediaKeys({
      db: guardInput.db,
      bucket: options.bucket,
      tenantId: member.tenant.id,
      candidateKeys: [existing.imageUrl],
    });
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "category.deleted",
    targetType: "category",
    targetId: categoryId,
    host: member.trustedHostname,
  });

  return { status: 200, body: { ok: true, deletedId: categoryId } };
}

export async function listAdminInventory(guardInput: AuthGuardInput): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:inventory:read");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "inventoryManagement"
  );
  if (!feature.ok) return feature.res;

  const [items, prodRows] = await Promise.all([
    member.tenantDb.listInventory(),
    member.tenantDb.listProducts(false),
  ]);
  const productMap = new Map(prodRows.map((p) => [p.id, p]));

  return {
    status: 200,
    body: {
      ok: true,
      items: items.map((item) => ({
        ...item,
        productName: productMap.get(item.productId)?.name ?? "Product",
      })),
    },
  };
}

export async function updateAdminInventory(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:inventory:write");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "inventoryManagement"
  );
  if (!feature.ok) return feature.res;

  const inventoryId = typeof payload.id === "string" ? payload.id.trim() : "";
  const rawQuantity = Number(payload.quantity);
  const quantity = Math.round(rawQuantity);

  if (!Number.isFinite(rawQuantity) || quantity < 0) {
    return { status: 400, body: { error: "Valid non-negative quantity is required." } };
  }

  if (inventoryId) {
    const existing = (await member.tenantDb.listInventory()).find((i) => i.id === inventoryId);
    if (!existing) {
      return { status: 404, body: { error: "Inventory SKU not found in this store." } };
    }
    if (quantity < existing.reservedQuantity) {
      return {
        status: 400,
        body: {
          error: `Stock quantity (${quantity}) cannot be less than reserved quantity (${existing.reservedQuantity}).`,
          code: "STOCK_BELOW_RESERVED",
        },
      };
    }
    await member.tenantDb.updateInventoryItem(inventoryId, {
      quantity,
      ...(typeof payload.lowStockThreshold === "number"
        ? { lowStockThreshold: Math.max(0, Math.round(payload.lowStockThreshold)) }
        : {}),
      ...(payload.priceOverrideInr === null || typeof payload.priceOverrideInr === "number"
        ? {
            priceOverrideInr:
              typeof payload.priceOverrideInr === "number" && payload.priceOverrideInr > 0
                ? Math.round(payload.priceOverrideInr)
                : null,
          }
        : {}),
      ...(payload.originalPriceOverrideInr === null || typeof payload.originalPriceOverrideInr === "number"
        ? {
            originalPriceOverrideInr:
              typeof payload.originalPriceOverrideInr === "number" && payload.originalPriceOverrideInr > 0
                ? Math.round(payload.originalPriceOverrideInr)
                : null,
          }
        : {}),
      ...(typeof payload.isActive === "boolean" ? { isActive: payload.isActive } : {}),
    });

    await recordAuditLog(guardInput.db, {
      actorUserId: member.user.id,
      tenantId: member.tenant.id,
      scope: "tenant",
      action: "inventory.updated",
      targetType: "inventory",
      targetId: inventoryId,
      host: member.trustedHostname,
      metadata: { quantity },
    });

    return { status: 200, body: { ok: true, id: inventoryId, quantity } };
  }

  // Create new variant SKU for an owned product
  const productId = typeof payload.productId === "string" ? payload.productId.trim() : "";
  const sku = typeof payload.sku === "string" ? payload.sku.trim().toUpperCase() : "";
  if (!productId || !sku) {
    return { status: 400, body: { error: "productId and sku are required to add a variant." } };
  }
  const ownedProd = await member.tenantDb.getProductById(productId);
  if (!ownedProd) {
    return { status: 404, body: { error: "Product does not exist in this store." } };
  }

  const newId = `inv_${generateSecureToken(10)}`;
  try {
    await member.tenantDb.createInventoryItem({
      id: newId,
      productId,
      sku,
      size: typeof payload.size === "string" && payload.size.trim() ? payload.size.trim() : "Free Size",
      colorName:
        typeof payload.colorName === "string" && payload.colorName.trim()
          ? payload.colorName.trim()
          : "Default",
      quantity,
      reservedQuantity: 0,
      lowStockThreshold:
        typeof payload.lowStockThreshold === "number"
          ? Math.max(0, Math.round(payload.lowStockThreshold))
          : 5,
    });
  } catch {
    return { status: 409, body: { error: "SKU already exists in this store." } };
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "inventory.created",
    targetType: "inventory",
    targetId: newId,
    host: member.trustedHostname,
    metadata: { sku, quantity },
  });

  return { status: 201, body: { ok: true, id: newId, sku, quantity } };
}

export async function getAdminCustomization(guardInput: AuthGuardInput): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:settings:read");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "websiteManagement"
  );
  if (!feature.ok) return feature.res;

  const settingsRow = await member.tenantDb.getSettings();
  const defaults = {
    businessName: member.tenant.businessName,
    contact: {},
    homepage: {},
    seo: {},
    policies: {},
  };

  return {
    status: 200,
    body: {
      ok: true,
      customization: {
        brand: {
          ...defaults,
          businessName: member.tenant.businessName,
          ...parseJsonSafe<Record<string, unknown>>(settingsRow?.brandJson, {}),
        },
        contact: {
          ...defaults.contact,
          ...parseJsonSafe<Record<string, unknown>>(settingsRow?.contactJson, {}),
        },
        homepage: {
          ...defaults.homepage,
          ...stripInternalWebsiteConfigFromHomepage(
            parseJsonSafe<Record<string, unknown>>(settingsRow?.homepageJson, {})
          ),
        },
        seo: {
          ...defaults.seo,
          ...parseJsonSafe<Record<string, unknown>>(settingsRow?.seoJson, {}),
        },
        policies: {
          ...defaults.policies,
          ...parseJsonSafe<Record<string, unknown>>(settingsRow?.policiesJson, {}),
        },
      },
    },
  };
}

export async function updateAdminCustomization(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>,
  options?: { bucket?: R2Bucket }
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:settings:write");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "websiteManagement"
  );
  if (!feature.ok) return feature.res;

  const existing = await member.tenantDb.getSettings();
  const existingBrand = parseJsonSafe<Record<string, unknown>>(existing?.brandJson, {});
  const existingContact = parseJsonSafe<Record<string, unknown>>(existing?.contactJson, {});
  const existingHomepage = parseJsonSafe<Record<string, unknown>>(existing?.homepageJson, {});
  const existingSeo = parseJsonSafe<Record<string, unknown>>(existing?.seoJson, {});
  const existingPolicies = parseJsonSafe<Record<string, unknown>>(existing?.policiesJson, {});

  const nextBrand = { ...existingBrand, ...((payload.brand as Record<string, unknown>) ?? {}) };
  const nextColors = (nextBrand.colors ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(nextColors)) {
    if (typeof v === "string" && !HEX_COLOR_REGEX.test(v.trim())) {
      return {
        status: 400,
        body: { error: `Invalid hex colour value for '${k}'.` },
      };
    }
  }

  if (
    typeof nextBrand.logoR2Key === "string" &&
    nextBrand.logoR2Key &&
    !assertTenantOwnedR2Key(member.tenant.id, nextBrand.logoR2Key)
  ) {
    return { status: 403, body: { error: "Cross-tenant branding asset key rejected." } };
  }

  if (
    typeof nextBrand.faviconR2Key === "string" &&
    nextBrand.faviconR2Key &&
    (!assertTenantOwnedR2Key(member.tenant.id, nextBrand.faviconR2Key) ||
      isPrivateAgencyDocumentKey(nextBrand.faviconR2Key))
  ) {
    return { status: 403, body: { error: "Cross-tenant or private favicon asset key rejected." } };
  }

  if (typeof nextBrand.faviconUrl === "string") {
    const cleanFaviconUrl = nextBrand.faviconUrl.trim();
    if (cleanFaviconUrl) {
      const lowerFav = cleanFaviconUrl.toLowerCase();
      if (lowerFav.startsWith("javascript:") || lowerFav.startsWith("data:")) {
        return { status: 400, body: { error: "Unsupported favicon URL scheme." } };
      }
      if (cleanFaviconUrl.startsWith("tenants/")) {
        if (
          !assertTenantOwnedR2Key(member.tenant.id, cleanFaviconUrl) ||
          isPrivateAgencyDocumentKey(cleanFaviconUrl)
        ) {
          return { status: 403, body: { error: "Cross-tenant or private favicon key rejected." } };
        }
        nextBrand.faviconUrl = `/api/public/media?key=${encodeURIComponent(cleanFaviconUrl)}`;
        nextBrand.faviconR2Key = cleanFaviconUrl;
      } else {
        try {
          const parsedFav = /^https?:\/\//i.test(cleanFaviconUrl)
            ? new URL(cleanFaviconUrl)
            : new URL(cleanFaviconUrl, "https://placeholder.local");
          if (parsedFav.pathname === "/api/public/media" || parsedFav.pathname === "/api/media/object") {
            const keyParam = parsedFav.searchParams.get("key")?.trim() ?? "";
            if (
              !keyParam ||
              !assertTenantOwnedR2Key(member.tenant.id, keyParam) ||
              isPrivateAgencyDocumentKey(keyParam)
            ) {
              return { status: 403, body: { error: "Cross-tenant or private favicon media key rejected." } };
            }
          } else if (/^https?:\/\//i.test(cleanFaviconUrl) && parsedFav.protocol !== "https:") {
            return { status: 400, body: { error: "External favicon URL must use HTTPS." } };
          }
        } catch {
          return { status: 400, body: { error: "Malformed favicon URL." } };
        }
      }
    } else {
      nextBrand.faviconUrl = "";
      nextBrand.faviconR2Key = "";
    }
  }

  const rawPayloadBrand = (payload.brand as Record<string, unknown> | undefined) ?? {};
  if ("faviconUrl" in rawPayloadBrand || "faviconR2Key" in rawPayloadBrand) {
    nextBrand.faviconUpdatedAt = new Date().toISOString();
  }

  const nextHomepage = {
    ...existingHomepage,
    ...((payload.homepage as Record<string, unknown>) ?? {}),
  };
  if (
    nextHomepage.designVariant !== undefined &&
    nextHomepage.designVariant !== "basic" &&
    nextHomepage.designVariant !== "premium" &&
    nextHomepage.designVariant !== "jewellery"
  ) {
    return {
      status: 400,
      body: { error: "designVariant must be 'basic', 'premium', or 'jewellery'." },
    };
  }
  const nextJewelleryTpl = nextHomepage.jewelleryTemplate as Record<string, unknown> | undefined;
  if (
    nextJewelleryTpl?.styleMode !== undefined &&
    nextJewelleryTpl.styleMode !== "both" &&
    nextJewelleryTpl.styleMode !== "luxury" &&
    nextJewelleryTpl.styleMode !== "fashion"
  ) {
    return {
      status: 400,
      body: { error: "jewelleryTemplate.styleMode must be 'both', 'luxury', or 'fashion'." },
    };
  }

  // Enforce Phase H1 template ownership, version, businessMode and override validation server-side
  // Preserve platform-only Super Admin websiteConfig inside homepageJson without letting Store Owners overwrite it
  const sanitizedHomepage = { ...nextHomepage };
  delete sanitizedHomepage.templateId;
  delete sanitizedHomepage.templateVersion;
  delete sanitizedHomepage.themeId;
  delete sanitizedHomepage.designVariant;
  delete sanitizedHomepage.overrideBindings;
  if ("websiteConfig" in existingHomepage) {
    sanitizedHomepage.websiteConfig = existingHomepage.websiteConfig;
  } else {
    delete sanitizedHomepage.websiteConfig;
  }

  const nextContact = {
    ...existingContact,
    ...((payload.contact as Record<string, unknown>) ?? {}),
  };
  const nextSeo = { ...existingSeo, ...((payload.seo as Record<string, unknown>) ?? {}) };
  const nextPolicies = {
    ...existingPolicies,
    ...((payload.policies as Record<string, unknown>) ?? {}),
  };

  await member.tenantDb.upsertSettings({
    id: existing?.id ?? `tset_${generateSecureToken(10)}`,
    brandJson: JSON.stringify(nextBrand),
    contactJson: JSON.stringify(nextContact),
    homepageJson: JSON.stringify(sanitizedHomepage),
    seoJson: JSON.stringify(nextSeo),
    policiesJson: JSON.stringify(nextPolicies),
  });

  if (options?.bucket) {
    const oldMediaCandidates = [
      existingBrand.logoR2Key,
      existingBrand.logoUrl,
      existingBrand.faviconR2Key,
      existingBrand.faviconUrl,
      existingSeo.ogImageUrl,
      existingHomepage.heroImage,
    ].filter((v): v is string => typeof v === "string" && Boolean(v));
    await cleanupUnreferencedTenantMediaKeys({
      db: guardInput.db,
      bucket: options.bucket,
      tenantId: member.tenant.id,
      candidateKeys: oldMediaCandidates,
    });
  }

  if (typeof nextBrand.businessName === "string" && nextBrand.businessName.trim()) {
    await guardInput.db
      .update(tenants)
      .set({ businessName: nextBrand.businessName.trim() })
      .where(eq(tenants.id, member.tenant.id));
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "settings.customization_updated",
    targetType: "tenant_settings",
    targetId: member.tenant.id,
    host: member.trustedHostname,
  });

  return { status: 200, body: { ok: true } };
}

export async function listAdminStaff(guardInput: AuthGuardInput): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:memberships:manage");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "adminDashboard"
  );
  if (!feature.ok) return feature.res;

  const [staff, tenantPerms] = await Promise.all([
    member.tenantDb.listStoreMemberships(),
    guardInput.db.select().from(permissions).where(eq(permissions.scope, "tenant")),
  ]);

  return {
    status: 200,
    body: {
      ok: true,
      staff: staff.map((s) => ({
        ...s,
        customPermissions: parseJsonSafe<string[] | null>(s.customPermissionsJson, null),
      })),
      availableRoles: Array.from(TENANT_ASSIGNABLE_ROLES),
      availableTenantPermissions: tenantPerms.map((p) => ({
        id: p.id,
        resource: p.resource,
        action: p.action,
        description: p.description,
      })),
    },
  };
}

export async function inviteOrAssignStoreStaff(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:memberships:manage");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "adminDashboard"
  );
  if (!feature.ok) return feature.res;

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const fullName = typeof payload.fullName === "string" ? payload.fullName.trim() : "";
  const roleId = typeof payload.roleId === "string" ? payload.roleId.trim() : "";

  if (!email || !email.includes("@")) {
    return { status: 400, body: { error: "Valid staff email address is required." } };
  }

  // Strictly block platform-scope role assignment (`super_admin`) from tenant endpoints
  if (!TENANT_ASSIGNABLE_ROLES.has(roleId as TenantAssignableRole)) {
    return { status: 403, body: { error: "Requested role cannot be assigned within a store." } };
  }

  // Validate custom manager permissions strictly against tenant-scope registry
  let customPermissionsJson: string | null = null;
  if (roleId === "store_manager" && Array.isArray(payload.customPermissions)) {
    const validTenantPerms = new Set(
      (
        await guardInput.db
          .select({ id: permissions.id })
          .from(permissions)
          .where(eq(permissions.scope, "tenant"))
      ).map((p) => p.id)
    );
    const filtered: string[] = [];
    for (const perm of payload.customPermissions) {
      if (typeof perm !== "string" || !validTenantPerms.has(perm)) {
        return {
          status: 400,
          body: { error: `Invalid or out-of-scope permission: ${String(perm)}` },
        };
      }
      filtered.push(perm);
    }
    customPermissionsJson = JSON.stringify(filtered);
  }

  // Protect last active Store Owner from demotion via POST upsert
  const existingStaff = await member.tenantDb.listStoreMemberships();
  const existingForEmail = existingStaff.find((s) => s.email.toLowerCase() === email);

  if (existingForEmail && existingForEmail.roleId === "store_owner" && roleId !== "store_owner") {
    const activeOwners = await countStoreOwners(guardInput.db, member.tenant.id, true);
    if (activeOwners <= 1) {
      return {
        status: 409,
        body: {
          error: "Cannot demote the last Store Owner for this store.",
          code: "LAST_OWNER_PROTECTED",
        },
      };
    }
  }

  let targetUser = (
    await guardInput.db.select().from(users).where(eq(users.email, email)).limit(1)
  )[0];

  if (!targetUser) {
    const tempPasswordHash = await hashPassword(generateSecureToken(24));
    const userId = `usr_${generateSecureToken(10)}`;
    await guardInput.db.insert(users).values({
      id: userId,
      email,
      passwordHash: tempPasswordHash,
      fullName: fullName || email.split("@")[0],
      isPlatformAdmin: false,
      status: "active",
    });
    targetUser = (await guardInput.db.select().from(users).where(eq(users.id, userId)).limit(1))[0];
  }

  let membershipId = existingForEmail?.membershipId ?? "";
  let createdNewMembership = false;

  if (existingForEmail) {
    await member.tenantDb.upsertStoreMembership({
      id: existingForEmail.membershipId,
      userId: targetUser.id,
      roleId: roleId as TenantAssignableRole,
      customPermissionsJson,
      status: "active",
      invitedByUserId: member.user.id,
    });
  } else {
    membershipId = `mem_${generateSecureToken(10)}`;
    const nowIso = new Date().toISOString();
    // Atomic owner-inclusive staff quota enforcement across active, invited, and suspended memberships
    const insertedChanges = await executeAtomicD1Run(
      guardInput.db,
      `INSERT INTO memberships (
        id, user_id, tenant_id, role_id, custom_permissions_json, status, invited_by_user_id, created_at, updated_at
      )
      SELECT ?, ?, ?, ?, ?, 'active', ?, ?, ?
      WHERE NOT EXISTS (
        SELECT 1 FROM memberships WHERE user_id = ? AND tenant_id = ?
      ) AND (
        SELECT COUNT(*)
        FROM memberships m
        INNER JOIN roles r ON m.role_id = r.id
        WHERE m.tenant_id = ? AND r.scope = 'tenant'
      ) < COALESCE(
        (SELECT p.max_staff_users FROM tenants t INNER JOIN packages p ON t.package_id = p.id WHERE t.id = ?),
        1
      )`,
      [
        membershipId,
        targetUser.id,
        member.tenant.id,
        roleId,
        customPermissionsJson,
        member.user.id,
        nowIso,
        nowIso,
        targetUser.id,
        member.tenant.id,
        member.tenant.id,
        member.tenant.id,
      ]
    );

    if (insertedChanges === 0) {
      // Distinguish concurrent same-user duplicate race vs quota exceeded
      const concurrentExisting = (
        await guardInput.db
          .select({ id: memberships.id })
          .from(memberships)
          .where(
            and(eq(memberships.userId, targetUser.id), eq(memberships.tenantId, member.tenant.id))
          )
          .limit(1)
      )[0];
      if (concurrentExisting) {
        membershipId = concurrentExisting.id;
        await member.tenantDb.updateStoreMembership(membershipId, {
          roleId: roleId as TenantAssignableRole,
          customPermissionsJson,
          status: "active",
        });
      } else {
        const usage = await getTenantResourceUsage({
          db: guardInput.db,
          tenantId: member.tenant.id,
        });
        return {
          status: 403,
          body: {
            error: `Staff limit (${usage.staff.limit ?? 1}) reached for package '${member.tenant.packageId}' (${usage.staff.used} of ${usage.staff.limit ?? 1} used, ${usage.staff.remaining ?? 0} remaining).`,
            code: "STAFF_QUOTA_EXCEEDED",
            usage: usage.staff,
          },
        };
      }
    } else {
      createdNewMembership = true;
    }
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "staff.membership_upserted",
    targetType: "membership",
    targetId: membershipId,
    host: member.trustedHostname,
    metadata: { roleId, invitedEmail: email },
  });

  const usage = await getTenantResourceUsage({
    db: guardInput.db,
    tenantId: member.tenant.id,
  });

  return {
    status: createdNewMembership ? 201 : 200,
    body: { ok: true, membershipId, userId: targetUser.id, roleId, usage: usage.staff },
  };
}

export async function updateStoreStaffMember(
  guardInput: AuthGuardInput,
  membershipId: string,
  payload: Record<string, unknown>
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:memberships:manage");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "adminDashboard"
  );
  if (!feature.ok) return feature.res;

  const existing = await member.tenantDb.getStoreMembershipById(membershipId);
  if (!existing) {
    return { status: 404, body: { error: "Membership not found in this store." } };
  }

  if (existing.id === member.membership.id && payload.status === "suspended") {
    return { status: 400, body: { error: "You cannot suspend your own active membership." } };
  }

  const patch: {
    roleId?: TenantAssignableRole;
    customPermissionsJson?: string | null;
    status?: "active" | "invited" | "suspended";
  } = {};

  if (typeof payload.roleId === "string") {
    if (!TENANT_ASSIGNABLE_ROLES.has(payload.roleId as TenantAssignableRole)) {
      return { status: 403, body: { error: "Role cannot be assigned within a store." } };
    }
    patch.roleId = payload.roleId as TenantAssignableRole;
  }

  if (Array.isArray(payload.customPermissions)) {
    const validTenantPerms = new Set(
      (
        await guardInput.db
          .select({ id: permissions.id })
          .from(permissions)
          .where(eq(permissions.scope, "tenant"))
      ).map((p) => p.id)
    );
    for (const perm of payload.customPermissions) {
      if (typeof perm !== "string" || !validTenantPerms.has(perm)) {
        return {
          status: 400,
          body: { error: `Invalid permission key: ${String(perm)}` },
        };
      }
    }
    patch.customPermissionsJson = JSON.stringify(payload.customPermissions);
  } else if (payload.customPermissions === null) {
    patch.customPermissionsJson = null;
  }

  if (
    payload.status === "active" ||
    payload.status === "invited" ||
    payload.status === "suspended"
  ) {
    patch.status = payload.status;
  }

  // Last Store Owner protection against role demotion or suspension
  if (
    existing.roleId === "store_owner" &&
    ((patch.roleId && patch.roleId !== "store_owner") || patch.status === "suspended")
  ) {
    const activeOwners = await countStoreOwners(guardInput.db, member.tenant.id, true);
    if (activeOwners <= 1) {
      return {
        status: 409,
        body: {
          error: "Cannot suspend or demote the last Store Owner for this store.",
          code: "LAST_OWNER_PROTECTED",
        },
      };
    }
  }

  await member.tenantDb.updateStoreMembership(membershipId, patch);

  if (patch.status === "suspended") {
    await revokeTenantUserSessions(guardInput.db, existing.userId, member.tenant.id);
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "staff.membership_updated",
    targetType: "membership",
    targetId: membershipId,
    host: member.trustedHostname,
  });

  return { status: 200, body: { ok: true, membershipId } };
}

export async function removeStoreStaffMember(
  guardInput: AuthGuardInput,
  membershipId: string
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:memberships:manage");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "adminDashboard"
  );
  if (!feature.ok) return feature.res;

  const existing = await member.tenantDb.getStoreMembershipById(membershipId);
  if (!existing) {
    return { status: 404, body: { error: "Membership not found in this store." } };
  }

  if (existing.id === member.membership.id) {
    return { status: 400, body: { error: "You cannot remove your own active membership." } };
  }

  if (existing.roleId === "store_owner") {
    const ownerCount = await countStoreOwners(guardInput.db, member.tenant.id, false);
    if (ownerCount <= 1) {
      return {
        status: 409,
        body: {
          error: "Cannot remove the last Store Owner from this store.",
          code: "LAST_OWNER_PROTECTED",
        },
      };
    }
  }

  const deletedChanges = await executeAtomicD1Run(
    guardInput.db,
    `DELETE FROM memberships WHERE id = ? AND tenant_id = ?`,
    [membershipId, member.tenant.id]
  );
  if (deletedChanges === 0) {
    return { status: 404, body: { error: "Membership not found in this store." } };
  }

  await revokeTenantUserSessions(guardInput.db, existing.userId, member.tenant.id);

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "staff.membership_removed",
    targetType: "membership",
    targetId: membershipId,
    host: member.trustedHostname,
    metadata: { removedUserId: existing.userId, roleId: existing.roleId },
  });

  const usage = await getTenantResourceUsage({
    db: guardInput.db,
    tenantId: member.tenant.id,
  });

  return {
    status: 200,
    body: {
      ok: true,
      deletedMembershipId: membershipId,
      usage: usage.staff,
    },
  };
}


export async function bulkImportAdminVariants(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:products:write");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const feature = await assertPackageFeature(
    guardInput,
    member.tenant.packageId as PackageType,
    "productManagement"
  );
  if (!feature.ok) return feature.res;

  const rawItems = Array.isArray(payload.items) ? payload.items : [];
  if (rawItems.length === 0) {
    return { status: 400, body: { error: "items array is required." } };
  }
  if (rawItems.length > 100) {
    return { status: 400, body: { error: "Maximum 100 variant rows per batch." } };
  }

  const allProducts = await member.tenantDb.listProducts(false);
  const productByCode = new Map(allProducts.map((p) => [p.code.trim().toUpperCase(), p]));
  const existingInvAll = await member.tenantDb.listInventory();
  const invBySku = new Map(existingInvAll.map((i) => [i.sku.trim().toUpperCase(), i]));

  const results: Array<{ index: number; variantSku: string; ok: boolean; error?: string }> = [];
  let upsertedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < rawItems.length; i++) {
    const rec = rawItems[i] as Record<string, unknown>;
    const productSku = typeof rec.productSku === "string" ? rec.productSku.trim().toUpperCase() : "";
    const variantSku = typeof rec.variantSku === "string" ? rec.variantSku.trim().toUpperCase() : "";
    const colourName = typeof rec.colourName === "string" && rec.colourName.trim() ? rec.colourName.trim() : "Default";
    const rawHex = typeof rec.colourHex === "string" ? rec.colourHex.trim() : "";
    const colourHex = /^#[0-9a-fA-F]{3,8}$/.test(rawHex) ? rawHex.toUpperCase() : resolveColorHexByName(colourName);
    const colourId = slugifyColorId(colourName);
    const size = typeof rec.size === "string" && rec.size.trim() ? rec.size.trim() : "Free Size";
    const qty = Math.round(Number(rec.inventory ?? 0));
    const thresh = Math.max(0, Math.round(Number(rec.lowStockThreshold ?? 5) || 5));
    const priceOverrideInr =
      typeof rec.priceInr === "number" && rec.priceInr > 0 ? Math.round(rec.priceInr) : null;
    const originalPriceOverrideInr =
      typeof rec.originalPriceInr === "number" && rec.originalPriceInr > 0
        ? Math.round(rec.originalPriceInr)
        : null;
    const isActive = rec.isActive !== false;

    const parent = productByCode.get(productSku);
    if (!parent) {
      failedCount++;
      results.push({ index: i, variantSku, ok: false, error: `Parent product "${productSku}" not found.` });
      continue;
    }
    if (!variantSku) {
      failedCount++;
      results.push({ index: i, variantSku, ok: false, error: "variantSku is required." });
      continue;
    }
    if (!Number.isFinite(qty) || qty < 0) {
      failedCount++;
      results.push({ index: i, variantSku, ok: false, error: "Invalid stock quantity." });
      continue;
    }

    const existingInv = invBySku.get(variantSku);
    if (existingInv && existingInv.productId !== parent.id) {
      failedCount++;
      results.push({
        index: i,
        variantSku,
        ok: false,
        error: `SKU "${variantSku}" already belongs to another product.`,
      });
      continue;
    }
    if (existingInv && qty < existingInv.reservedQuantity) {
      failedCount++;
      results.push({
        index: i,
        variantSku,
        ok: false,
        error: `Stock (${qty}) cannot be less than reserved (${existingInv.reservedQuantity}).`,
      });
      continue;
    }

    const rawRefs = Array.isArray(rec.imageReferences) ? rec.imageReferences : [];
    const crossTenant = rawRefs.find(
      (r) => typeof r === "string" && r.startsWith("tenants/") && !assertTenantOwnedR2Key(member.tenant.id, r)
    );
    if (crossTenant) {
      failedCount++;
      results.push({ index: i, variantSku, ok: false, error: "Cross-tenant image reference rejected." });
      continue;
    }

    try {
      if (existingInv) {
        await member.tenantDb.updateInventoryItem(existingInv.id, {
          size,
          colorId: colourId,
          colorName: colourName,
          colorHex: colourHex,
          quantity: qty,
          lowStockThreshold: thresh,
          priceOverrideInr:
            priceOverrideInr !== null && priceOverrideInr !== parent.priceInr
              ? priceOverrideInr
              : null,
          originalPriceOverrideInr:
            originalPriceOverrideInr !== null && originalPriceOverrideInr !== parent.originalPriceInr
              ? originalPriceOverrideInr
              : null,
          isActive,
        });
      } else {
        const newId = `inv_${generateSecureToken(10)}`;
        await member.tenantDb.createInventoryItem({
          id: newId,
          productId: parent.id,
          sku: variantSku,
          size,
          colorId: colourId,
          colorName: colourName,
          colorHex: colourHex,
          quantity: qty,
          reservedQuantity: 0,
          lowStockThreshold: thresh,
          priceOverrideInr:
            priceOverrideInr !== null && priceOverrideInr !== parent.priceInr
              ? priceOverrideInr
              : null,
          originalPriceOverrideInr:
            originalPriceOverrideInr !== null && originalPriceOverrideInr !== parent.originalPriceInr
              ? originalPriceOverrideInr
              : null,
          isActive,
        });
        invBySku.set(variantSku, {
          id: newId,
          tenantId: member.tenant.id,
          productId: parent.id,
          sku: variantSku,
          size,
          colorName: colourName,
          colorId: colourId,
          colorHex: colourHex,
          priceOverrideInr: null,
          originalPriceOverrideInr: null,
          isActive,
          quantity: qty,
          reservedQuantity: 0,
          lowStockThreshold: thresh,
          updatedAt: new Date().toISOString(),
        });
      }

      // Merge colour/size into parent product metadata if missing
      const curColors = normalizeColorEntries(parseJsonSafe(parent.colorsJson, []));
      const curSizes = parseJsonSafe<string[]>(parent.sizesJson, []);
      let patchNeeded = false;
      if (!curColors.some((c) => c.id === colourId || c.name.toLowerCase() === colourName.toLowerCase())) {
        curColors.push({ id: colourId, name: colourName, hex: colourHex });
        patchNeeded = true;
      }
      if (!curSizes.some((s) => s.toLowerCase() === size.toLowerCase())) {
        curSizes.push(size);
        patchNeeded = true;
      }
      if (patchNeeded) {
        await member.tenantDb.updateProduct(parent.id, {
          colorsJson: JSON.stringify(curColors),
          sizesJson: JSON.stringify(curSizes),
        });
        parent.colorsJson = JSON.stringify(curColors);
        parent.sizesJson = JSON.stringify(curSizes);
      }

      // Associate valid colour-wise images without duplicating R2 keys
      if (rawRefs.length > 0) {
        const curImgs = await member.tenantDb.listProductImages(parent.id);
        for (const ref of rawRefs) {
          if (typeof ref !== "string" || !ref.trim()) continue;
          const cleanRef = ref.trim();
          const isR2 = cleanRef.startsWith(`tenants/${member.tenant.id}/`);
          const url = isR2 ? `/api/public/media?key=${encodeURIComponent(cleanRef)}` : cleanRef;
          const r2Key = isR2 ? cleanRef : `external:${variantSku}`;
          const exists = curImgs.some(
            (img) => img.r2Key === r2Key && (img.colorId ?? null) === colourId
          );
          if (!exists) {
            await member.tenantDb.addProductImage({
              id: `pimg_${generateSecureToken(10)}`,
              productId: parent.id,
              r2Key,
              url,
              sortOrder: curImgs.length,
              altText: `${parent.name} - ${colourName}`,
              colorId: colourId,
              colorName: colourName,
              variantSku: null,
              isPrimary: !curImgs.some((img) => img.colorId === colourId && img.isPrimary),
            });
          }
        }
      }

      upsertedCount++;
      results.push({ index: i, variantSku, ok: true });
    } catch (err) {
      failedCount++;
      results.push({
        index: i,
        variantSku,
        ok: false,
        error: err instanceof Error ? err.message : "Database error while upserting variant.",
      });
    }
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "variants.bulk_imported",
    targetType: "product_variant",
    targetId: `${upsertedCount}_upserted`,
    host: member.trustedHostname,
    metadata: { upsertedCount, failedCount },
  });

  return {
    status: 200,
    body: { ok: true, upsertedCount, failedCount, results },
  };
}

// ===========================================================================
// Store Admin — Customer Accounts Directory & Status Management
// Strictly excludes password hashes, session secrets, and reset tokens.
// ===========================================================================

function projectAdminCustomer(row: typeof customers.$inferSelect) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    fullName: row.fullName,
    email: row.email,
    mobile: row.phone ?? "",
    city: row.city ?? "",
    country: row.country ?? "India",
    emailVerified: Boolean(row.emailVerified),
    accountStatus: row.accountStatus === "suspended" ? "suspended" : "active",
    lastLoginAt: row.lastLoginAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt ?? row.createdAt,
  };
}

export async function listAdminCustomers(
  guardInput: AuthGuardInput,
  query: { search?: string; status?: string; page?: string; pageSize?: string }
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:customers:read");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const page = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(query.pageSize ?? "20", 10) || 20));
  const search = (query.search ?? "").trim().toLowerCase();
  const statusFilter = (query.status ?? "").trim().toLowerCase();

  const rows = await guardInput.db
    .select()
    .from(customers)
    .where(eq(customers.tenantId, member.tenant.id));

  const filtered = rows
    .filter((row) => {
      if (statusFilter === "active" || statusFilter === "suspended") {
        if ((row.accountStatus || "active") !== statusFilter) return false;
      }
      if (search) {
        const hay = `${row.fullName} ${row.email} ${row.phone ?? ""}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    })
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize).map(projectAdminCustomer);

  return {
    status: 200,
    body: {
      ok: true,
      items,
      pagination: {
        page: safePage,
        pageSize,
        total,
        totalPages,
      },
    },
  };
}

export async function getAdminCustomerById(
  guardInput: AuthGuardInput,
  customerId: string
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:customers:read");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const rows = await guardInput.db
    .select()
    .from(customers)
    .where(and(eq(customers.id, customerId), eq(customers.tenantId, member.tenant.id)))
    .limit(1);

  if (!rows[0]) {
    return { status: 404, body: { error: "Customer not found.", code: "CUSTOMER_NOT_FOUND" } };
  }

  return {
    status: 200,
    body: { ok: true, customer: projectAdminCustomer(rows[0]) },
  };
}

export async function updateAdminCustomerStatus(
  guardInput: AuthGuardInput,
  customerId: string,
  payload: Record<string, unknown>
): Promise<StoreAdminResult> {
  const member = await requireStoreMember(guardInput, "store:customers:write");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const nextStatus =
    payload.accountStatus === "suspended"
      ? "suspended"
      : payload.accountStatus === "active"
        ? "active"
        : null;
  if (!nextStatus) {
    return {
      status: 400,
      body: {
        error: "accountStatus must be 'active' or 'suspended'.",
        code: "INVALID_STATUS",
      },
    };
  }

  const existing = await guardInput.db
    .select()
    .from(customers)
    .where(and(eq(customers.id, customerId), eq(customers.tenantId, member.tenant.id)))
    .limit(1);

  if (!existing[0]) {
    return { status: 404, body: { error: "Customer not found.", code: "CUSTOMER_NOT_FOUND" } };
  }

  const nowIso = new Date().toISOString();
  await guardInput.db
    .update(customers)
    .set({ accountStatus: nextStatus, updatedAt: nowIso })
    .where(and(eq(customers.id, customerId), eq(customers.tenantId, member.tenant.id)));

  let revokedSessionsCount = 0;
  if (nextStatus === "suspended") {
    const revoked = await guardInput.db
      .update(customerSessions)
      .set({ revokedAt: nowIso })
      .where(
        and(
          eq(customerSessions.tenantId, member.tenant.id),
          eq(customerSessions.customerId, customerId),
          isNull(customerSessions.revokedAt)
        )
      )
      .returning({ id: customerSessions.id });
    revokedSessionsCount = revoked.length;
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: nextStatus === "suspended" ? "customer.suspended" : "customer.activated",
    targetType: "customer",
    targetId: customerId,
    host: member.trustedHostname,
    metadata: { accountStatus: nextStatus, revokedSessionsCount },
  });

  return {
    status: 200,
    body: {
      ok: true,
      customer: projectAdminCustomer({
        ...existing[0],
        accountStatus: nextStatus,
        updatedAt: nowIso,
      }),
      revokedSessionsCount,
    },
  };
}
