import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const nowIso = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

/**
 * 1. packages — Platform subscription tiers (basic, premium, advanced)
 */
export const packages = sqliteTable("packages", {
  id: text("id").primaryKey(), // "starter" | "business" | "premium"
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
    mfaLastVerifiedStep: integer("mfa_last_verified_step"),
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
    colorId: text("color_id"),
    colorName: text("color_name"),
    variantSku: text("variant_sku"),
    isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [
    index("idx_product_images_tenant_product").on(t.tenantId, t.productId),
    index("idx_product_images_tenant_prod_sort").on(t.tenantId, t.productId, t.sortOrder),
    index("idx_product_images_tenant_prod_color").on(t.tenantId, t.productId, t.colorId, t.sortOrder),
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
    colorId: text("color_id"),
    colorHex: text("color_hex"),
    priceOverrideInr: integer("price_override_inr"),
    originalPriceOverrideInr: integer("original_price_override_inr"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    quantity: integer("quantity").notNull().default(0),
    reservedQuantity: integer("reserved_quantity").notNull().default(0),
    lowStockThreshold: integer("low_stock_threshold").notNull().default(5),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_inventory_tenant_sku").on(t.tenantId, t.sku),
    index("idx_inventory_tenant_product").on(t.tenantId, t.productId),
    index("idx_inventory_tenant_qty_thresh").on(t.tenantId, t.quantity, t.lowStockThreshold),
    index("idx_inventory_tenant_prod_combo").on(t.tenantId, t.productId, t.colorId, t.size),
  ]
);

/**
 * 20. customers — Tenant-scoped customer directory & customer authentication accounts.
 * Strictly isolated from platform/store admin `users`, `memberships`, and `sessions`.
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
    passwordHash: text("password_hash"),
    accountStatus: text("account_status").notNull().default("active"), // active | suspended
    emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
    lastLoginAt: text("last_login_at"),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_customers_tenant_email").on(t.tenantId, t.email),
    index("idx_customers_tenant").on(t.tenantId),
    index("idx_customers_tenant_status_created").on(t.tenantId, t.accountStatus, t.createdAt),
  ]
);

/**
 * 20b. customer_sessions — Tenant-scoped server-side customer sessions.
 * Never interchangeable with administrative `sessions`.
 */
export const customerSessions = sqliteTable(
  "customer_sessions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    csrfTokenHash: text("csrf_token_hash").notNull(),
    ipHash: text("ip_hash"),
    userAgent: text("user_agent"),
    expiresAt: text("expires_at").notNull(),
    revokedAt: text("revoked_at"),
    lastSeenAt: text("last_seen_at").notNull().default(nowIso),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_customer_sessions_token_hash").on(t.tokenHash),
    index("idx_customer_sessions_tenant_customer").on(
      t.tenantId,
      t.customerId,
      t.revokedAt,
      t.expiresAt
    ),
  ]
);

/**
 * 20c. customer_password_reset_tokens — Single-use hashed customer password reset tokens.
 */
export const customerPasswordResetTokens = sqliteTable(
  "customer_password_reset_tokens",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: text("expires_at").notNull(),
    usedAt: text("used_at"),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_customer_reset_token_hash").on(t.tokenHash),
    index("idx_customer_reset_tenant_customer").on(t.tenantId, t.customerId),
  ]
);

