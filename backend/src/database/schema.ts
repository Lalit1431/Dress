import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const nowIso = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

/**
 * 1. packages — Platform subscription tiers (basic, premium, advanced)
 */
export const packages = sqliteTable("packages", {
  id: text("id").primaryKey(), // "basic" | "premium" | "advanced"
  name: text("name").notNull(),
  badge: text("badge").notNull(),
  oneTimePriceInr: integer("one_time_price_inr").notNull(),
  monthlyPriceInr: integer("monthly_price_inr").notNull(),
  maxProducts: integer("max_products"),
  maxStaffUsers: integer("max_staff_users").notNull().default(1),
  storageLimitMb: integer("storage_limit_mb").notNull().default(500),
  freeHostingMonths: integer("free_hosting_months").notNull().default(3),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  updatedAt: text("updated_at").notNull().default(nowIso),
});

/**
 * 2. package_features — Normalized server-authoritative feature entitlements per package
 */
export const packageFeatures = sqliteTable(
  "package_features",
  {
    id: text("id").primaryKey(),
    packageId: text("package_id")
      .notNull()
      .references(() => packages.id, { onDelete: "cascade" }),
    featureKey: text("feature_key").notNull(),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_package_features_pair").on(t.packageId, t.featureKey),
    index("idx_package_features_pkg_enabled").on(t.packageId, t.enabled),
  ]
);

/**
 * 3. tenants — Storefront / client accounts
 */
export const tenants = sqliteTable(
  "tenants",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    businessName: text("business_name").notNull(),
    industryType: text("industry_type").notNull().default("clothing"),
    packageId: text("package_id")
      .notNull()
      .references(() => packages.id),
    status: text("status").notNull().default("active"), // active | suspended | onboarding | archived
    templateId: text("template_id"),
    templateVersion: text("template_version"),
    themeId: text("theme_id"),
    businessMode: text("business_mode"), // nullable: unset derives from existing config + entitlements
    defaultLocale: text("default_locale").notNull().default("en"),
    supportedLocalesJson: text("supported_locales_json").notNull().default('["en"]'),
    devStatus: text("dev_status").notNull().default("live"),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_tenants_slug").on(t.slug),
    index("idx_tenants_status").on(t.status),
    index("idx_tenants_package").on(t.packageId),
    index("idx_tenants_status_updated").on(t.status, t.updatedAt),
    index("idx_tenants_industry_status").on(t.industryType, t.status),
  ]
);

/**
 * 4. domains — Verified hostnames & custom domains mapped to tenants
 * Unverified domains (verification_status != 'verified') must never resolve live traffic.
 */
export const domains = sqliteTable(
  "domains",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    hostname: text("hostname").notNull(),
    domainType: text("domain_type").notNull().default("custom_domain"), // platform_subdomain | custom_domain
    isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(false),
    verificationStatus: text("verification_status").notNull().default("pending"), // pending | verified | failed
    verificationToken: text("verification_token"),
    sslStatus: text("ssl_status").notNull().default("pending"), // pending | active | error
    cloudflareHostnameId: text("cloudflare_hostname_id"),
    verifiedAt: text("verified_at"),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_domains_hostname").on(t.hostname),
    index("idx_domains_hostname_verified").on(t.hostname, t.verificationStatus),
    index("idx_domains_tenant").on(t.tenantId),
  ]
);

/**
 * 5. users — Single shared global user table across platform admin & all stores.
 * One user may belong to multiple stores via memberships.
 * isPlatformAdmin is strictly isolated from tenant memberships.
 */
export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull().default(""),
    isPlatformAdmin: integer("is_platform_admin", { mode: "boolean" }).notNull().default(false),
    mfaEnabled: integer("mfa_enabled", { mode: "boolean" }).notNull().default(false),
    mfaSecretEncrypted: text("mfa_secret_encrypted"),
    status: text("status").notNull().default("active"), // active | disabled | locked
    lastLoginAt: text("last_login_at"),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_users_email").on(t.email),
    index("idx_users_platform_admin").on(t.isPlatformAdmin, t.status),
  ]
);

/**
 * 6. roles — Platform and tenant RBAC roles
 * Tenant roles: store_owner | store_manager | product_manager | order_manager
 * Platform role: super_admin (strictly separated on primary platform domain /admin)
 */
