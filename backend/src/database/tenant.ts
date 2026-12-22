import { and, asc, desc, eq, gt, inArray, isNull, lt, or } from "drizzle-orm";
import type { AppDatabase } from "./index";
import { runAtomicBatch } from "./adapter";
import { buildCursorPage, decodeKeysetCursor } from "@/lib/db/pagination";
import { measureDbQuery } from "@/lib/db/telemetry";
import {
  categories,
  customers,
  domains,
  inventory,
  memberships,
  orderItems,
  orders,
  packageFeatures,
  packages,
  payments,
  productImages,
  products,
  rolePermissions,
  roles,
  sessions,
  subscriptions,
  tenants,
  tenantSettings,
  users,
  type CategoryRow,
  type CustomerRow,
  type InventoryRow,
  type OrderRow,
  type ProductRow,
  type TenantSettingsRow,
} from "./schema";
import type { FeatureKey, PackageType } from "@/types/platform";
import type { TenantLookupOutcome } from "@/lib/routing/host-classifier";

export type NewCategoryInput = Omit<typeof categories.$inferInsert, "tenantId" | "createdAt">;
export type NewProductInput = Omit<typeof products.$inferInsert, "tenantId" | "createdAt">;
export type NewProductImageInput = Omit<typeof productImages.$inferInsert, "tenantId">;
export type NewCustomerInput = Omit<typeof customers.$inferInsert, "tenantId" | "createdAt">;
export type NewInventoryInput = Omit<typeof inventory.$inferInsert, "tenantId" | "updatedAt">;
export type NewOrderInput = Omit<typeof orders.$inferInsert, "tenantId" | "createdAt">;
export type NewOrderItemInput = Omit<typeof orderItems.$inferInsert, "tenantId">;
export type NewPaymentInput = Omit<typeof payments.$inferInsert, "tenantId" | "createdAt">;

export type SessionHostKind =
  | "platform_admin"
  | "platform_store_admin"
  | "tenant_custom_domain";

export function normalizeHostname(rawHostname: string): string {
  return rawHostname.trim().toLowerCase().split(":")[0];
}

/**
 * Resolves ONLY verified domains bound to active tenants.
 * Unknown, pending, failed, or suspended hostnames strictly return null
 * and never fall back to any other tenant.
 */
export async function resolveTenantByHostname(db: AppDatabase, rawHostname: string) {
  const hostname = normalizeHostname(rawHostname);
  if (!hostname) return null;

  return measureDbQuery("tenant.resolveByHostname", { scope: "platform" }, async () => {
    const rows = await db
      .select({
        domain: domains,
        tenant: tenants,
        pkg: packages,
      })
      .from(domains)
      .innerJoin(tenants, eq(domains.tenantId, tenants.id))
      .innerJoin(packages, eq(tenants.packageId, packages.id))
      .where(
        and(
          eq(domains.hostname, hostname),
          eq(domains.verificationStatus, "verified"),
          eq(tenants.status, "active")
        )
      )
      .limit(1);

    if (rows[0]) return rows[0];

    // Local development only: allow <slug>.localhost to resolve active local tenants
    // by slug without external DNS/SSL verification, while never modifying DB records.
    if (process.env.NODE_ENV === "development" && hostname.endsWith(".localhost")) {
      const localSlug = hostname.slice(0, -".localhost".length);
      if (localSlug && !localSlug.includes(".") && localSlug !== "demo" && localSlug !== "platform") {
        const slugRows = await db
          .select({
            domain: domains,
            tenant: tenants,
            pkg: packages,
          })
          .from(tenants)
          .innerJoin(packages, eq(tenants.packageId, packages.id))
          .leftJoin(domains, eq(domains.tenantId, tenants.id))
          .where(and(eq(tenants.slug, localSlug), eq(tenants.status, "active")))
          .limit(1);
        const match = slugRows[0];
        if (!match) return null;
        return {
          tenant: match.tenant,
          pkg: match.pkg,
          domain: match.domain ?? {
            id: `local_${match.tenant.id}`,
            tenantId: match.tenant.id,
            hostname,
            domainType: "platform_subdomain",
            isPrimary: true,
            verificationStatus: "pending",
            verificationToken: null,
            sslStatus: "pending",
            cloudflareHostnameId: null,
            verifiedAt: null,
            createdAt: match.tenant.createdAt,
          },
        };
      }
    }

    return null;
  });
}