/**
 * 21. orders — Tenant-scoped customer orders (integer paise + separate payment/fulfillment states)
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
    status: text("status").notNull().default("pending"),
    channel: text("channel").notNull().default("whatsapp"),
    currency: text("currency").notNull().default("INR"),
    subtotalInr: integer("subtotal_inr").notNull(),
    discountInr: integer("discount_inr").notNull().default(0),
    totalInr: integer("total_inr").notNull(),
    subtotalPaise: integer("subtotal_paise").notNull().default(0),
    discountPaise: integer("discount_paise").notNull().default(0),
    shippingPaise: integer("shipping_paise").notNull().default(0),
    taxPaise: integer("tax_paise").notNull().default(0),
    totalPaise: integer("total_paise").notNull().default(0),
    paymentStatus: text("payment_status").notNull().default("pending"),
    fulfillmentStatus: text("fulfillment_status").notNull().default("pending_confirmation"),
    razorpayOrderId: text("razorpay_order_id"),
    razorpayPaymentId: text("razorpay_payment_id"),
    idempotencyKey: text("idempotency_key"),
    guestAccessTokenHash: text("guest_access_token_hash"),
    guestAccessExpiresAt: text("guest_access_expires_at"),
    isGuest: integer("is_guest", { mode: "boolean" }).notNull().default(false),
    customerNameSnapshot: text("customer_name_snapshot").notNull().default(""),
    customerEmailSnapshot: text("customer_email_snapshot").notNull().default(""),
    customerMobileSnapshot: text("customer_mobile_snapshot").notNull().default(""),
    shippingAddressJson: text("shipping_address_json").notNull().default("{}"),
    reservationExpiresAt: text("reservation_expires_at"),
    paidAt: text("paid_at"),
    cancelledAt: text("cancelled_at"),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_orders_tenant_number").on(t.tenantId, t.orderNumber),
    index("idx_orders_tenant_status").on(t.tenantId, t.status),
    index("idx_orders_tenant_created").on(t.tenantId, t.createdAt),
    index("idx_orders_tenant_created_id").on(t.tenantId, t.createdAt, t.id),
    index("idx_orders_tenant_customer_created").on(t.tenantId, t.customerId, t.createdAt),
    index("idx_orders_tenant_payment_status").on(t.tenantId, t.paymentStatus, t.createdAt),
    index("idx_orders_tenant_fulfillment_status").on(t.tenantId, t.fulfillmentStatus, t.createdAt),
  ]
);

/**
 * 22. order_items — Immutable tenant-scoped line item snapshots for each order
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
    productSkuSnapshot: text("product_sku_snapshot").notNull().default(""),
    variantId: text("variant_id"),
    variantSkuSnapshot: text("variant_sku_snapshot").notNull().default(""),
    size: text("size").notNull(),
    colorName: text("color_name").notNull(),
    imageUrlSnapshot: text("image_url_snapshot").notNull().default(""),
    quantity: integer("quantity").notNull(),
    unitPriceInr: integer("unit_price_inr").notNull(),
    unitPricePaise: integer("unit_price_paise").notNull().default(0),
    originalPricePaise: integer("original_price_paise"),
    lineTotalPaise: integer("line_total_paise").notNull().default(0),
  },
  (t) => [index("idx_order_items_tenant_order").on(t.tenantId, t.orderId)]
);

/**
 * 23. payments — Tenant-scoped order checkout & subscription payment ledger
 */
export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    paymentType: text("payment_type").notNull(),
    orderId: text("order_id").references(() => orders.id, { onDelete: "set null" }),
    subscriptionId: text("subscription_id").references(() => subscriptions.id, {
      onDelete: "set null",
    }),
    provider: text("provider").notNull().default("razorpay"),
    providerPaymentId: text("provider_payment_id"),
    amountInr: integer("amount_inr").notNull(),
    amountPaise: integer("amount_paise").notNull().default(0),
    refundedPaise: integer("refunded_paise").notNull().default(0),
    currency: text("currency").notNull().default("INR"),
    status: text("status").notNull().default("pending"),
    razorpayOrderId: text("razorpay_order_id"),
    razorpayPaymentId: text("razorpay_payment_id"),
    razorpaySignatureVerified: integer("razorpay_signature_verified", { mode: "boolean" })
      .notNull()
      .default(false),
    method: text("method"),
    failureCode: text("failure_code"),
    failureDescription: text("failure_description"),
    idempotencyKey: text("idempotency_key"),
    capturedAt: text("captured_at"),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_payments_provider_id").on(t.provider, t.providerPaymentId),
    index("idx_payments_tenant_type").on(t.tenantId, t.paymentType),
    index("idx_payments_tenant_status_created").on(t.tenantId, t.status, t.createdAt),
    index("idx_payments_tenant_order").on(t.tenantId, t.orderId),
  ]
);

/**
 * 25. tenant_payment_configs — Encrypted tenant Razorpay merchant credentials
 */
export const tenantPaymentConfigs = sqliteTable(
  "tenant_payment_configs",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    provider: text("provider").notNull().default("razorpay"),
    mode: text("mode").notNull().default("test"),
    isEnabled: integer("is_enabled", { mode: "boolean" }).notNull().default(false),
    keyId: text("key_id").notNull().default(""),
    keySecretEncrypted: text("key_secret_encrypted"),
    keySecretMasked: text("key_secret_masked").notNull().default(""),
    webhookSecretEncrypted: text("webhook_secret_encrypted"),
    webhookSecretMasked: text("webhook_secret_masked").notNull().default(""),
    webhookEndpointId: text("webhook_endpoint_id").notNull(),
    connectionStatus: text("connection_status").notNull().default("not_configured"),
    lastVerifiedAt: text("last_verified_at"),
    lastError: text("last_error"),
    updatedByUserId: text("updated_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_tenant_payment_configs_tenant").on(t.tenantId),
    uniqueIndex("uq_tenant_payment_configs_webhook_id").on(t.webhookEndpointId),
  ]
);

/**
 * 26. payment_attempts — Tracks retries & ambiguous gateway timeouts per order
 */