export const roles = sqliteTable("roles", {
  id: text("id").primaryKey(), // super_admin | store_owner | store_manager | product_manager | order_manager
  scope: text("scope").notNull(), // platform | tenant
  name: text("name").notNull(),
  description: text("description").notNull(),
  isConfigurable: integer("is_configurable", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull().default(nowIso),
});

/**
 * 7. permissions — Normalized platform and tenant permission keys
 */
export const permissions = sqliteTable(
  "permissions",
  {
    id: text("id").primaryKey(), // e.g. "store:products:write", "platform:tenants:write"
    scope: text("scope").notNull(), // platform | tenant
    resource: text("resource").notNull(),
    action: text("action").notNull(),
    description: text("description").notNull(),
  },
  (t) => [index("idx_permissions_scope").on(t.scope, t.resource)]
);

/**
 * 8. role_permissions — Normalized role-to-permission assignments
 */
export const rolePermissions = sqliteTable(
  "role_permissions",
  {
    id: text("id").primaryKey(),
    roleId: text("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: text("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
  },
  (t) => [
    uniqueIndex("uq_role_permissions_pair").on(t.roleId, t.permissionId),
    index("idx_role_permissions_role").on(t.roleId),
  ]
);

/**
 * 9. memberships — Multi-store user-to-tenant membership with per-store role & configurable overrides
 */
export const memberships = sqliteTable(
  "memberships",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    roleId: text("role_id")
      .notNull()
      .references(() => roles.id),
    customPermissionsJson: text("custom_permissions_json"), // Optional per-membership override JSON array for store_manager
    status: text("status").notNull().default("active"), // active | invited | suspended
    invitedByUserId: text("invited_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_memberships_user_tenant").on(t.userId, t.tenantId),
    index("idx_memberships_tenant_status").on(t.tenantId, t.status),
    index("idx_memberships_user_status").on(t.userId, t.status),
  ]
);

/**
 * 10. sessions — Host-bound server-side sessions supporting revocation, CSRF & Super Admin MFA.
 * Sessions never bridge across distinct hostnames (host-only cookies + strict host check).
 */
export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    host: text("host").notNull(), // Normalized hostname that issued the host-only session cookie
    hostKind: text("host_kind").notNull(), // platform_admin | platform_store_admin | tenant_custom_domain
    activeTenantId: text("active_tenant_id").references(() => tenants.id, {
      onDelete: "set null",
    }),
    csrfTokenHash: text("csrf_token_hash").notNull(),
    ipHash: text("ip_hash"),
    userAgent: text("user_agent"),
    mfaVerified: integer("mfa_verified", { mode: "boolean" }).notNull().default(false),
    expiresAt: text("expires_at").notNull(),
    revokedAt: text("revoked_at"),
    lastSeenAt: text("last_seen_at").notNull().default(nowIso),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_sessions_token_hash").on(t.tokenHash),
    index("idx_sessions_user_active").on(t.userId, t.revokedAt, t.expiresAt),
    index("idx_sessions_host_kind").on(t.host, t.hostKind),
  ]
);

/**
 * 11. password_reset_tokens — Single-use hashed password reset tokens
 */
export const passwordResetTokens = sqliteTable(
  "password_reset_tokens",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: text("expires_at").notNull(),
    usedAt: text("used_at"),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_password_reset_token_hash").on(t.tokenHash),
    index("idx_password_reset_user").on(t.userId),
  ]
);

/**
 * 12. platform_settings — Central SaaS configuration managed by Super Admin (/admin on primary domain)
 */