/**
 * Classifies a hostname for request routing without returning PII when a
 * domain is unverified or its tenant is suspended.
 */
export async function lookupTenantDomainOutcome(
  db: AppDatabase,
  rawHostname: string
): Promise<TenantLookupOutcome> {
  const hostname = normalizeHostname(rawHostname);
  if (!hostname) return { status: "unknown" };

  return measureDbQuery("tenant.lookupDomainOutcome", { scope: "platform" }, async () => {
    const rows = await db
      .select({
        verificationStatus: domains.verificationStatus,
        domainHostname: domains.hostname,
        tenantId: tenants.id,
        tenantSlug: tenants.slug,
        tenantPackageId: tenants.packageId,
        tenantStatus: tenants.status,
      })
      .from(domains)
      .innerJoin(tenants, eq(domains.tenantId, tenants.id))
      .where(eq(domains.hostname, hostname))
      .limit(1);

    if (process.env.NODE_ENV === "development" && hostname.endsWith(".localhost")) {
      const localSlug = hostname.slice(0, -".localhost".length);
      if (localSlug && !localSlug.includes(".") && localSlug !== "demo" && localSlug !== "platform") {
        const localRows = await db
          .select({
            tenantId: tenants.id,
            tenantSlug: tenants.slug,
            tenantPackageId: tenants.packageId,
            tenantStatus: tenants.status,
          })
          .from(tenants)
          .where(eq(tenants.slug, localSlug))
          .limit(1);
        const localRow = localRows[0];
        if (!localRow) return { status: "unknown" };
        if (localRow.tenantStatus !== "active") return { status: "suspended" };
        return {
          status: "verified_active",
          tenant: {
            tenantId: localRow.tenantId,
            tenantSlug: localRow.tenantSlug,
            packageId: localRow.tenantPackageId as PackageType,
            hostname,
          },
        };
      }
    }

    const row = rows[0];
    if (!row) return { status: "unknown" };
    if (row.verificationStatus !== "verified") return { status: "unverified" };
    if (row.tenantStatus !== "active") return { status: "suspended" };

    return {
      status: "verified_active",
      tenant: {
        tenantId: row.tenantId,
        tenantSlug: row.tenantSlug,
        packageId: row.tenantPackageId as PackageType,
        hostname: row.domainHostname,
      },
    };
  });
}

/**
 * Reads normalized server-authoritative package feature entitlements from `package_features`.
 */
export async function getPackageEntitlements(
  db: AppDatabase,
  packageId: PackageType
): Promise<ReadonlySet<FeatureKey>> {
  const rows = await measureDbQuery("packages.getEntitlements", { scope: "platform" }, () =>
    db
      .select({ featureKey: packageFeatures.featureKey })
      .from(packageFeatures)
      .where(and(eq(packageFeatures.packageId, packageId), eq(packageFeatures.enabled, true)))
  );

  return new Set(rows.map((r) => r.featureKey as FeatureKey));
}

/**
 * Lists only active store memberships belonging to the authenticated user.
 * Used by /store-admin on the primary platform domain to present the store selector.
 */
export async function resolveUserMemberships(db: AppDatabase, userId: string) {
  return db
    .select({
      membership: memberships,
      tenant: tenants,
      role: roles,
    })
    .from(memberships)
    .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
    .innerJoin(roles, eq(memberships.roleId, roles.id))
    .where(
      and(
        eq(memberships.userId, userId),
        eq(memberships.status, "active"),
        eq(tenants.status, "active"),
        eq(roles.scope, "tenant")
      )
    )
    .orderBy(asc(tenants.businessName));
}

/**
 * Resolves a user's active membership and effective permissions inside a single tenant.
 * Note: Super Admins do not gain implicit tenant membership without an explicit tenant membership,
 * keeping Platform Admin and Customer Store Admin authorization cleanly separated.
 */
