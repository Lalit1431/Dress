import { eq } from "drizzle-orm";
import { getPackageFeatures } from "@/config/features.config";
import { PACKAGES_CONFIG, PACKAGE_ORDER } from "@/config/packages.config";
import type { AppDatabase } from "./index";
import {
  packageFeatures,
  packages,
  permissions,
  platformSettings,
  rolePermissions,
  roles,
} from "./schema";

export type PlatformOrTenantRoleId =
  | "super_admin"
  | "store_owner"
  | "store_manager"
  | "product_manager"
  | "order_manager";

export interface PermissionSeedDefinition {
  id: string;
  scope: "platform" | "tenant";
  resource: string;
  action: string;
  description: string;
}

export interface RoleSeedDefinition {
  id: PlatformOrTenantRoleId;
  scope: "platform" | "tenant";
  name: string;
  description: string;
  isConfigurable: boolean;
  permissionIds: string[];
}

export const PERMISSION_SEEDS: PermissionSeedDefinition[] = [
  // Platform-only Super Admin permissions
  { id: "platform:tenants:read", scope: "platform", resource: "tenants", action: "read", description: "View all SaaS tenant accounts" },
  { id: "platform:tenants:write", scope: "platform", resource: "tenants", action: "write", description: "Create, suspend, upgrade or archive tenants" },
  { id: "platform:domains:manage", scope: "platform", resource: "domains", action: "manage", description: "Manage and verify custom domains" },
  { id: "platform:users:read", scope: "platform", resource: "users", action: "read", description: "Inspect global user accounts" },
  { id: "platform:users:write", scope: "platform", resource: "users", action: "write", description: "Create or disable user accounts" },
  { id: "platform:memberships:manage", scope: "platform", resource: "memberships", action: "manage", description: "Manage tenant user memberships" },
  { id: "platform:packages:manage", scope: "platform", resource: "packages", action: "manage", description: "Configure platform package pricing and entitlements" },
  { id: "platform:settings:manage", scope: "platform", resource: "settings", action: "manage", description: "Update global platform settings" },
  { id: "platform:audit_logs:read", scope: "platform", resource: "audit_logs", action: "read", description: "Read platform security audit logs" },

  // Store-scoped Customer Admin permissions
  { id: "store:products:read", scope: "tenant", resource: "products", action: "read", description: "View store products" },
  { id: "store:products:write", scope: "tenant", resource: "products", action: "write", description: "Create, edit or deactivate store products" },
  { id: "store:categories:read", scope: "tenant", resource: "categories", action: "read", description: "View store categories" },
  { id: "store:categories:write", scope: "tenant", resource: "categories", action: "write", description: "Create, edit or reorder store categories" },
  { id: "store:inventory:read", scope: "tenant", resource: "inventory", action: "read", description: "View SKU stock levels" },
  { id: "store:inventory:write", scope: "tenant", resource: "inventory", action: "write", description: "Adjust SKU stock quantities and thresholds" },
  { id: "store:orders:read", scope: "tenant", resource: "orders", action: "read", description: "View store orders" },
  { id: "store:orders:write", scope: "tenant", resource: "orders", action: "write", description: "Update order status and fulfillment details" },
  { id: "store:customers:read", scope: "tenant", resource: "customers", action: "read", description: "View store customer directory" },
  { id: "store:customers:write", scope: "tenant", resource: "customers", action: "write", description: "Manage store customer records" },
  { id: "store:settings:read", scope: "tenant", resource: "settings", action: "read", description: "View store branding and storefront settings" },
  { id: "store:settings:write", scope: "tenant", resource: "settings", action: "write", description: "Update store branding, contact and SEO settings" },
  { id: "store:memberships:manage", scope: "tenant", resource: "memberships", action: "manage", description: "Invite, configure or revoke store staff memberships" },
  { id: "store:domains:read", scope: "tenant", resource: "domains", action: "read", description: "View custom domains linked to the store" },
  { id: "store:analytics:read", scope: "tenant", resource: "analytics", action: "read", description: "View store revenue and order analytics" },
  { id: "store:audit_logs:read", scope: "tenant", resource: "audit_logs", action: "read", description: "View store activity logs" },
];