export const platformSettings = sqliteTable("platform_settings", {
  id: text("id").primaryKey(), // "default"
  primaryDomain: text("primary_domain").notNull(),
  demoDomain: text("demo_domain").notNull(),
  brandName: text("brand_name").notNull(),
  supportEmail: text("support_email").notNull(),
  supportWhatsapp: text("support_whatsapp").notNull(),
  preferredPaymentGateway: text("preferred_payment_gateway").notNull().default("razorpay"),
  mfaRequiredForSuperAdmin: integer("mfa_required_for_super_admin", { mode: "boolean" })
    .notNull()
    .default(true),
  updatedByUserId: text("updated_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: text("updated_at").notNull().default(nowIso),
});

/**
 * 13. audit_logs — Platform and tenant security & admin activity log
 */
export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    actorUserId: text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    tenantId: text("tenant_id").references(() => tenants.id, { onDelete: "set null" }), // NULL only for platform-scope events
    scope: text("scope").notNull(), // platform | tenant
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    host: text("host").notNull().default(""),
    ipHash: text("ip_hash"),
    metadataJson: text("metadata_json").notNull().default("{}"),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    index("idx_audit_logs_tenant_created").on(t.tenantId, t.createdAt),
    index("idx_audit_logs_scope_created").on(t.scope, t.createdAt),
    index("idx_audit_logs_actor").on(t.actorUserId),
    index("idx_audit_logs_created_id").on(t.createdAt, t.id),
  ]
);

/**
 * 14. tenant_settings — Tenant branding, contact, homepage copy, SEO & policy configuration
 */
export const tenantSettings = sqliteTable(
  "tenant_settings",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    brandJson: text("brand_json").notNull(),
    contactJson: text("contact_json").notNull(),
    homepageJson: text("homepage_json").notNull(),
    seoJson: text("seo_json").notNull(),
    policiesJson: text("policies_json").notNull(),
    overrideBindingsJson: text("override_bindings_json").notNull().default("{}"),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [uniqueIndex("uq_tenant_settings_tenant").on(t.tenantId)]
);

/**
 * 15. subscriptions — Commercial package billing & maintenance tracking per tenant
 */
export const subscriptions = sqliteTable(
  "subscriptions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    packageId: text("package_id")
      .notNull()
      .references(() => packages.id),
    status: text("status").notNull().default("active"), // active | past_due | cancelled
    setupFeePaidInr: integer("setup_fee_paid_inr").notNull().default(0),
    monthlyFeeInr: integer("monthly_fee_inr").notNull(),
    hostingStartedAt: text("hosting_started_at"),
    freeHostingEndsAt: text("free_hosting_ends_at"),
    nextBillingDate: text("next_billing_date"),
    lastMaintenanceAt: text("last_maintenance_at"),
    notes: text("notes"),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_subscriptions_tenant").on(t.tenantId),
    index("idx_subscriptions_status").on(t.status),
  ]
);

/**
 * 16. categories — Tenant-scoped product categories
 */
export const categories = sqliteTable(
  "categories",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    subtitle: text("subtitle").notNull().default(""),
    imageUrl: text("image_url").notNull(),
    gridSpan: text("grid_span").notNull().default("standard"), // tall | wide | standard
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_categories_tenant_slug").on(t.tenantId, t.slug),
    index("idx_categories_tenant_active").on(t.tenantId, t.isActive),
  ]
);

/**
 * 17. products — Tenant-scoped product catalog
 */
export const products = sqliteTable(
  "products",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    slug: text("slug").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    priceInr: integer("price_inr").notNull(),
    originalPriceInr: integer("original_price_inr"),
    shortDescription: text("short_description").notNull().default(""),
    craftDetailsJson: text("craft_details_json").notNull().default("[]"),
    fabric: text("fabric").notNull().default(""),
    colorsJson: text("colors_json").notNull().default("[]"),
    sizesJson: text("sizes_json").notNull().default("[]"),
    isNewArrival: integer("is_new_arrival", { mode: "boolean" }).notNull().default(false),
    isBestSeller: integer("is_best_seller", { mode: "boolean" }).notNull().default(false),
    isTrending: integer("is_trending", { mode: "boolean" }).notNull().default(false),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_products_tenant_slug").on(t.tenantId, t.slug),
    uniqueIndex("uq_products_tenant_code").on(t.tenantId, t.code),
    index("idx_products_tenant_category").on(t.tenantId, t.categoryId),
    index("idx_products_tenant_active").on(t.tenantId, t.isActive),
    index("idx_products_tenant_active_created").on(t.tenantId, t.isActive, t.createdAt, t.id),
  ]
);

/**
 * 18. product_images — Tenant-scoped product media stored in R2
 */
export const productImages = sqliteTable(
  "product_images",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    r2Key: text("r2_key").notNull(),
    url: text("url").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    altText: text("alt_text").notNull().default(""),
  },
  (t) => [
    index("idx_product_images_tenant_product").on(t.tenantId, t.productId),
    index("idx_product_images_tenant_prod_sort").on(t.tenantId, t.productId, t.sortOrder),
  ]
);