export const paymentAttempts = sqliteTable(
  "payment_attempts",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    attemptNumber: integer("attempt_number").notNull(),
    razorpayOrderId: text("razorpay_order_id"),
    razorpayPaymentId: text("razorpay_payment_id"),
    amountPaise: integer("amount_paise").notNull(),
    currency: text("currency").notNull().default("INR"),
    status: text("status").notNull().default("created"),
    errorCode: text("error_code"),
    errorDescription: text("error_description"),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [index("idx_payment_attempts_tenant_order").on(t.tenantId, t.orderId, t.attemptNumber)]
);

/**
 * 27. payment_webhook_events — Durable webhook event deduplication & replay log
 */
export const paymentWebhookEvents = sqliteTable(
  "payment_webhook_events",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    eventId: text("event_id").notNull(),
    eventType: text("event_type").notNull(),
    razorpayOrderId: text("razorpay_order_id"),
    razorpayPaymentId: text("razorpay_payment_id"),
    razorpayRefundId: text("razorpay_refund_id"),
    payloadSha256: text("payload_sha256").notNull(),
    status: text("status").notNull().default("received"),
    processingNote: text("processing_note"),
    receivedAt: text("received_at").notNull().default(nowIso),
    processedAt: text("processed_at"),
  },
  (t) => [
    uniqueIndex("uq_webhook_events_tenant_event_id").on(t.tenantId, t.eventId),
    index("idx_webhook_events_tenant_received").on(t.tenantId, t.receivedAt),
  ]
);

/**
 * 28. refunds — Tenant-scoped refund records ledger
 */
export const refunds = sqliteTable(
  "refunds",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    paymentId: text("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "restrict" }),
    razorpayPaymentId: text("razorpay_payment_id"),
    razorpayRefundId: text("razorpay_refund_id"),
    amountPaise: integer("amount_paise").notNull(),
    currency: text("currency").notNull().default("INR"),
    status: text("status").notNull().default("created"),
    reason: text("reason").notNull().default(""),
    idempotencyKey: text("idempotency_key").notNull(),
    initiatedByUserId: text("initiated_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    processedAt: text("processed_at"),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_refunds_tenant_idempotency").on(t.tenantId, t.idempotencyKey),
    index("idx_refunds_tenant_order").on(t.tenantId, t.orderId),
  ]
);

/**
 * 29. inventory_reservations — Exact variant-level stock reservations
 */
export const inventoryReservations = sqliteTable(
  "inventory_reservations",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    inventoryId: text("inventory_id")
      .notNull()
      .references(() => inventory.id, { onDelete: "restrict" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    variantSku: text("variant_sku").notNull(),
    quantity: integer("quantity").notNull(),
    status: text("status").notNull().default("active"),
    expiresAt: text("expires_at").notNull(),
    releasedAt: text("released_at"),
    capturedAt: text("captured_at"),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_inv_res_order_variant").on(t.orderId, t.inventoryId),
    index("idx_inv_res_tenant_status_exp").on(t.tenantId, t.status, t.expiresAt),
  ]
);

/**
 * 30. order_status_history — Immutable order/payment/refund transition audit trail
 */
export const orderStatusHistory = sqliteTable(
  "order_status_history",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    changeType: text("change_type").notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id"),
    note: text("note").notNull().default(""),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [index("idx_order_status_history_tenant_order").on(t.tenantId, t.orderId, t.createdAt)]
);

/**
 * 24. tenant_media_objects — Durable tenant-scoped R2 storage ledger & upload reservation lifecycle
 */
export const tenantMediaObjects = sqliteTable(
  "tenant_media_objects",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    r2Key: text("r2_key").notNull(),
    folder: text("folder").notNull(), // canonical or legacy folder
    bucketId: text("bucket_id").notNull().default("public"), // public | private
    originalFilename: text("original_filename").notNull().default(""),
    displayName: text("display_name").notNull().default(""),
    contentType: text("content_type").notNull(),
    fileExtension: text("file_extension").notNull().default(""),
    reservedBytes: integer("reserved_bytes").notNull().default(0),
    actualBytes: integer("actual_bytes").notNull().default(0),
    visibility: text("visibility").notNull().default("public"), // public | private
    ownerType: text("owner_type").notNull().default("tenant"),
    ownerId: text("owner_id"),
    uploaderActorType: text("uploader_actor_type").notNull().default("staff"),
    uploaderId: text("uploader_id"),
    checksumSha256: text("checksum_sha256"),
    retentionPolicy: text("retention_policy").notNull().default("persistent"),
    status: text("status").notNull().default("pending_upload"), // pending_upload | finalizing | active | deleting | expired | failed
    grantTokenHash: text("grant_token_hash"),
    expiresAt: text("expires_at"),
    uploadedAt: text("uploaded_at"),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_tenant_media_r2_key").on(t.r2Key),
    index("idx_tenant_media_tenant_status").on(t.tenantId, t.status, t.expiresAt),
    index("idx_tenant_media_tenant_folder").on(t.tenantId, t.folder),
    index("idx_tenant_media_visibility_status").on(t.tenantId, t.visibility, t.status),
    index("idx_tenant_media_owner").on(t.tenantId, t.ownerType, t.ownerId),
    index("idx_tenant_media_bucket_status").on(t.tenantId, t.bucketId, t.status),
  ]
);

