import { eq } from "drizzle-orm";
import { permissions, tenants, users } from "@/db/schema";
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
import { assertTenantOwnedR2Key } from "@/lib/media/r2";
import { classifyHostAndRoute } from "@/lib/routing/host-classifier";
import { buildStaticFallbackStorefront } from "@/lib/storefront/tenant-data";
import { getPackageFeatures } from "@/config/features.config";
import {
  applyBusinessModeToEntitlements,
  deriveBusinessModeFromEntitlements,
  VALID_BUSINESS_MODES,
  validateTenantTemplateAssignment,
} from "@/lib/templates/metadata";
import type { BusinessMode } from "@/lib/templates/contracts";
import type { FeatureKey, PackageType } from "@/types/platform";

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
  guardInput: AuthGuardInput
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
  const [{ entitlements, businessMode }, stores, products, categories, inventoryItems, orders] =
    await Promise.all([
      getEffectiveTenantEntitlements(guardInput.db, memberCheck.tenant, memberCheck.tenantDb),
      memberCheck.accessMode === "platform_store_admin"
        ? resolveUserMemberships(guardInput.db, memberCheck.user.id)
        : Promise.resolve([]),
      memberCheck.tenantDb.listProducts(false),
      memberCheck.tenantDb.listCategories(false),
      memberCheck.tenantDb.listInventory(),
      memberCheck.tenantDb.listOrders(),
    ]);

  return {
    status: 200,
    body: {
      ok: true,
      authenticated: true,
      needsStoreSelection: false,
      accessMode: memberCheck.accessMode,
      trustedHostname: memberCheck.trustedHostname,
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
      },
      role: {
        id: memberCheck.role.id,
        name: memberCheck.role.name,
        isConfigurable: memberCheck.role.isConfigurable,
      },
      permissions: Array.from(memberCheck.permissions),
      enabledFeatures: Array.from(entitlements),
      stores: stores.map((s) => ({
        tenantId: s.tenant.id,
        slug: s.tenant.slug,
        businessName: s.tenant.businessName,
        packageId: s.tenant.packageId,
        roleId: s.role.id,
      })),
      summary: {
        productCount: products.length,
        activeProductCount: products.filter((p) => p.isActive).length,
        categoryCount: categories.length,
        lowStockCount: inventoryItems.filter(
          (i) => i.quantity > 0 && i.quantity <= i.lowStockThreshold
        ).length,
        outOfStockCount: inventoryItems.filter((i) => i.quantity === 0).length,
        orderCount: orders.length,
      },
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
  const [pagedImages, pagedInventory] = await Promise.all([
    member.tenantDb.listProductImagesByProductIds(pagedIds),
    member.tenantDb.listInventoryByProductIds(pagedIds),
  ]);

  const imagesByProd = new Map<string, typeof pagedImages>();
  for (const img of pagedImages) {
    const arr = imagesByProd.get(img.productId) ?? [];
    arr.push(img);
    imagesByProd.set(img.productId, arr);
  }
  const stockByProd = new Map<string, number>();
  for (const inv of pagedInventory) {
    stockByProd.set(inv.productId, (stockByProd.get(inv.productId) ?? 0) + inv.quantity);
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
        colors: parseJsonSafe(p.colorsJson, []),
        sizes: parseJsonSafe(p.sizesJson, []),
        craftDetails: parseJsonSafe(p.craftDetailsJson, []),
        images: imagesByProd.get(p.id) ?? [],
        totalStock: stockByProd.get(p.id) ?? 0,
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
      images: Array<{ id: string; r2Key: string; url: string; sortOrder: number; altText: string }>;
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
  }> = [];

  for (let i = 0; i < rawImages.length; i++) {
    const item = rawImages[i] as { r2Key?: unknown; url?: unknown; altText?: unknown };
    const r2Key = typeof item?.r2Key === "string" ? item.r2Key.trim() : "";
    const url = typeof item?.url === "string" ? item.url.trim() : "";
    if (!url) continue;

    if (r2Key && !r2Key.startsWith("external:") && !assertTenantOwnedR2Key(tenantId, r2Key)) {
      return {
        ok: false,
        res: {
          status: 403,
          body: { error: "Cross-tenant product image key rejected." },
        },
      };
    }

    validImages.push({
      id: `pimg_${generateSecureToken(10)}`,
      r2Key: r2Key || `external:${i}`,
      url,
      sortOrder: i,
      altText: typeof item.altText === "string" ? item.altText.trim() : fallbackAlt,
    });
  }

  return { ok: true, images: validImages };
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

  const pkgProfile = await member.tenantDb.getTenantProfile();
  const pkgRows = await guardInput.db
    .select()
    .from((await import("@/db/schema")).packages)
    .where(eq((await import("@/db/schema")).packages.id, pkgProfile?.packageId ?? member.tenant.packageId))
    .limit(1);
  const maxProducts = pkgRows[0]?.maxProducts;
  if (maxProducts !== null && maxProducts !== undefined) {
    const existingCount = (await member.tenantDb.listProducts(false)).length;
    if (existingCount >= maxProducts) {
      return {
        status: 403,
        body: {
          error: `Product limit (${maxProducts}) reached for package '${member.tenant.packageId}'.`,
          code: "PACKAGE_QUOTA_EXCEEDED",
        },
      };
    }
  }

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

  const colors = Array.isArray(payload.colors) ? payload.colors : [];
  const sizes = Array.isArray(payload.sizes) ? payload.sizes : ["Free Size"];
  const craftDetails = Array.isArray(payload.craftDetails) ? payload.craftDetails : [];

  const productId = `prod_${generateSecureToken(10)}`;
  const initialStock = Math.max(0, Math.round(Number(payload.initialStock ?? 0) || 0));

  try {
    await member.tenantDb.createProduct({
      id: productId,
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

  if (imageCheck.images.length > 0) {
    await member.tenantDb.replaceProductImages(productId, imageCheck.images);
  }

  // Create default SKU inventory entry
  await member.tenantDb.createInventoryItem({
    id: `inv_${generateSecureToken(10)}`,
    productId,
    sku: code,
    size: typeof sizes[0] === "string" ? sizes[0] : "Free Size",
    colorName:
      typeof (colors[0] as { name?: unknown } | undefined)?.name === "string"
        ? String((colors[0] as { name: string }).name)
        : "Default",
    quantity: initialStock,
    reservedQuantity: 0,
    lowStockThreshold: 5,
  });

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

export async function updateAdminProduct(
  guardInput: AuthGuardInput,
  productId: string,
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
  if (Array.isArray(payload.colors)) patch.colorsJson = JSON.stringify(payload.colors);
  if (Array.isArray(payload.sizes)) patch.sizesJson = JSON.stringify(payload.sizes);
  if (Array.isArray(payload.craftDetails)) {
    patch.craftDetailsJson = JSON.stringify(payload.craftDetails);
  }
  if (typeof payload.isActive === "boolean") patch.isActive = payload.isActive;
  if (typeof payload.isNewArrival === "boolean") patch.isNewArrival = payload.isNewArrival;
  if (typeof payload.isBestSeller === "boolean") patch.isBestSeller = payload.isBestSeller;
  if (typeof payload.isTrending === "boolean") patch.isTrending = payload.isTrending;

  const imageCheck = Array.isArray(payload.images)
    ? validateProductImagesForTenant(member.tenant.id, existing.name, payload.images)
    : null;
  if (imageCheck && !imageCheck.ok) return imageCheck.res;

  if (Object.keys(patch).length > 0) {
    await member.tenantDb.updateProduct(productId, patch);
  }

  if (imageCheck && imageCheck.ok) {
    await member.tenantDb.replaceProductImages(productId, imageCheck.images);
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
  productId: string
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

  await member.tenantDb.deleteProduct(productId);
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
  const imageUrl =
    typeof payload.imageUrl === "string" && payload.imageUrl.trim()
      ? payload.imageUrl.trim()
      : "/images/categories/cat-lehengas.jpg";

  if (!title || !slug) {
    return { status: 400, body: { error: "Category title and slug are required." } };
  }

  const id = `cat_${generateSecureToken(10)}`;
  try {
    await member.tenantDb.createCategory({
      id,
      slug,
      title,
      subtitle: typeof payload.subtitle === "string" ? payload.subtitle.trim() : "",
      imageUrl,
      gridSpan:
        payload.gridSpan === "tall" || payload.gridSpan === "wide"
          ? payload.gridSpan
          : "standard",
      sortOrder: typeof payload.sortOrder === "number" ? payload.sortOrder : 0,
      isActive: payload.isActive !== false,
    });
  } catch {
    return { status: 409, body: { error: "Category slug already exists in this store." } };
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

  const existing = await member.tenantDb.getCategoryById(categoryId);
  if (!existing) {
    return { status: 404, body: { error: "Category not found in this store." } };
  }

  const patch: Record<string, unknown> = {};
  if (typeof payload.title === "string" && payload.title.trim()) patch.title = payload.title.trim();
  if (typeof payload.slug === "string" && payload.slug.trim()) patch.slug = slugify(payload.slug);
  if (typeof payload.subtitle === "string") patch.subtitle = payload.subtitle.trim();
  if (typeof payload.imageUrl === "string" && payload.imageUrl.trim()) {
    patch.imageUrl = payload.imageUrl.trim();
  }
  if (typeof payload.isActive === "boolean") patch.isActive = payload.isActive;
  if (typeof payload.sortOrder === "number") patch.sortOrder = payload.sortOrder;

  if (Object.keys(patch).length > 0) {
    await member.tenantDb.updateCategory(categoryId, patch);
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
  categoryId: string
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
  const quantity = Math.max(0, Math.round(Number(payload.quantity)));

  if (!Number.isFinite(quantity)) {
    return { status: 400, body: { error: "Valid non-negative quantity is required." } };
  }

  if (inventoryId) {
    const existing = (await member.tenantDb.listInventory()).find((i) => i.id === inventoryId);
    if (!existing) {
      return { status: 404, body: { error: "Inventory SKU not found in this store." } };
    }
    await member.tenantDb.updateInventoryItem(inventoryId, {
      quantity,
      ...(typeof payload.lowStockThreshold === "number"
        ? { lowStockThreshold: Math.max(0, Math.round(payload.lowStockThreshold)) }
        : {}),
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
  const defaults = buildStaticFallbackStorefront("production").brand;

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
          ...parseJsonSafe<Record<string, unknown>>(settingsRow?.homepageJson, {}),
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
  payload: Record<string, unknown>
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
  const pkgType = (
    member.tenant.packageId === "basic" ||
    member.tenant.packageId === "premium" ||
    member.tenant.packageId === "advanced"
      ? member.tenant.packageId
      : "basic"
  ) as PackageType;
  const tplValidation = validateTenantTemplateAssignment({
    tenantId: member.tenant.id,
    industryType: member.tenant.industryType,
    packageType: pkgType,
    entitledFeatures: getPackageFeatures(pkgType),
    designVariant:
      typeof nextHomepage.designVariant === "string" ? nextHomepage.designVariant : undefined,
    templateId: typeof nextHomepage.templateId === "string" ? nextHomepage.templateId : undefined,
    templateVersion:
      typeof nextHomepage.templateVersion === "string" ? nextHomepage.templateVersion : undefined,
    themeId: typeof nextHomepage.themeId === "string" ? nextHomepage.themeId : undefined,
    businessMode:
      typeof nextHomepage.businessMode === "string" ? nextHomepage.businessMode : undefined,
    defaultLocale:
      typeof nextHomepage.defaultLocale === "string" ? nextHomepage.defaultLocale : undefined,
    supportedLocales: Array.isArray(nextHomepage.supportedLocales)
      ? (nextHomepage.supportedLocales.filter((x) => typeof x === "string") as string[])
      : undefined,
    overrideBindings:
      nextHomepage.overrideBindings && typeof nextHomepage.overrideBindings === "object"
        ? (nextHomepage.overrideBindings as Record<string, string>)
        : undefined,
  });
  if (!tplValidation.ok) {
    return {
      status: 403,
      body: { error: tplValidation.errors.join(" "), code: "TEMPLATE_ASSIGNMENT_FORBIDDEN" },
    };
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
    homepageJson: JSON.stringify(nextHomepage),
    seoJson: JSON.stringify(nextSeo),
    policiesJson: JSON.stringify(nextPolicies),
    overrideBindingsJson:
      nextHomepage.overrideBindings && typeof nextHomepage.overrideBindings === "object"
        ? JSON.stringify(nextHomepage.overrideBindings)
        : existing?.overrideBindingsJson ?? "{}",
  });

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

  // Enforce package max_staff_users quota on new memberships
  const existingStaff = await member.tenantDb.listStoreMemberships();
  const existingForEmail = existingStaff.find((s) => s.email.toLowerCase() === email);

  if (!existingForEmail) {
    const { packages } = await import("@/db/schema");
    const pkgRow = (
      await guardInput.db
        .select()
        .from(packages)
        .where(eq(packages.id, member.tenant.packageId))
        .limit(1)
    )[0];
    const maxStaff = pkgRow?.maxStaffUsers ?? 1;
    if (existingStaff.length >= maxStaff) {
      return {
        status: 403,
        body: {
          error: `Staff limit (${maxStaff}) reached for package '${member.tenant.packageId}'.`,
          code: "STAFF_QUOTA_EXCEEDED",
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

  const membershipId = existingForEmail?.membershipId ?? `mem_${generateSecureToken(10)}`;
  await member.tenantDb.upsertStoreMembership({
    id: membershipId,
    userId: targetUser.id,
    roleId: roleId as TenantAssignableRole,
    customPermissionsJson,
    status: "active",
    invitedByUserId: member.user.id,
  });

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

  return {
    status: existingForEmail ? 200 : 201,
    body: { ok: true, membershipId, userId: targetUser.id, roleId },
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

  await member.tenantDb.updateStoreMembership(membershipId, patch);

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