/**
 * 19. inventory — Tenant-scoped SKU stock tracking
 */
export const inventory = sqliteTable(
  "inventory",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sku: text("sku").notNull(),
    size: text("size").notNull().default("Free Size"),
    colorName: text("color_name").notNull().default("Default"),
    quantity: integer("quantity").notNull().default(0),
    reservedQuantity: integer("reserved_quantity").notNull().default(0),
    lowStockThreshold: integer("low_stock_threshold").notNull().default(5),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_inventory_tenant_sku").on(t.tenantId, t.sku),
    index("idx_inventory_tenant_product").on(t.tenantId, t.productId),
    index("idx_inventory_tenant_qty_thresh").on(t.tenantId, t.quantity, t.lowStockThreshold),
  ]
);

/**
 * 20. customers — Tenant-scoped customer directory
 */
export const customers = sqliteTable(
  "customers",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    fullName: text("full_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull().default(""),
    city: text("city").notNull().default(""),
    country: text("country").notNull().default("India"),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_customers_tenant_email").on(t.tenantId, t.email),
    index("idx_customers_tenant").on(t.tenantId),
  ]
);

/**
 * 21. orders — Tenant-scoped customer orders
 */
export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    orderNumber: text("order_number").notNull(),
    status: text("status").notNull().default("pending"), // pending | confirmed | shipped | delivered | cancelled
    channel: text("channel").notNull().default("whatsapp"), // whatsapp | online_checkout
    subtotalInr: integer("subtotal_inr").notNull(),
    discountInr: integer("discount_inr").notNull().default(0),
    totalInr: integer("total_inr").notNull(),
    shippingAddressJson: text("shipping_address_json").notNull().default("{}"),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_orders_tenant_number").on(t.tenantId, t.orderNumber),
    index("idx_orders_tenant_status").on(t.tenantId, t.status),
    index("idx_orders_tenant_created").on(t.tenantId, t.createdAt),
    index("idx_orders_tenant_created_id").on(t.tenantId, t.createdAt, t.id),
    index("idx_orders_tenant_customer_created").on(t.tenantId, t.customerId, t.createdAt),
  ]
);

/**
 * 22. order_items — Tenant-scoped line items for each order
 */
export const orderItems = sqliteTable(
  "order_items",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    productNameSnapshot: text("product_name_snapshot").notNull(),
    size: text("size").notNull(),
    colorName: text("color_name").notNull(),
    quantity: integer("quantity").notNull(),
    unitPriceInr: integer("unit_price_inr").notNull(),
  },
  (t) => [index("idx_order_items_tenant_order").on(t.tenantId, t.orderId)]
);

/**
 * 23. payments — Tenant-scoped order checkout & subscription payment ledger (Razorpay preferred)
 */
export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    paymentType: text("payment_type").notNull(), // order_checkout | setup_fee | monthly_maintenance
    orderId: text("order_id").references(() => orders.id, { onDelete: "set null" }),
    subscriptionId: text("subscription_id").references(() => subscriptions.id, {
      onDelete: "set null",
    }),
    provider: text("provider").notNull().default("razorpay"), // razorpay | manual
    providerPaymentId: text("provider_payment_id"),
    amountInr: integer("amount_inr").notNull(),
    currency: text("currency").notNull().default("INR"),
    status: text("status").notNull().default("pending"), // pending | captured | failed | refunded
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_payments_provider_id").on(t.provider, t.providerPaymentId),
    index("idx_payments_tenant_type").on(t.tenantId, t.paymentType),
    index("idx_payments_tenant_status_created").on(t.tenantId, t.status, t.createdAt),
  ]
);