export async function resolveTenantMembership(
  db: AppDatabase,
  userId: string,
  tenantId: string
) {
  const rows = await db
    .select({
      membership: memberships,
      role: roles,
      tenant: tenants,
    })
    .from(memberships)
    .innerJoin(roles, eq(memberships.roleId, roles.id))
    .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
    .where(
      and(
        eq(memberships.userId, userId),
        eq(memberships.tenantId, tenantId),
        eq(memberships.status, "active"),
        eq(tenants.status, "active"),
        eq(roles.scope, "tenant")
      )
    )
    .limit(1);

  const match = rows[0];
  if (!match) return null;

  const basePerms = await db
    .select({ permissionId: rolePermissions.permissionId })
    .from(rolePermissions)
    .where(eq(rolePermissions.roleId, match.role.id));

  const effective = new Set(basePerms.map((p) => p.permissionId));

  // Configurable per-membership overrides apply only when the role allows customization
  if (match.role.isConfigurable && match.membership.customPermissionsJson) {
    try {
      const configured = JSON.parse(match.membership.customPermissionsJson) as unknown;
      if (Array.isArray(configured)) {
        effective.clear();
        for (const perm of configured) {
          if (typeof perm === "string" && perm.startsWith("store:")) {
            effective.add(perm);
          }
        }
      }
    } catch {
      // Keep base role defaults if malformed JSON
    }
  }

  return {
    ...match,
    permissions: effective as ReadonlySet<string>,
  };
}

/**
 * Validates that a host-only server session is active, unrevoked, unexpired,
 * and strictly bound to the current request host + host classification.
 */
export async function validateHostScopedSession(
  db: AppDatabase,
  params: {
    tokenHash: string;
    requestHost: string;
    expectedHostKind: SessionHostKind;
    resolvedTenantId?: string | null;
    nowIso?: string;
  }
) {
  const host = normalizeHostname(params.requestHost);
  const nowIso = params.nowIso ?? new Date().toISOString();

  const rows = await db
    .select({
      session: sessions,
      user: users,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.tokenHash, params.tokenHash),
        eq(sessions.host, host),
        eq(sessions.hostKind, params.expectedHostKind),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, nowIso),
        eq(users.status, "active")
      )
    )
    .limit(1);

  const match = rows[0];
  if (!match) return null;

  if (params.expectedHostKind === "platform_admin" && !match.user.isPlatformAdmin) {
    return null;
  }

  if (params.expectedHostKind === "tenant_custom_domain") {
    if (
      !params.resolvedTenantId ||
      match.session.activeTenantId !== params.resolvedTenantId
    ) {
      return null;
    }
    const membership = await resolveTenantMembership(
      db,
      match.user.id,
      params.resolvedTenantId
    );
    if (!membership) return null;
    return { ...match, membership };
  }

  return { ...match, membership: null };
}

/**
 * Tenant-scoped DB repository factory.
 * Unconditionally binds `tenantId` on every SELECT, INSERT, UPDATE, and DELETE
 * so cross-tenant reads or mutations cannot occur even if a caller passes foreign IDs.
 */