export const ROLE_SEEDS: RoleSeedDefinition[] = [
  {
    id: "super_admin",
    scope: "platform",
    name: "Super Admin",
    description:
      "Platform-wide administrator (/admin on primary domain). Strictly isolated from Store Owner workflows.",
    isConfigurable: false,
    permissionIds: [
      "platform:tenants:read",
      "platform:tenants:write",
      "platform:domains:manage",
      "platform:users:read",
      "platform:users:write",
      "platform:memberships:manage",
      "platform:packages:manage",
      "platform:settings:manage",
      "platform:audit_logs:read",
    ],
  },
  {
    id: "store_owner",
    scope: "tenant",
    name: "Store Owner",
    description:
      "Primary store administrator with full permissions inside their assigned store(s).",
    isConfigurable: false,
    permissionIds: [
      "store:products:read",
      "store:products:write",
      "store:categories:read",
      "store:categories:write",
      "store:inventory:read",
      "store:inventory:write",
      "store:orders:read",
      "store:orders:write",
      "store:customers:read",
      "store:customers:write",
      "store:settings:read",
      "store:settings:write",
      "store:memberships:manage",
      "store:domains:read",
      "store:analytics:read",
      "store:audit_logs:read",
    ],
  },
  {
    id: "store_manager",
    scope: "tenant",
    name: "Store Manager",
    description:
      "Configurable store operations manager whose permissions can be customized per membership.",
    isConfigurable: true,
    permissionIds: [
      "store:products:read",
      "store:products:write",
      "store:categories:read",
      "store:categories:write",
      "store:inventory:read",
      "store:inventory:write",
      "store:orders:read",
      "store:orders:write",
      "store:customers:read",
      "store:settings:read",
      "store:analytics:read",
    ],
  },
  {
    id: "product_manager",
    scope: "tenant",
    name: "Product Manager",
    description: "Store operator restricted to products, categories and inventory.",
    isConfigurable: false,
    permissionIds: [
      "store:products:read",
      "store:products:write",
      "store:categories:read",
      "store:categories:write",
      "store:inventory:read",
      "store:inventory:write",
    ],
  },
  {
    id: "order_manager",
    scope: "tenant",
    name: "Order Manager",
    description: "Store operator restricted to order fulfillment and customer order lookups.",
    isConfigurable: false,
    permissionIds: [
      "store:orders:read",
      "store:orders:write",
      "store:customers:read",
      "store:products:read",
      "store:inventory:read",
    ],
  },
];

export const PACKAGE_LIMITS: Record<
  "starter" | "business" | "premium",
  {
    maxProducts: number | null;
    maxStaffUsers: number;
    storageLimitMb: number;
    freeHostingMonths: number;
  }
> = {
  starter: { maxProducts: 50, maxStaffUsers: 1, storageLimitMb: 500, freeHostingMonths: 3 },
  business: { maxProducts: 250, maxStaffUsers: 2, storageLimitMb: 2048, freeHostingMonths: 3 },
  premium: { maxProducts: 1000, maxStaffUsers: 10, storageLimitMb: 5120, freeHostingMonths: 3 },
};

/**
 * Idempotently seeds packages, normalized package_features, permissions,
 * RBAC roles, role_permissions, and default platform_settings into D1.
 */
export async function seedPackagesAndRoles(db: AppDatabase) {
  for (const pkgId of PACKAGE_ORDER) {
    const def = PACKAGES_CONFIG[pkgId];
    const limits = PACKAGE_LIMITS[pkgId];

    await db
      .insert(packages)
      .values({
        id: def.id,
        name: def.name,
        badge: def.badge,
        oneTimePriceInr: def.pricing.oneTimePrice,
        monthlyPriceInr: def.pricing.monthlyMaintenance,
        maxProducts: limits.maxProducts,
        maxStaffUsers: limits.maxStaffUsers,
        storageLimitMb: limits.storageLimitMb,
        freeHostingMonths: limits.freeHostingMonths,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: packages.id,
        set: {
          name: def.name,
          badge: def.badge,
          oneTimePriceInr: def.pricing.oneTimePrice,
          monthlyPriceInr: def.pricing.monthlyMaintenance,
          maxProducts: limits.maxProducts,
          maxStaffUsers: limits.maxStaffUsers,
          storageLimitMb: limits.storageLimitMb,
          freeHostingMonths: limits.freeHostingMonths,
          isActive: true,
        },
      });

    const features = getPackageFeatures(pkgId);
    for (const featureKey of features) {
      await db
        .insert(packageFeatures)
        .values({
          id: `${def.id}:${featureKey}`,
          packageId: def.id,
          featureKey,
          enabled: true,
        })
        .onConflictDoUpdate({
          target: [packageFeatures.packageId, packageFeatures.featureKey],
          set: { enabled: true },
        });
    }
  }

  for (const perm of PERMISSION_SEEDS) {
    await db
      .insert(permissions)
      .values(perm)
      .onConflictDoUpdate({
        target: permissions.id,
        set: {
          scope: perm.scope,
          resource: perm.resource,
          action: perm.action,
          description: perm.description,
        },
      });
  }

  for (const role of ROLE_SEEDS) {
    await db
      .insert(roles)
      .values({
        id: role.id,
        scope: role.scope,
        name: role.name,
        description: role.description,
        isConfigurable: role.isConfigurable,
      })
      .onConflictDoUpdate({
        target: roles.id,
        set: {
          scope: role.scope,
          name: role.name,
          description: role.description,
          isConfigurable: role.isConfigurable,
        },
      });

    await db.delete(rolePermissions).where(eq(rolePermissions.roleId, role.id));
    for (const permissionId of role.permissionIds) {
      await db.insert(rolePermissions).values({
        id: `${role.id}:${permissionId}`,
        roleId: role.id,
        permissionId,
      });
    }
  }

  await db
    .insert(platformSettings)
    .values({
      id: "default",
      primaryDomain: "platform.localhost",
      demoDomain: "demo.localhost",
      brandName: "WebBharari",
      supportEmail: "webbharari@gmail.com",
      supportWhatsapp: "+91 76202 23932",
      preferredPaymentGateway: "razorpay",
      mfaRequiredForSuperAdmin: true,
    })
    .onConflictDoNothing();
}