export type PackageRow = typeof packages.$inferSelect;
export type PackageFeatureRow = typeof packageFeatures.$inferSelect;
export type TenantRow = typeof tenants.$inferSelect;
export type DomainRow = typeof domains.$inferSelect;
export type UserRow = typeof users.$inferSelect;
export type RoleRow = typeof roles.$inferSelect;
export type PermissionRow = typeof permissions.$inferSelect;
export type RolePermissionRow = typeof rolePermissions.$inferSelect;
export type MembershipRow = typeof memberships.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type PasswordResetTokenRow = typeof passwordResetTokens.$inferSelect;
export type PlatformSettingsRow = typeof platformSettings.$inferSelect;
export type AuditLogRow = typeof auditLogs.$inferSelect;
export type TenantSettingsRow = typeof tenantSettings.$inferSelect;
export type SubscriptionRow = typeof subscriptions.$inferSelect;
export type CategoryRow = typeof categories.$inferSelect;
export type ProductRow = typeof products.$inferSelect;
export type ProductImageRow = typeof productImages.$inferSelect;
export type InventoryRow = typeof inventory.$inferSelect;
export type CustomerRow = typeof customers.$inferSelect;
export type OrderRow = typeof orders.$inferSelect;
export type OrderItemRow = typeof orderItems.$inferSelect;
export type PaymentRow = typeof payments.$inferSelect;

/**
 * 24. client_requirement_revisions — Append-only original & revised client requirements and approvals
 */
export const clientRequirementRevisions = sqliteTable(
  "client_requirement_revisions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    revisionNumber: integer("revision_number").notNull(),
    isOriginal: integer("is_original", { mode: "boolean" }).notNull().default(false),
    title: text("title").notNull(),
    requirementsSummary: text("requirements_summary").notNull(),
    designBriefJson: text("design_brief_json").notNull().default("{}"),
    approvalStatus: text("approval_status").notNull().default("draft"), // draft | pending_approval | approved | superseded
    approvalRef: text("approval_ref"),
    approvedByUserId: text("approved_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    approvedAt: text("approved_at"),
    internalNotes: text("internal_notes").notNull().default(""),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_client_req_tenant_rev").on(t.tenantId, t.revisionNumber),
    index("idx_client_req_tenant_status").on(t.tenantId, t.approvalStatus),
  ]
);

/**
 * 25. change_requests — Tenant-scoped website modification lifecycle records
 */