export function createTenantDb(db: AppDatabase, tenantId: string) {
  const cleanTenantId = tenantId.trim();
  if (!cleanTenantId) {
    throw new Error("createTenantDb requires a non-empty tenantId.");
  }

  return {
    tenantId: cleanTenantId,

    async getTenantProfile() {
      const rows = await db
        .select()
        .from(tenants)
        .where(eq(tenants.id, cleanTenantId))
        .limit(1);
      return rows[0] ?? null;
    },

    async getSubscription() {
      const rows = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.tenantId, cleanTenantId))
        .limit(1);
      return rows[0] ?? null;
    },

    async getSettings(): Promise<TenantSettingsRow | null> {
      const rows = await db
        .select()
        .from(tenantSettings)
        .where(eq(tenantSettings.tenantId, cleanTenantId))
        .limit(1);
      return rows[0] ?? null;
    },

    async upsertSettings(input: Omit<typeof tenantSettings.$inferInsert, "tenantId" | "updatedAt">) {
      await db
        .insert(tenantSettings)
        .values({ ...input, tenantId: cleanTenantId })
        .onConflictDoUpdate({
          target: tenantSettings.tenantId,
          set: {
            brandJson: input.brandJson,
            contactJson: input.contactJson,
            homepageJson: input.homepageJson,
            seoJson: input.seoJson,
            policiesJson: input.policiesJson,
          },
        });
    },

    // Categories
    async listCategories(activeOnly = false): Promise<CategoryRow[]> {
      return db
        .select()
        .from(categories)
        .where(
          activeOnly
            ? and(eq(categories.tenantId, cleanTenantId), eq(categories.isActive, true))
            : eq(categories.tenantId, cleanTenantId)
        )
        .orderBy(asc(categories.sortOrder), asc(categories.title));
    },

    async getCategoryById(categoryId: string): Promise<CategoryRow | null> {
      const rows = await db
        .select()
        .from(categories)
        .where(and(eq(categories.tenantId, cleanTenantId), eq(categories.id, categoryId)))
        .limit(1);
      return rows[0] ?? null;
    },

    async createCategory(input: NewCategoryInput) {
      await db.insert(categories).values({ ...input, tenantId: cleanTenantId });
    },

    async updateCategory(categoryId: string, patch: Partial<Omit<NewCategoryInput, "id">>) {
      await db
        .update(categories)
        .set(patch)
        .where(and(eq(categories.tenantId, cleanTenantId), eq(categories.id, categoryId)));
    },

    async deleteCategory(categoryId: string) {
      await db
        .delete(categories)
        .where(and(eq(categories.tenantId, cleanTenantId), eq(categories.id, categoryId)));
    },

    // Products
    async listProducts(activeOnly = false): Promise<ProductRow[]> {
      return measureDbQuery("tenant.listProducts", { scope: "tenant", tenantId: cleanTenantId }, () =>
        db
          .select()
          .from(products)
          .where(
            activeOnly
              ? and(eq(products.tenantId, cleanTenantId), eq(products.isActive, true))
              : eq(products.tenantId, cleanTenantId)
          )
          .orderBy(desc(products.createdAt), desc(products.id))
      );
    },

    async listProductsPage(options: {
      activeOnly?: boolean;
      categoryId?: string;
      limit?: number;
      cursor?: string | null;
    } = {}) {
      const limit = Math.min(100, Math.max(1, Math.floor(options.limit ?? 20)));
      const decoded = decodeKeysetCursor(options.cursor);
      const conditions = [eq(products.tenantId, cleanTenantId)];

      if (options.activeOnly) {
        conditions.push(eq(products.isActive, true));
      }
      if (options.categoryId?.trim()) {
        conditions.push(eq(products.categoryId, options.categoryId.trim()));
      }
      if (decoded) {
        const keysetCond = or(
          lt(products.createdAt, decoded.sortValue),
          and(eq(products.createdAt, decoded.sortValue), lt(products.id, decoded.id))
        );
        if (keysetCond) conditions.push(keysetCond);
      }

      const rows = await measureDbQuery(
        "tenant.listProductsPage",
        { scope: "tenant", tenantId: cleanTenantId },
        () =>
          db
            .select()
            .from(products)
            .where(and(...conditions))
            .orderBy(desc(products.createdAt), desc(products.id))
            .limit(limit + 1)
      );

      return buildCursorPage(rows, limit, (p) => ({
        sortValue: p.createdAt,
        id: p.id,
      }));
    },

    async getProductById(productId: string): Promise<ProductRow | null> {
      const rows = await db
        .select()
        .from(products)
        .where(and(eq(products.tenantId, cleanTenantId), eq(products.id, productId)))
        .limit(1);
      return rows[0] ?? null;
    },

    async getProductBySlug(slug: string): Promise<ProductRow | null> {
      const rows = await db
        .select()
        .from(products)
        .where(and(eq(products.tenantId, cleanTenantId), eq(products.slug, slug)))
        .limit(1);
      return rows[0] ?? null;
    },

    async createProduct(input: NewProductInput) {
      await db.insert(products).values({ ...input, tenantId: cleanTenantId });
    },

    async updateProduct(productId: string, patch: Partial<Omit<NewProductInput, "id">>) {
      await db
        .update(products)
        .set(patch)
        .where(and(eq(products.tenantId, cleanTenantId), eq(products.id, productId)));
    },

    async deleteProduct(productId: string) {
      await db
        .delete(products)
        .where(and(eq(products.tenantId, cleanTenantId), eq(products.id, productId)));
    },

    async listProductImages(productId: string) {
      return db
        .select()
        .from(productImages)
        .where(and(eq(productImages.tenantId, cleanTenantId), eq(productImages.productId, productId)))
        .orderBy(asc(productImages.sortOrder));
    },

    async listAllProductImages() {
      return db
        .select()
        .from(productImages)
        .where(eq(productImages.tenantId, cleanTenantId))
        .orderBy(asc(productImages.sortOrder));
    },

    async listProductImagesByProductIds(productIds: string[]) {
      if (productIds.length === 0) return [];
      return db
        .select()
        .from(productImages)
        .where(
          and(
            eq(productImages.tenantId, cleanTenantId),
            inArray(productImages.productId, productIds)
          )
        )
        .orderBy(asc(productImages.sortOrder));
    },

    async getProductImageById(imageId: string) {
      const rows = await db
        .select()
        .from(productImages)
        .where(and(eq(productImages.tenantId, cleanTenantId), eq(productImages.id, imageId)))
        .limit(1);
      return rows[0] ?? null;
    },

    async addProductImage(input: NewProductImageInput) {
      await db.insert(productImages).values({ ...input, tenantId: cleanTenantId });
    },

    async deleteProductImage(imageId: string) {
      await db
        .delete(productImages)
        .where(and(eq(productImages.tenantId, cleanTenantId), eq(productImages.id, imageId)));
    },

    async deleteProductImageByR2Key(r2Key: string) {
      await db
        .delete(productImages)
        .where(and(eq(productImages.tenantId, cleanTenantId), eq(productImages.r2Key, r2Key)));
    },

    async replaceProductImages(productId: string, images: Array<Omit<NewProductImageInput, "productId">>) {
      const delQuery = db
        .delete(productImages)
        .where(and(eq(productImages.tenantId, cleanTenantId), eq(productImages.productId, productId)));

      if (images.length === 0) {
        await delQuery;
        return;
      }

      const insQuery = db.insert(productImages).values(
        images.map((img) => ({
          ...img,
          productId,
          tenantId: cleanTenantId,
        }))
      );

      await runAtomicBatch(db, [() => delQuery, () => insQuery], [delQuery, insQuery]);
    },

    // Inventory
    async listInventory(productId?: string): Promise<InventoryRow[]> {
      return db
        .select()
        .from(inventory)
        .where(
          productId
            ? and(eq(inventory.tenantId, cleanTenantId), eq(inventory.productId, productId))
            : eq(inventory.tenantId, cleanTenantId)
        );
    },

    async listInventoryByProductIds(productIds: string[]): Promise<InventoryRow[]> {
      if (productIds.length === 0) return [];
      return db
        .select()
        .from(inventory)
        .where(
          and(eq(inventory.tenantId, cleanTenantId), inArray(inventory.productId, productIds))
        );
    },

    async createInventoryItem(input: NewInventoryInput) {
      await db.insert(inventory).values({ ...input, tenantId: cleanTenantId });
    },

    async updateInventoryQuantity(inventoryId: string, quantity: number) {
      await db
        .update(inventory)
        .set({ quantity: Math.max(0, quantity) })
        .where(and(eq(inventory.tenantId, cleanTenantId), eq(inventory.id, inventoryId)));
    },

    async updateInventoryItem(
      inventoryId: string,
      patch: Partial<
        Pick<
          InventoryRow,
          | "sku"
          | "size"
          | "colorId"
          | "colorName"
          | "colorHex"
          | "priceOverrideInr"
          | "originalPriceOverrideInr"
          | "isActive"
          | "quantity"
          | "lowStockThreshold"
        >
      >
    ) {
      await db
        .update(inventory)
        .set({
          ...patch,
          ...(patch.quantity !== undefined ? { quantity: Math.max(0, patch.quantity) } : {}),
        })
        .where(and(eq(inventory.tenantId, cleanTenantId), eq(inventory.id, inventoryId)));
    },

    async deleteInventoryItem(inventoryId: string) {
      await db
        .delete(inventory)
        .where(and(eq(inventory.tenantId, cleanTenantId), eq(inventory.id, inventoryId)));
    },

    // Store Staff & Memberships (excludes passwordHash & mfaSecretEncrypted)
    async listStoreMemberships() {
      return db
        .select({
          membershipId: memberships.id,
          userId: users.id,
          email: users.email,
          fullName: users.fullName,
          roleId: roles.id,
          roleName: roles.name,
          isConfigurable: roles.isConfigurable,
          customPermissionsJson: memberships.customPermissionsJson,
          status: memberships.status,
          createdAt: memberships.createdAt,
        })
        .from(memberships)
        .innerJoin(users, eq(memberships.userId, users.id))
        .innerJoin(roles, eq(memberships.roleId, roles.id))
        .where(and(eq(memberships.tenantId, cleanTenantId), eq(roles.scope, "tenant")))
        .orderBy(asc(users.fullName));
    },

    async getStoreMembershipById(membershipId: string) {
      const rows = await db
        .select()
        .from(memberships)
        .where(and(eq(memberships.tenantId, cleanTenantId), eq(memberships.id, membershipId)))
        .limit(1);
      return rows[0] ?? null;
    },

    async upsertStoreMembership(input: {
      id: string;
      userId: string;
      roleId: "store_owner" | "store_manager" | "product_manager" | "order_manager";
      customPermissionsJson?: string | null;
      status?: "active" | "invited" | "suspended";
      invitedByUserId?: string | null;
    }) {
      await db
        .insert(memberships)
        .values({
          id: input.id,
          userId: input.userId,
          tenantId: cleanTenantId,
          roleId: input.roleId,
          customPermissionsJson: input.customPermissionsJson ?? null,
          status: input.status ?? "active",
          invitedByUserId: input.invitedByUserId ?? null,
        })
        .onConflictDoUpdate({
          target: [memberships.userId, memberships.tenantId],
          set: {
            roleId: input.roleId,
            customPermissionsJson: input.customPermissionsJson ?? null,
            status: input.status ?? "active",
          },
        });
    },

    async updateStoreMembership(
      membershipId: string,
      patch: {
        roleId?: "store_owner" | "store_manager" | "product_manager" | "order_manager";
        customPermissionsJson?: string | null;
        status?: "active" | "invited" | "suspended";
      }
    ) {
      await db
        .update(memberships)
        .set(patch)
        .where(and(eq(memberships.tenantId, cleanTenantId), eq(memberships.id, membershipId)));
    },

    // Customers
    async listCustomers(): Promise<CustomerRow[]> {
      return db
        .select()
        .from(customers)
        .where(eq(customers.tenantId, cleanTenantId))
        .orderBy(desc(customers.createdAt));
    },

    async createCustomer(input: NewCustomerInput) {
      await db.insert(customers).values({ ...input, tenantId: cleanTenantId });
    },

    // Orders & Order Items
    async listOrders(): Promise<OrderRow[]> {
      return db
        .select()
        .from(orders)
        .where(eq(orders.tenantId, cleanTenantId))
        .orderBy(desc(orders.createdAt), desc(orders.id));
    },

    async listOrdersPage(options: {
      status?: string;
      limit?: number;
      cursor?: string | null;
    } = {}) {
      const limit = Math.min(100, Math.max(1, Math.floor(options.limit ?? 20)));
      const decoded = decodeKeysetCursor(options.cursor);
      const conditions = [eq(orders.tenantId, cleanTenantId)];

      if (options.status?.trim()) {
        conditions.push(eq(orders.status, options.status.trim()));
      }
      if (decoded) {
        const keysetCond = or(
          lt(orders.createdAt, decoded.sortValue),
          and(eq(orders.createdAt, decoded.sortValue), lt(orders.id, decoded.id))
        );
        if (keysetCond) conditions.push(keysetCond);
      }

      const rows = await measureDbQuery(
        "tenant.listOrdersPage",
        { scope: "tenant", tenantId: cleanTenantId },
        () =>
          db
            .select()
            .from(orders)
            .where(and(...conditions))
            .orderBy(desc(orders.createdAt), desc(orders.id))
            .limit(limit + 1)
      );

      return buildCursorPage(rows, limit, (o) => ({
        sortValue: o.createdAt,
        id: o.id,
      }));
    },

    async getOrderById(orderId: string) {
      const rows = await db
        .select()
        .from(orders)
        .where(and(eq(orders.tenantId, cleanTenantId), eq(orders.id, orderId)))
        .limit(1);
      if (!rows[0]) return null;
      const items = await db
        .select()
        .from(orderItems)
        .where(and(eq(orderItems.tenantId, cleanTenantId), eq(orderItems.orderId, orderId)));
      return { order: rows[0], items };
    },

    async createOrder(order: NewOrderInput, items: NewOrderItemInput[]) {
      const orderQuery = db.insert(orders).values({ ...order, tenantId: cleanTenantId });
      if (items.length === 0) {
        await orderQuery;
        return;
      }

      const itemsQuery = db.insert(orderItems).values(
        items.map((item) => ({ ...item, tenantId: cleanTenantId }))
      );
      await runAtomicBatch(db, [() => orderQuery, () => itemsQuery], [orderQuery, itemsQuery]);
    },

    async updateOrderStatus(orderId: string, status: string) {
      await db
        .update(orders)
        .set({ status })
        .where(and(eq(orders.tenantId, cleanTenantId), eq(orders.id, orderId)));
    },

    // Payments
    async recordPayment(input: NewPaymentInput) {
      await db.insert(payments).values({ ...input, tenantId: cleanTenantId });
    },

    async listPayments() {
      return db
        .select()
        .from(payments)
        .where(eq(payments.tenantId, cleanTenantId))
        .orderBy(desc(payments.createdAt));
    },
  };
}