/**
 * 24b. media_entity_references — Tracks authorized entity links to a physical media object without double-counting storage
 */
export const mediaEntityReferences = sqliteTable(
  "media_entity_references",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    mediaId: text("media_id")
      .notNull()
      .references(() => tenantMediaObjects.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    context: text("context").notNull().default(""),
    createdAt: text("created_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_media_entity_ref").on(t.tenantId, t.mediaId, t.entityType, t.entityId),
    index("idx_media_entity_ref_lookup").on(t.tenantId, t.entityType, t.entityId),
  ]
);

/**
 * 32. extension_registry — Trusted compile-time registered extension metadata
 */
export const extensionRegistry = sqliteTable("extension_registry", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  version: text("version").notNull().default("1.0.0"),
  category: text("category").notNull().default("catalogue"),
  globalStatus: text("global_status").notNull().default("active"), // available | active | disabled | deprecated
  createdAt: text("created_at").notNull().default(nowIso),
  updatedAt: text("updated_at").notNull().default(nowIso),
});

/**
 * 33. tenant_extensions — Tenant-specific extension assignments & validated config
 */
export const tenantExtensions = sqliteTable(
  "tenant_extensions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    extensionKey: text("extension_key")
      .notNull()
      .references(() => extensionRegistry.key, { onDelete: "restrict" }),
    isEnabled: integer("is_enabled", { mode: "boolean" }).notNull().default(false),
    configJson: text("config_json").notNull().default("{}"),
    configVersion: integer("config_version").notNull().default(1),
    notes: text("notes").notNull().default(""),
    assignedByUserId: text("assigned_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    assignedAt: text("assigned_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_tenant_extensions_tenant_key").on(t.tenantId, t.extensionKey),
    index("idx_tenant_extensions_key_enabled").on(t.extensionKey, t.isEnabled),
  ]
);

/**
 * 34. custom_field_definitions — Tenant-scoped custom attribute definitions
 */
export const customFieldDefinitions = sqliteTable(
  "custom_field_definitions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull().default("product"),
    fieldKey: text("field_key").notNull(),
    label: text("label").notNull(),
    description: text("description").notNull().default(""),
    fieldType: text("field_type").notNull(),
    isRequired: integer("is_required", { mode: "boolean" }).notNull().default(false),
    defaultValueJson: text("default_value_json"),
    optionsJson: text("options_json").notNull().default("[]"),
    validationRulesJson: text("validation_rules_json").notNull().default("{}"),
    displayOrder: integer("display_order").notNull().default(0),
    isPublic: integer("is_public", { mode: "boolean" }).notNull().default(true),
    isFilterable: integer("is_filterable", { mode: "boolean" }).notNull().default(false),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_custom_field_defs_tenant_entity_key").on(
      t.tenantId,
      t.entityType,
      t.fieldKey
    ),
    index("idx_custom_field_defs_tenant_active_order").on(
      t.tenantId,
      t.entityType,
      t.isActive,
      t.displayOrder
    ),
  ]
);

/**
 * 35. custom_field_values — Typed entity values for tenant custom fields
 */
export const customFieldValues = sqliteTable(
  "custom_field_values",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    fieldDefinitionId: text("field_definition_id")
      .notNull()
      .references(() => customFieldDefinitions.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull().default("product"),
    entityId: text("entity_id").notNull(),
    textValue: text("text_value"),
    numberValue: real("number_value"),
    booleanValue: integer("boolean_value", { mode: "boolean" }),
    jsonValue: text("json_value"),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (t) => [
    uniqueIndex("uq_custom_field_values_def_entity").on(
      t.tenantId,
      t.fieldDefinitionId,
      t.entityId
    ),
    index("idx_custom_field_values_tenant_entity").on(
      t.tenantId,
      t.entityType,
      t.entityId
    ),
    index("idx_custom_field_values_filter_text").on(
      t.tenantId,
      t.fieldDefinitionId,
      t.textValue
    ),
    index("idx_custom_field_values_filter_bool").on(
      t.tenantId,
      t.fieldDefinitionId,
      t.booleanValue
    ),
  ]
);

export type ExtensionRegistryRow = typeof extensionRegistry.$inferSelect;
export type TenantExtensionRow = typeof tenantExtensions.$inferSelect;
export type CustomFieldDefinitionRow = typeof customFieldDefinitions.$inferSelect;
export type CustomFieldValueRow = typeof customFieldValues.$inferSelect;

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
export type TenantMediaObjectRow = typeof tenantMediaObjects.$inferSelect;