export const changeRequests = sqliteTable(
  "change_requests",
  {
    id: text("id").primaryKey(),
    crCode: text("cr_code").notNull(), // e.g. CR-ROYAL-007
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    requirementRevisionId: text("requirement_revision_id").references(
      () => clientRequirementRevisions.id,
      { onDelete: "set null" }
    ),
    title: text("title").notNull(),
    description: text("description").notNull(),
    source: text("source").notNull().default("admin"), // whatsapp | phone | email | meeting | admin
    priority: text("priority").notNull().default("medium"), // low | medium | high | urgent
    classification: text("classification").notNull(), // content_update | branding_theme | layout_config | component_override | custom_template | shared_feature | bug_fix | business_logic
    status: text("status").notNull().default("requested"), // requested | analysis | estimated | approved | in_development | testing | client_review | ready_for_deployment | deployed | completed | rejected | cancelled | on_hold
    affectedTemplateId: text("affected_template_id"),
    affectedTemplateVersion: text("affected_template_version"),
    affectedPathsJson: text("affected_paths_json").notNull().default("[]"),
    configDiffJson: text("config_diff_json").notNull().default("{}"),
    estimatedMinutes: integer("estimated_minutes").notNull().default(0),
    estimatedCostMinor: integer("estimated_cost_minor").notNull().default(0), // integer minor units (paise/cents)
    currency: text("currency").notNull().default("INR"),
    clientApprovalStatus: text("client_approval_status").notNull().default("pending"), // pending | approved | rejected | changes_requested
    assignedDeveloperUserId: text("assigned_developer_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    requestedByName: text("requested_by_name").notNull().default(""),
    completedAt: text("completed_at"),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_change_requests_tenant_code").on(t.tenantId, t.crCode),
    index("idx_change_requests_tenant_status").on(t.tenantId, t.status),
    index("idx_change_requests_status_priority").on(t.status, t.priority),
    index("idx_change_requests_tenant_prio_created").on(t.tenantId, t.priority, t.createdAt),
  ]
);

/**
 * 26. change_request_history — Append-only audit, status transition, approval & comment trail
 */
export const changeRequestHistory = sqliteTable(
  "change_request_history",
  {
    id: text("id").primaryKey(),
    changeRequestId: text("change_request_id")
      .notNull()
      .references(() => changeRequests.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    entryType: text("entry_type").notNull(), // status_change | approval | comment | estimate_update
    fromStatus: text("from_status"),
    toStatus: text("to_status"),
    body: text("body").notNull(),
    actorUserId: text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    isInternal: integer("is_internal", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    index("idx_cr_history_cr_created").on(t.changeRequestId, t.createdAt),
    index("idx_cr_history_tenant").on(t.tenantId, t.createdAt),
  ]
);

/**
 * 27. change_request_commits — Supports multiple Git commits linked to a single Change Request
 */
export const changeRequestCommits = sqliteTable(
  "change_request_commits",
  {
    id: text("id").primaryKey(),
    changeRequestId: text("change_request_id")
      .notNull()
      .references(() => changeRequests.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    commitSha: text("commit_sha").notNull(),
    commitMessage: text("commit_message").notNull(),
    branchName: text("branch_name").notNull().default("feature/multi-tenant-saas"),
    recordedByUserId: text("recorded_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_cr_commit_pair").on(t.changeRequestId, t.commitSha),
    index("idx_cr_commits_tenant").on(t.tenantId),
  ]
);

/**
 * 28. deployment_batches — Shared Workers/Pages deployments capable of shipping multiple tenant CRs
 */
export const deploymentBatches = sqliteTable(
  "deployment_batches",
  {
    id: text("id").primaryKey(),
    environment: text("environment").notNull().default("staging"), // preview | staging | production
    deploymentRef: text("deployment_ref").notNull(),
    gitCommitSha: text("git_commit_sha").notNull(),
    releaseNotes: text("release_notes").notNull().default(""),
    status: text("status").notNull().default("verified"), // verified | rolled_back | failed
    deployedByUserId: text("deployed_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    deployedAt: text("deployed_at").notNull().default(nowIso),
  },
  (t) => [index("idx_deploy_batches_env_time").on(t.environment, t.deployedAt)]
);

/**
 * 29. deployment_batch_items — Links verified tenant CRs & templates to a shared deployment batch
 */
export const deploymentBatchItems = sqliteTable(
  "deployment_batch_items",
  {
    id: text("id").primaryKey(),
    deploymentBatchId: text("deployment_batch_id")
      .notNull()
      .references(() => deploymentBatches.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    changeRequestId: text("change_request_id")
      .notNull()
      .references(() => changeRequests.id, { onDelete: "cascade" }),
    templateId: text("template_id"),
    templateVersion: text("template_version"),
    verifiedAt: text("verified_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_deploy_item_pair").on(t.deploymentBatchId, t.changeRequestId),
    index("idx_deploy_items_tenant").on(t.tenantId, t.verifiedAt),
    index("idx_deploy_items_cr").on(t.changeRequestId),
  ]
);

/**
 * 30. tenant_private_documents — Private agency docs stored in private R2 (`tenants/{tenantId}/agency-docs/...`)
 */
export const tenantPrivateDocuments = sqliteTable(
  "tenant_private_documents",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    requirementRevisionId: text("requirement_revision_id").references(
      () => clientRequirementRevisions.id,
      { onDelete: "set null" }
    ),
    changeRequestId: text("change_request_id").references(() => changeRequests.id, {
      onDelete: "set null",
    }),
    docKind: text("doc_kind").notNull(), // requirement_brief | design_reference | screenshot | approval_proof | cr_attachment
    r2Key: text("r2_key").notNull(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256Hex: text("sha256_hex").notNull(),
    uploadedByUserId: text("uploaded_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_private_docs_r2_key").on(t.r2Key),
    index("idx_private_docs_tenant").on(t.tenantId, t.createdAt),
  ]
);

export type ClientRequirementRevisionRow = typeof clientRequirementRevisions.$inferSelect;
export type ChangeRequestRow = typeof changeRequests.$inferSelect;
export type ChangeRequestHistoryRow = typeof changeRequestHistory.$inferSelect;
export type ChangeRequestCommitRow = typeof changeRequestCommits.$inferSelect;
export type DeploymentBatchRow = typeof deploymentBatches.$inferSelect;
export type DeploymentBatchItemRow = typeof deploymentBatchItems.$inferSelect;
export type TenantPrivateDocumentRow = typeof tenantPrivateDocuments.$inferSelect;
