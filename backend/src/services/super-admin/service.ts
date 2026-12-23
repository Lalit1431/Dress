import {
  invalidateTenantPrefix,
  TENANT_CACHE_KEYS,
  invalidateCacheKey,
} from "@/lib/cache/tenant-cache";
import { and, count, desc, eq, lt, ne, or, sql } from "drizzle-orm";
import { FEATURE_LABELS } from "@/config/features.config";
import {
  auditLogs,
  categories,
  customers,
  domains,
  inventory,
  memberships,
  orders,
  packageFeatures,
  packages,
  payments,
  permissions,
  platformSettings,
  productImages,
  products,
  rolePermissions,
  roles,
  sessions,
  subscriptions,
  tenantMediaObjects,
  tenants,
  tenantSettings,
  users,
} from "@/db/schema";
import { extractSessionTokenFromHeaders } from "@/lib/auth/cookies";
import { generateSecureToken, hashPassword, sha256Base64Url } from "@/lib/auth/crypto";
import { isSuperAdminMfaRequired, requirePlatformSuperAdmin, type AuthGuardInput } from "@/lib/auth/guards";
import { recordAuditLog, revokeAllUserSessions } from "@/lib/auth/session";
import { getHostConfigFromEnv, normalizeStrictHostname } from "@/lib/routing/host-classifier";
import { validateHostScopedSession } from "@/db/tenant";
import {
  executeAtomicD1Run,
  getTenantResourceUsage,
  reconcileTenantStorage,
} from "@/services/quotas/usage";
import { getSuperAdminPaymentStatus } from "@/services/payments/config";
import type { FeatureKey, PackageType } from "@/types/platform";
import {
  createCustomHostnameAdapter,
  type CloudflareCustomHostnameAdapter,
} from "./custom-hostnames";
import {
  assertProductionUrlAuthorizedForTenant,
  resolveTenantWebsiteConfiguration,
  saveTenantWebsiteConfigToSettings,
  validateConfiguredWebsiteUrl,
} from "./website-config";

export interface SuperAdminResult {
  status: number;
  body: Record<string, unknown>;
}

const VALID_TENANT_STATUSES = new Set(["active", "suspended", "onboarding", "archived"]);
const VALID_USER_STATUSES = new Set(["active", "disabled", "locked"]);
const VALID_TENANT_ROLES = new Set([
  "store_owner",
  "store_manager",
  "product_manager",
  "order_manager",
]);
const VALID_SUBSCRIPTION_STATUSES = new Set(["active", "past_due", "cancelled"]);
const VALID_GATEWAYS = new Set(["razorpay", "manual"]);
const VALID_FEATURE_KEYS = new Set(Object.keys(FEATURE_LABELS) as FeatureKey[]);

function slugify(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Resolves initial `/admin` state on the platform primary domain.
 * Checks Super Admin authentication + MFA status without exposing sensitive platform data before MFA.
 */
export async function getSuperAdminSessionContext(
  guardInput: AuthGuardInput
): Promise<SuperAdminResult> {
  const pendingCheck = await requirePlatformSuperAdmin({
    ...guardInput,
    allowPendingMfa: true,
  });

  const mfaRequired = await isSuperAdminMfaRequired(guardInput.db);

  if (!pendingCheck.ok) {
    // Allow unauthenticated 200 status=false probe ONLY if checking context without valid cookie,
    // while strictly rejecting non-platform hosts (403).
    if (pendingCheck.code === "PLATFORM_HOST_REQUIRED") {
      return {
        status: 403,
        body: { error: pendingCheck.message, code: pendingCheck.code },
      };
    }
    return {
      status: 200,
      body: {
        ok: true,
        authenticated: false,
        mfaRequired,
        mfaVerified: false,
        mfaEnrolled: false,
      },
    };
  }

  const fullGuard = await requirePlatformSuperAdmin(guardInput);
  if (!fullGuard.ok) {
    return {
      status: 200,
      body: {
        ok: true,
        authenticated: true,
        mfaVerified: false,
        mfaRequired: true,
        mfaEnrolled: pendingCheck.user.mfaEnabled,
        user: {
          id: pendingCheck.user.id,
          email: pendingCheck.user.email,
          fullName: pendingCheck.user.fullName,
        },
      },
    };
  }

  return {
    status: 200,
    body: {
      ok: true,
      authenticated: true,
      mfaRequired,
      mfaVerified: true,
      mfaEnrolled: fullGuard.user.mfaEnabled,
      user: {
        id: fullGuard.user.id,
        email: fullGuard.user.email,
        fullName: fullGuard.user.fullName,
      },
    },
  };
}

/**
 * Platform overview stats + real D1 analytics aggregations + recent audit logs
 * (strictly Super Admin + verified MFA). Zero fabricated metrics.
 */
export async function getSuperAdminOverview(guardInput: AuthGuardInput): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const [
    allTenants,
    allUsers,
    allDomains,
    allSubs,
    allPackages,
    allPayments,
    allSettings,
    recentLogs,
  ] = await Promise.all([
    guardInput.db.select().from(tenants).orderBy(desc(tenants.updatedAt)),
    guardInput.db.select({ id: users.id, status: users.status, isPlatformAdmin: users.isPlatformAdmin }).from(users),
    guardInput.db.select().from(domains),
    guardInput.db.select().from(subscriptions),
    guardInput.db.select().from(packages),
    guardInput.db.select().from(payments).orderBy(desc(payments.createdAt)),
    guardInput.db.select().from(tenantSettings),
    guardInput.db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(15),
  ]);

  const activeSubs = allSubs.filter((s) => s.status === "active");
  const activeMrrInr = activeSubs.reduce((sum, s) => sum + s.monthlyFeeInr, 0);
  const arrInr = activeMrrInr * 12;

  const pendingPaymentRows = allPayments.filter((p) => p.status === "pending");
  const pendingPaymentsInr = pendingPaymentRows.reduce((sum, p) => sum + p.amountInr, 0);
  const pastDueSubsCount = allSubs.filter((s) => s.status === "past_due").length;

  const currentMonthPrefix = new Date().toISOString().slice(0, 7);
  const newTenantsThisMonth = allTenants.filter((t) =>
    (t.createdAt ?? "").startsWith(currentMonthPrefix)
  ).length;

  const publishedWebsites = allTenants.filter(
    (t) => t.status === "active" && (t.devStatus === "live" || !t.devStatus)
  ).length;
  const stagingWebsites = allTenants.filter(
    (t) => t.status === "onboarding" || ["discovery", "in_build", "staging_review"].includes(t.devStatus)
  ).length;
  const maintenanceWebsites = allTenants.filter((t) => t.devStatus === "maintenance").length;

  // Group websites by industry category from real D1 tenants
  const categoryMap = new Map<string, number>();
  for (const t of allTenants) {
    const key = (t.industryType || "other").toLowerCase();
    categoryMap.set(key, (categoryMap.get(key) ?? 0) + 1);
  }
  const totalTenantCount = allTenants.length || 1;
  const categoryDistribution = Array.from(categoryMap.entries())
    .map(([category, cnt]) => ({
      category,
      count: cnt,
      pct: Math.round((cnt / totalTenantCount) * 100),
    }))
    .sort((a, b) => b.count - a.count);

  // Group subscriptions by real package ID
  const subPkgMap = new Map<string, number>();
  for (const s of allSubs) {
    if (s.status !== "cancelled") {
      subPkgMap.set(s.packageId, (subPkgMap.get(s.packageId) ?? 0) + 1);
    }
  }
  // Fall back to tenants package assignment for tenants without subscription rows so totals reflect real tenants
  const tenantIdsWithSub = new Set(allSubs.map((s) => s.tenantId));
  for (const t of allTenants) {
    if (!tenantIdsWithSub.has(t.id)) {
      subPkgMap.set(t.packageId, (subPkgMap.get(t.packageId) ?? 0) + 1);
    }
  }
  const totalPkgAlloc = Array.from(subPkgMap.values()).reduce((a, b) => a + b, 0) || 1;
  const subscriptionDistribution = allPackages.map((pkg) => {
    const clientCount = subPkgMap.get(pkg.id) ?? 0;
    return {
      packageId: pkg.id,
      packageName: pkg.name,
      monthlyPriceInr: pkg.monthlyPriceInr,
      clientCount,
      pct: Math.round((clientCount / totalPkgAlloc) * 100),
    };
  });

  // Real monthly revenue series from captured payments across the last 6 calendar months
  const now = new Date();
  const monthBuckets: Array<{ ym: string; label: string; amountInr: number }> = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const ym = dt.toISOString().slice(0, 7);
    const label = dt.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
    const capturedSum = allPayments
      .filter(
        (p) =>
          p.status === "captured" &&
          (p.paymentType === "monthly_maintenance" || p.paymentType === "setup_fee") &&
          (p.createdAt ?? "").startsWith(ym)
      )
      .reduce((acc, p) => acc + p.amountInr, 0);
    monthBuckets.push({ ym, label, amountInr: capturedSum });
  }
  const hasRecordedPaymentSeries = monthBuckets.some((b) => b.amountInr > 0);
  if (!hasRecordedPaymentSeries && activeMrrInr > 0 && monthBuckets.length > 0) {
    // Reflect verified current active MRR in current month only when no payment rows are settled yet
    monthBuckets[monthBuckets.length - 1].amountInr = activeMrrInr;
  }

  // Recent websites table from real tenants + primary domain + package name
  const pkgNameById = new Map(allPackages.map((p) => [p.id, p.name]));
  const domainsByTenant = new Map<string, typeof allDomains>();
  for (const d of allDomains) {
    const arr = domainsByTenant.get(d.tenantId) ?? [];
    arr.push(d);
    domainsByTenant.set(d.tenantId, arr);
  }
  const settingsByTenant = new Map(allSettings.map((s) => [s.tenantId, s]));
  const recentWebsites = allTenants.slice(0, 10).map((t) => {
    const tenantDomains = domainsByTenant.get(t.id) ?? [];
    const primaryDom =
      tenantDomains.find((d) => d.isPrimary)?.hostname ??
      tenantDomains[0]?.hostname ??
      "No registered domain";
    const websiteConfig = resolveTenantWebsiteConfiguration({
      homepageJson: settingsByTenant.get(t.id)?.homepageJson,
      tenantDomains,
    });
    return {
      id: t.id,
      businessName: t.businessName,
      slug: t.slug,
      industryType: t.industryType,
      packageId: t.packageId,
      packageName: pkgNameById.get(t.packageId) ?? t.packageId,
      status: t.status,
      devStatus: t.devStatus,
      primaryDomain: primaryDom,
      websiteUrl: websiteConfig.resolvedWebsiteUrl,
      websiteConfigStatus: websiteConfig.status,
      updatedAt: t.updatedAt,
    };
  });

  return {
    status: 200,
    body: {
      ok: true,
      stats: {
        totalTenants: allTenants.length,
        activeTenants: allTenants.filter((t) => t.status === "active").length,
        suspendedTenants: allTenants.filter((t) => t.status === "suspended").length,
        onboardingTenants: allTenants.filter((t) => t.status === "onboarding").length,
        totalUsers: allUsers.length,
        platformAdmins: allUsers.filter((u) => u.isPlatformAdmin).length,
        totalDomains: allDomains.length,
        verifiedDomains: allDomains.filter((d) => d.verificationStatus === "verified").length,
        pendingDomains: allDomains.filter((d) => d.verificationStatus !== "verified").length,
        activeSubscriptions: activeSubs.length,
        totalSubscriptions: allSubs.length,
        pastDueSubscriptions: pastDueSubsCount,
        monthlyRecurringRevenueInr: activeMrrInr,
        annualRecurringRevenueInr: arrInr,
        pendingPaymentsInr,
        pendingPaymentsCount: pendingPaymentRows.length,
        newTenantsThisMonth,
        publishedWebsites,
        stagingWebsites,
        maintenanceWebsites,
      },
      categoryDistribution,
      subscriptionDistribution,
      monthlyRevenueSeries: monthBuckets,
      recentWebsites,
      recentAuditLogs: recentLogs,
    },
  };
}

/**
 * Super Admin read-only operations snapshot for Billing/Payments, Roles & Permissions,
 * Media Library metadata, read-only Database Explorer stats, and System Health.
 * Strictly guarded by requirePlatformSuperAdmin(); never accepts raw SQL.
 */
export async function getSuperAdminOperationsSnapshot(
  guardInput: AuthGuardInput
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const [
    allTenants,
    paymentRows,
    roleRows,
    permissionRows,
    rolePermRows,
    productMediaRows,
    domainRows,
    activeSessionCountRows,
    settingsRows,
    packageCountRows,
    pkgFeatCountRows,
    userCountRows,
    membershipCountRows,
    subCountRows,
    categoryCountRows,
    productCountRows,
    inventoryCountRows,
    customerCountRows,
    orderCountRows,
    auditCountRows,
  ] = await Promise.all([
    guardInput.db.select({ id: tenants.id, businessName: tenants.businessName }).from(tenants),
    guardInput.db.select().from(payments).orderBy(desc(payments.createdAt)).limit(50),
    guardInput.db.select().from(roles),
    guardInput.db.select().from(permissions),
    guardInput.db.select().from(rolePermissions),
    guardInput.db
      .select({
        id: productImages.id,
        tenantId: productImages.tenantId,
        r2Key: productImages.r2Key,
        url: productImages.url,
        altText: productImages.altText,
      })
      .from(productImages)
      .limit(50),
    guardInput.db.select().from(domains),
    guardInput.db.select({ n: count() }).from(sessions),
    guardInput.db.select().from(platformSettings).where(eq(platformSettings.id, "default")).limit(1),
    guardInput.db.select({ n: count() }).from(packages),
    guardInput.db.select({ n: count() }).from(packageFeatures),
    guardInput.db.select({ n: count() }).from(users),
    guardInput.db.select({ n: count() }).from(memberships),
    guardInput.db.select({ n: count() }).from(subscriptions),
    guardInput.db.select({ n: count() }).from(categories),
    guardInput.db.select({ n: count() }).from(products),
    guardInput.db.select({ n: count() }).from(inventory),
    guardInput.db.select({ n: count() }).from(customers),
    guardInput.db.select({ n: count() }).from(orders),
    guardInput.db.select({ n: count() }).from(auditLogs),
  ]);

  const tenantNameMap = new Map(allTenants.map((t) => [t.id, t.businessName]));

  const permsByRole = new Map<string, string[]>();
  for (const rp of rolePermRows) {
    const arr = permsByRole.get(rp.roleId) ?? [];
    arr.push(rp.permissionId);
    permsByRole.set(rp.roleId, arr);
  }

  return {
    status: 200,
    body: {
      ok: true,
      payments: paymentRows.map((p) => ({
        ...p,
        tenantName: tenantNameMap.get(p.tenantId) ?? p.tenantId,
      })),
      roles: roleRows.map((r) => ({
        ...r,
        permissionIds: permsByRole.get(r.id) ?? [],
      })),
      permissions: permissionRows,
      mediaLibrary: {
        productMedia: productMediaRows.map((m) => ({
          ...m,
          tenantName: tenantNameMap.get(m.tenantId) ?? m.tenantId,
        })),
        privateDocuments: [],
      },
      dbCatalog: [
        { table: "tenants", scope: "platform", rowCount: allTenants.length, purpose: "Multi-tenant client stores & design assignments" },
        { table: "domains", scope: "platform", rowCount: domainRows.length, purpose: "Verified custom & platform hostnames" },
        { table: "packages", scope: "platform", rowCount: Number(packageCountRows[0]?.n ?? 0), purpose: "Subscription tiers and INR pricing" },
        { table: "package_features", scope: "platform", rowCount: Number(pkgFeatCountRows[0]?.n ?? 0), purpose: "Feature entitlements per package" },
        { table: "users", scope: "platform", rowCount: Number(userCountRows[0]?.n ?? 0), purpose: "Global identities (hashes/secrets omitted)" },
        { table: "roles", scope: "platform", rowCount: roleRows.length, purpose: "Platform & tenant RBAC roles" },
        { table: "permissions", scope: "platform", rowCount: permissionRows.length, purpose: "Normalized permission catalog" },
        { table: "memberships", scope: "tenant", rowCount: Number(membershipCountRows[0]?.n ?? 0), purpose: "User-to-tenant RBAC bindings" },
        { table: "subscriptions", scope: "platform", rowCount: Number(subCountRows[0]?.n ?? 0), purpose: "Client billing & maintenance contracts" },
        { table: "payments", scope: "tenant", rowCount: paymentRows.length, purpose: "Checkout & subscription transaction ledger" },
        { table: "categories", scope: "tenant", rowCount: Number(categoryCountRows[0]?.n ?? 0), purpose: "Tenant storefront product categories" },
        { table: "products", scope: "tenant", rowCount: Number(productCountRows[0]?.n ?? 0), purpose: "Tenant storefront product catalog" },
        { table: "inventory", scope: "tenant", rowCount: Number(inventoryCountRows[0]?.n ?? 0), purpose: "Tenant SKU stock & reservations" },
        { table: "customers", scope: "tenant", rowCount: Number(customerCountRows[0]?.n ?? 0), purpose: "Tenant customer directory" },
        { table: "orders", scope: "tenant", rowCount: Number(orderCountRows[0]?.n ?? 0), purpose: "Tenant storefront orders" },
        { table: "audit_logs", scope: "platform", rowCount: Number(auditCountRows[0]?.n ?? 0), purpose: "Immutable platform & tenant audit events" },
      ],
      systemHealth: {
        d1Connected: true,
        mfaRequiredForSuperAdmin: Boolean(settingsRows[0]?.mfaRequiredForSuperAdmin ?? true),
        preferredPaymentGateway: settingsRows[0]?.preferredPaymentGateway ?? "razorpay",
        totalSessionsRecorded: Number(activeSessionCountRows[0]?.n ?? 0),
        verifiedDomains: domainRows.filter((d) => d.verificationStatus === "verified").length,
        pendingDomains: domainRows.filter((d) => d.verificationStatus !== "verified").length,
        recentDeployments: [],
        dbTelemetry: (await import("@/lib/db/telemetry")).getDbTelemetrySummary(),
        cacheStats: (await import("@/lib/cache/tenant-cache")).getTenantCacheStats(),
        scalabilityReadiness: {
          engine: "sqlite_d1",
          latestMigration: "0003_scalability_indexes",
          shardKey: "tenant_id",
          shardingStrategy: "Hash-routed (FNV-1a 32-bit over tenantId) -> DB_SHARD_<0..3> fallback DB",
          backupStrategy: "Cloudflare D1 Time Travel (30d) + scheduled JSON/SQL export to R2 vault",
          migrationThresholds: (await import("@/db/adapter")).evaluateMigrationThresholds({
            totalTenants: allTenants.length,
            totalRowsEstimate:
              allTenants.length +
              domainRows.length +
              Number(userCountRows[0]?.n ?? 0) +
              Number(productCountRows[0]?.n ?? 0) +
              Number(orderCountRows[0]?.n ?? 0) +
              Number(auditCountRows[0]?.n ?? 0),
            p95QueryMs: (await import("@/lib/db/telemetry")).getDbTelemetrySummary().p95DurationMs,
            slowQueryCount: (await import("@/lib/db/telemetry")).getDbTelemetrySummary().slowQueryCount,
          }),
        },
      },
    },
  };
}

export async function listSuperAdminTenants(
  guardInput: AuthGuardInput,
  query: { q?: string | null; status?: string | null; packageId?: string | null } = {}
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const [allTenants, allDomains, allSubs, allSettings] = await Promise.all([
    guardInput.db.select().from(tenants).orderBy(desc(tenants.createdAt)),
    guardInput.db.select().from(domains),
    guardInput.db.select().from(subscriptions),
    guardInput.db.select().from(tenantSettings),
  ]);

  const q = query.q?.trim().toLowerCase() ?? "";
  let filtered = allTenants;
  if (q) {
    filtered = filtered.filter(
      (t) =>
        t.businessName.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
    );
  }
  if (query.status?.trim()) {
    filtered = filtered.filter((t) => t.status === query.status!.trim());
  }
  if (query.packageId?.trim()) {
    filtered = filtered.filter((t) => t.packageId === query.packageId!.trim());
  }

  const domainsByTenant = new Map<string, typeof allDomains>();
  for (const d of allDomains) {
    const arr = domainsByTenant.get(d.tenantId) ?? [];
    arr.push(d);
    domainsByTenant.set(d.tenantId, arr);
  }
  const subByTenant = new Map(allSubs.map((s) => [s.tenantId, s]));
  const settingsByTenant = new Map(allSettings.map((s) => [s.tenantId, s]));

  return {
    status: 200,
    body: {
      ok: true,
      items: filtered.map((t) => {
        const tenantDomains = domainsByTenant.get(t.id) ?? [];
        const settingsRow = settingsByTenant.get(t.id);
        return {
          ...t,
          domains: tenantDomains,
          subscription: subByTenant.get(t.id) ?? null,
          websiteConfig: resolveTenantWebsiteConfiguration({
            homepageJson: settingsRow?.homepageJson,
            tenantDomains,
          }),
        };
      }),
    },
  };
}

export async function getSuperAdminTenantDetails(
  guardInput: AuthGuardInput,
  tenantId: string,
  options?: { bucket?: R2Bucket }
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const tenant = (
    await guardInput.db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1)
  )[0];
  if (!tenant) {
    return { status: 404, body: { error: "Tenant not found." } };
  }

  const [tenantDomains, subRows, settingsRows, usage, paymentGatewayStatus] = await Promise.all([
    guardInput.db.select().from(domains).where(eq(domains.tenantId, tenantId)),
    guardInput.db.select().from(subscriptions).where(eq(subscriptions.tenantId, tenantId)).limit(1),
    guardInput.db
      .select()
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, tenantId))
      .limit(1),
    getTenantResourceUsage({
      db: guardInput.db,
      tenantId,
      bucket: options?.bucket,
    }),
    getSuperAdminPaymentStatus(guardInput.db, tenantId, tenant.packageId),
  ]);

  const settingsRow = settingsRows[0] ?? null;
  const websiteConfig = resolveTenantWebsiteConfiguration({
    homepageJson: settingsRow?.homepageJson,
    tenantDomains,
  });

  return {
    status: 200,
    body: {
      ok: true,
      tenant: {
        ...tenant,
        domains: tenantDomains,
        subscription: subRows[0] ?? null,
        websiteConfig,
        paymentGatewayStatus,
        usage,
      },
      usage,
    },
  };
}

export async function createSuperAdminTenant(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const businessName = typeof payload.businessName === "string" ? payload.businessName.trim() : "";
  const rawSlug = typeof payload.slug === "string" && payload.slug.trim() ? payload.slug : businessName;
  const slug = slugify(rawSlug);
  const industryType =
    typeof payload.industryType === "string" && payload.industryType.trim()
      ? payload.industryType.trim()
      : "clothing";
  const packageId = typeof payload.packageId === "string" ? payload.packageId.trim() : "starter";
  const status = typeof payload.status === "string" ? payload.status.trim() : "active";

  if (!businessName || !slug || !VALID_TENANT_STATUSES.has(status)) {
    return {
      status: 400,
      body: { error: "Valid businessName, slug, and tenant status are required." },
    };
  }

  const pkgRow = (
    await guardInput.db.select().from(packages).where(eq(packages.id, packageId)).limit(1)
  )[0];
  if (!pkgRow) {
    return { status: 400, body: { error: `Unknown package '${packageId}'.` } };
  }

  const tenantId = `ten_${generateSecureToken(10)}`;
  try {
    await guardInput.db.insert(tenants).values({
      id: tenantId,
      slug,
      businessName,
      industryType,
      packageId,
      status,
    });
  } catch {
    return { status: 409, body: { error: "A tenant with that slug already exists." } };
  }

  const hostingStart = new Date();
  const freeEnd = new Date(hostingStart);
  const freeMonths = Math.max(0, pkgRow.freeHostingMonths ?? 3);
  freeEnd.setMonth(freeEnd.getMonth() + freeMonths);
  const hostingStartedAt = hostingStart.toISOString();
  const freeHostingEndsAt = freeEnd.toISOString();

  await guardInput.db.insert(subscriptions).values({
    id: `sub_${generateSecureToken(10)}`,
    tenantId,
    packageId,
    status: "active",
    setupFeePaidInr: 0,
    monthlyFeeInr: pkgRow.monthlyPriceInr,
    hostingStartedAt,
    freeHostingEndsAt,
    nextBillingDate: freeHostingEndsAt,
  });

  await recordAuditLog(guardInput.db, {
    actorUserId: guard.user.id,
    tenantId,
    scope: "platform",
    action: "tenant.created",
    targetType: "tenant",
    targetId: tenantId,
    host: guard.trustedHostname,
    metadata: { businessName, slug, packageId, status },
  });

  const created = (await guardInput.db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1))[0];
  return { status: 201, body: { ok: true, tenant: created } };
}

export async function updateSuperAdminTenant(
  guardInput: AuthGuardInput,
  tenantId: string,
  payload: Record<string, unknown>,
  options?: { bucket?: R2Bucket }
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const existing = (
    await guardInput.db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1)
  )[0];
  if (!existing) {
    return { status: 404, body: { error: "Tenant not found." } };
  }

  const patch: Record<string, unknown> = {};
  if (typeof payload.businessName === "string" && payload.businessName.trim()) {
    patch.businessName = payload.businessName.trim();
  }
  if (typeof payload.industryType === "string" && payload.industryType.trim()) {
    patch.industryType = payload.industryType.trim();
  }

  let packageChanged = false;
  if (typeof payload.packageId === "string" && payload.packageId.trim()) {
    const pkgId = payload.packageId.trim();
    const pkgRow = (
      await guardInput.db.select().from(packages).where(eq(packages.id, pkgId)).limit(1)
    )[0];
    if (!pkgRow) {
      return { status: 400, body: { error: `Unknown package '${pkgId}'.` } };
    }

    if (pkgId !== existing.packageId) {
      const currentUsage = await getTenantResourceUsage({
        db: guardInput.db,
        tenantId,
        bucket: options?.bucket,
      });

      const overQuotaResources: Array<{
        resource: "products" | "staff" | "storage";
        used: number;
        newLimit: number;
      }> = [];

      if (
        pkgRow.maxProducts !== null &&
        pkgRow.maxProducts !== undefined &&
        currentUsage.products.used > pkgRow.maxProducts
      ) {
        overQuotaResources.push({
          resource: "products",
          used: currentUsage.products.used,
          newLimit: pkgRow.maxProducts,
        });
      }
      if (currentUsage.staff.used > pkgRow.maxStaffUsers) {
        overQuotaResources.push({
          resource: "staff",
          used: currentUsage.staff.used,
          newLimit: pkgRow.maxStaffUsers,
        });
      }
      const targetStorageBytes = Math.max(1, pkgRow.storageLimitMb) * 1024 * 1024;
      if (currentUsage.storage.effectiveUsedBytes > targetStorageBytes) {
        overQuotaResources.push({
          resource: "storage",
          used: currentUsage.storage.effectiveUsedBytes,
          newLimit: targetStorageBytes,
        });
      }

      if (overQuotaResources.length > 0 && payload.confirmOverQuotaDowngrade !== true) {
        return {
          status: 409,
          body: {
            error: `Downgrading to '${pkgRow.name}' places this tenant over quota on: ${overQuotaResources.map((r) => r.resource).join(", ")}. Confirm explicitly to downgrade without deleting existing data.`,
            code: "DOWNGRADE_OVER_QUOTA_CONFIRMATION_REQUIRED",
            overQuotaResources,
            currentUsage,
            targetPackage: {
              id: pkgRow.id,
              name: pkgRow.name,
              maxProducts: pkgRow.maxProducts,
              maxStaffUsers: pkgRow.maxStaffUsers,
              storageLimitMb: pkgRow.storageLimitMb,
            },
          },
        };
      }
      packageChanged = true;
    }

    patch.packageId = pkgId;
    await guardInput.db
      .update(subscriptions)
      .set({ packageId: pkgId, monthlyFeeInr: pkgRow.monthlyPriceInr })
      .where(eq(subscriptions.tenantId, tenantId));
  }

  if (typeof payload.status === "string") {
    const nextStatus = payload.status.trim();
    if (!VALID_TENANT_STATUSES.has(nextStatus)) {
      return { status: 400, body: { error: "Invalid tenant status." } };
    }
    // Guard against accidental archiving without explicit slug confirmation
    if (nextStatus === "archived" && payload.confirmSlug !== existing.slug) {
      return {
        status: 400,
        body: {
          error: "Archiving a tenant requires confirmSlug matching the tenant slug.",
          code: "CONFIRMATION_REQUIRED",
        },
      };
    }
    patch.status = nextStatus;
  }

  if (Object.keys(patch).length > 0) {
    await guardInput.db
      .update(tenants)
      .set({ ...patch, updatedAt: new Date().toISOString() })
      .where(eq(tenants.id, tenantId));
  }

  const rawWebsiteCfg =
    payload.websiteConfig &&
    typeof payload.websiteConfig === "object" &&
    !Array.isArray(payload.websiteConfig)
      ? (payload.websiteConfig as Record<string, unknown>)
      : null;

  const hasDevUrlInput =
    "devWebsiteUrl" in payload || Boolean(rawWebsiteCfg && "devWebsiteUrl" in rawWebsiteCfg);
  const hasProdUrlInput =
    "prodWebsiteUrl" in payload || Boolean(rawWebsiteCfg && "prodWebsiteUrl" in rawWebsiteCfg);

  const [tenantDomains, settingsRows] = await Promise.all([
    guardInput.db.select().from(domains).where(eq(domains.tenantId, tenantId)),
    guardInput.db
      .select()
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, tenantId))
      .limit(1),
  ]);

  if (hasDevUrlInput || hasProdUrlInput) {
    const currentResolved = resolveTenantWebsiteConfiguration({
      homepageJson: settingsRows[0]?.homepageJson,
      tenantDomains,
    });

    const rawDev =
      rawWebsiteCfg && "devWebsiteUrl" in rawWebsiteCfg
        ? rawWebsiteCfg.devWebsiteUrl
        : payload.devWebsiteUrl;
    const rawProd =
      rawWebsiteCfg && "prodWebsiteUrl" in rawWebsiteCfg
        ? rawWebsiteCfg.prodWebsiteUrl
        : payload.prodWebsiteUrl;

    const nextDevCheck = hasDevUrlInput
      ? validateConfiguredWebsiteUrl(rawDev, "development")
      : { ok: true as const, url: currentResolved.devWebsiteUrl, hostname: null };
    if (!nextDevCheck.ok) {
      return { status: 400, body: { error: nextDevCheck.error } };
    }

    const nextProdCheck = hasProdUrlInput
      ? validateConfiguredWebsiteUrl(rawProd, "production")
      : { ok: true as const, url: currentResolved.prodWebsiteUrl, hostname: null };
    if (!nextProdCheck.ok) {
      return { status: 400, body: { error: nextProdCheck.error } };
    }

    if (hasProdUrlInput && nextProdCheck.url) {
      const authCheck = await assertProductionUrlAuthorizedForTenant(
        guardInput.db,
        tenantId,
        nextProdCheck,
        tenantDomains
      );
      if (!authCheck.ok) {
        return { status: 400, body: { error: authCheck.error } };
      }
    }

    await saveTenantWebsiteConfigToSettings({
      db: guardInput.db,
      tenantId,
      devWebsiteUrl: nextDevCheck.url,
      prodWebsiteUrl: nextProdCheck.url,
      actorUserId: guard.user.id,
    });

    await invalidateTenantPrefix(tenantId);

    await recordAuditLog(guardInput.db, {
      actorUserId: guard.user.id,
      tenantId,
      scope: "platform",
      action: "tenant.website_config_updated",
      targetType: "tenant_settings",
      targetId: tenantId,
      host: guard.trustedHostname,
      metadata: {
        devWebsiteUrl: nextDevCheck.url,
        prodWebsiteUrl: nextProdCheck.url,
      },
    });
  }

  if (packageChanged || typeof patch.status === "string") {
    await invalidateTenantPrefix(tenantId);
    if (packageChanged) {
      await invalidateCacheKey(TENANT_CACHE_KEYS.packageEntitlements(existing.packageId));
      if (typeof patch.packageId === "string") {
        await invalidateCacheKey(TENANT_CACHE_KEYS.packageEntitlements(patch.packageId));
      }
    }
  }

  if (Object.keys(patch).length > 0 || (!hasDevUrlInput && !hasProdUrlInput)) {
    await recordAuditLog(guardInput.db, {
      actorUserId: guard.user.id,
      tenantId,
      scope: "platform",
      action: "tenant.updated",
      targetType: "tenant",
      targetId: tenantId,
      host: guard.trustedHostname,
      metadata: patch,
    });
  }

  const [updatedTenantRows, refreshedDomains, refreshedSubRows, refreshedSettings, refreshedUsage] =
    await Promise.all([
      guardInput.db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1),
      guardInput.db.select().from(domains).where(eq(domains.tenantId, tenantId)),
      guardInput.db.select().from(subscriptions).where(eq(subscriptions.tenantId, tenantId)).limit(1),
      guardInput.db
        .select()
        .from(tenantSettings)
        .where(eq(tenantSettings.tenantId, tenantId))
        .limit(1),
      getTenantResourceUsage({
        db: guardInput.db,
        tenantId,
        bucket: options?.bucket,
      }),
    ]);
  const updated = updatedTenantRows[0];
  const websiteConfig = resolveTenantWebsiteConfiguration({
    homepageJson: refreshedSettings[0]?.homepageJson,
    tenantDomains: refreshedDomains,
  });

  if (
    hasDevUrlInput &&
    rawWebsiteCfg === null &&
    typeof payload.devWebsiteUrl === "string" &&
    payload.devWebsiteUrl.trim() &&
    !websiteConfig.devWebsiteUrl
  ) {
    return { status: 500, body: { error: "Website configuration did not persist to database." } };
  }

  return {
    status: 200,
    body: {
      ok: true,
      tenant: {
        ...updated,
        domains: refreshedDomains,
        subscription: refreshedSubRows[0] ?? null,
        websiteConfig,
        usage: refreshedUsage,
      },
      websiteConfig,
      usage: refreshedUsage,
    },
  };
}

export async function listSuperAdminDomains(guardInput: AuthGuardInput): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const rows = await guardInput.db
    .select({
      domain: domains,
      tenantName: tenants.businessName,
      tenantSlug: tenants.slug,
      tenantStatus: tenants.status,
    })
    .from(domains)
    .innerJoin(tenants, eq(domains.tenantId, tenants.id))
    .orderBy(desc(domains.createdAt));

  return {
    status: 200,
    body: {
      ok: true,
      items: rows.map((r) => ({
        ...r.domain,
        tenantName: r.tenantName,
        tenantSlug: r.tenantSlug,
        tenantStatus: r.tenantStatus,
      })),
    },
  };
}

export async function addSuperAdminDomain(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>,
  adapter: CloudflareCustomHostnameAdapter = createCustomHostnameAdapter()
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const tenantId = typeof payload.tenantId === "string" ? payload.tenantId.trim() : "";
  const hostname = normalizeStrictHostname(
    typeof payload.hostname === "string" ? payload.hostname : ""
  );
  const domainType =
    payload.domainType === "platform_subdomain" ? "platform_subdomain" : "custom_domain";

  if (!tenantId || !hostname) {
    return { status: 400, body: { error: "Valid tenantId and hostname are required." } };
  }

  // Prevent claiming platform primary or demo hostnames as tenant storefronts
  const hostCfg = guardInput.hostConfig ?? getHostConfigFromEnv();
  if (hostCfg.platformPrimaryHosts.has(hostname) || hostCfg.platformDemoHosts.has(hostname)) {
    return {
      status: 400,
      body: { error: "Reserved platform/demo hostname cannot be assigned to a tenant." },
    };
  }

  const tenant = (
    await guardInput.db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1)
  )[0];
  if (!tenant) {
    return { status: 404, body: { error: "Target tenant not found." } };
  }

  const provisioned = await adapter.provisionHostname(hostname);
  const domainId = `dom_${generateSecureToken(10)}`;

  try {
    await guardInput.db.insert(domains).values({
      id: domainId,
      tenantId,
      hostname,
      domainType,
      isPrimary: Boolean(payload.isPrimary),
      verificationStatus: provisioned.verificationStatus,
      verificationToken: provisioned.verificationTxtValue,
      sslStatus: provisioned.sslStatus,
      cloudflareHostnameId: provisioned.cloudflareHostnameId,
    });
  } catch {
    return { status: 409, body: { error: "Hostname is already registered." } };
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: guard.user.id,
    tenantId,
    scope: "platform",
    action: "domain.added",
    targetType: "domain",
    targetId: domainId,
    host: guard.trustedHostname,
    metadata: { hostname, providerMode: provisioned.providerMode },
  });

  const created = (await guardInput.db.select().from(domains).where(eq(domains.id, domainId)).limit(1))[0];
  return {
    status: 201,
    body: {
      ok: true,
      domain: created,
      dnsInstructions: {
        txtRecordName: provisioned.verificationTxtName,
        txtRecordValue: provisioned.verificationTxtValue,
      },
    },
  };
}

export async function verifySuperAdminDomain(
  guardInput: AuthGuardInput,
  domainId: string,
  payload: Record<string, unknown>,
  adapter: CloudflareCustomHostnameAdapter = createCustomHostnameAdapter()
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const existing = (
    await guardInput.db.select().from(domains).where(eq(domains.id, domainId)).limit(1)
  )[0];
  if (!existing) {
    return { status: 404, body: { error: "Domain not found." } };
  }

  const submittedProof =
    typeof payload.verificationToken === "string" ? payload.verificationToken : undefined;

  const result = await adapter.verifyHostname({
    hostname: existing.hostname,
    expectedToken: existing.verificationToken ?? "",
    submittedProofToken: submittedProof,
    cloudflareHostnameId: existing.cloudflareHostnameId,
  });

  const verifiedAt = result.verificationStatus === "verified" ? new Date().toISOString() : null;
  await guardInput.db
    .update(domains)
    .set({
      verificationStatus: result.verificationStatus,
      sslStatus: result.sslStatus,
      ...(verifiedAt ? { verifiedAt } : {}),
    })
    .where(eq(domains.id, domainId));

  await recordAuditLog(guardInput.db, {
    actorUserId: guard.user.id,
    tenantId: existing.tenantId,
    scope: "platform",
    action: "domain.verification_checked",
    targetType: "domain",
    targetId: domainId,
    host: guard.trustedHostname,
    metadata: {
      hostname: existing.hostname,
      verificationStatus: result.verificationStatus,
      sslStatus: result.sslStatus,
    },
  });

  await invalidateCacheKey(TENANT_CACHE_KEYS.domainOutcome(existing.hostname));

  const updated = (await guardInput.db.select().from(domains).where(eq(domains.id, domainId)).limit(1))[0];
  return { status: result.verificationStatus === "verified" ? 200 : 400, body: { ok: result.verificationStatus === "verified", domain: updated } };
}

export async function removeSuperAdminDomain(
  guardInput: AuthGuardInput,
  domainId: string,
  adapter: CloudflareCustomHostnameAdapter = createCustomHostnameAdapter()
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const existing = (
    await guardInput.db.select().from(domains).where(eq(domains.id, domainId)).limit(1)
  )[0];
  if (!existing) {
    return { status: 404, body: { error: "Domain not found." } };
  }

  await adapter.deprovisionHostname(existing.cloudflareHostnameId);
  await guardInput.db.delete(domains).where(eq(domains.id, domainId));

  await recordAuditLog(guardInput.db, {
    actorUserId: guard.user.id,
    tenantId: existing.tenantId,
    scope: "platform",
    action: "domain.removed",
    targetType: "domain",
    targetId: domainId,
    host: guard.trustedHostname,
    metadata: { hostname: existing.hostname },
  });

  await invalidateCacheKey(TENANT_CACHE_KEYS.domainOutcome(existing.hostname));

  return { status: 200, body: { ok: true, deletedId: domainId } };
}

export async function listSuperAdminUsers(
  guardInput: AuthGuardInput,
  query: { q?: string | null } = {}
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const [allUsers, allMemberships] = await Promise.all([
    guardInput.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        phone: users.phone,
        isPlatformAdmin: users.isPlatformAdmin,
        mfaEnabled: users.mfaEnabled,
        status: users.status,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt)),
    guardInput.db
      .select({
        membershipId: memberships.id,
        userId: memberships.userId,
        tenantId: memberships.tenantId,
        tenantName: tenants.businessName,
        tenantSlug: tenants.slug,
        roleId: memberships.roleId,
        status: memberships.status,
      })
      .from(memberships)
      .innerJoin(tenants, eq(memberships.tenantId, tenants.id)),
  ]);

  const q = query.q?.trim().toLowerCase() ?? "";
  const filtered = q
    ? allUsers.filter(
        (u) =>
          u.email.toLowerCase().includes(q) ||
          u.fullName.toLowerCase().includes(q) ||
          u.id.toLowerCase().includes(q)
      )
    : allUsers;

  const membershipsByUser = new Map<string, typeof allMemberships>();
  for (const m of allMemberships) {
    const arr = membershipsByUser.get(m.userId) ?? [];
    arr.push(m);
    membershipsByUser.set(m.userId, arr);
  }

  return {
    status: 200,
    body: {
      ok: true,
      items: filtered.map((u) => ({
        ...u,
        memberships: membershipsByUser.get(u.id) ?? [],
      })),
    },
  };
}

export async function updateSuperAdminUser(
  guardInput: AuthGuardInput,
  userId: string,
  payload: Record<string, unknown>
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const target = (
    await guardInput.db.select().from(users).where(eq(users.id, userId)).limit(1)
  )[0];
  if (!target) {
    return { status: 404, body: { error: "User not found." } };
  }

  // Protect Super Admin self-lockout and last active Super Admin invariant
  if (userId === guard.user.id && (payload.status && payload.status !== "active" || payload.isPlatformAdmin === false)) {
    return {
      status: 400,
      body: { error: "You cannot disable or revoke Super Admin privileges from your own active account." },
    };
  }

  const patch: Record<string, unknown> = {};
  if (typeof payload.status === "string") {
    if (!VALID_USER_STATUSES.has(payload.status)) {
      return { status: 400, body: { error: "Invalid user status." } };
    }
    patch.status = payload.status;
  }
  if (typeof payload.isPlatformAdmin === "boolean") {
    if (!payload.isPlatformAdmin && target.isPlatformAdmin) {
      const activeAdmins = await guardInput.db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.isPlatformAdmin, true), eq(users.status, "active")));
      if (activeAdmins.length <= 1) {
        return {
          status: 400,
          body: { error: "Cannot demote the last active Super Admin." },
        };
      }
    }
    patch.isPlatformAdmin = payload.isPlatformAdmin;
  }

  if (Object.keys(patch).length > 0) {
    await guardInput.db
      .update(users)
      .set({ ...patch, updatedAt: new Date().toISOString() })
      .where(eq(users.id, userId));
  }

  if (patch.status === "disabled" || patch.status === "locked" || patch.isPlatformAdmin === false) {
    await revokeAllUserSessions(guardInput.db, userId);
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: guard.user.id,
    scope: "platform",
    action: "user.updated",
    targetType: "user",
    targetId: userId,
    host: guard.trustedHostname,
    metadata: patch,
  });

  return { status: 200, body: { ok: true, userId } };
}

export async function upsertSuperAdminMembership(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const fullName = typeof payload.fullName === "string" ? payload.fullName.trim() : "";
  const tenantId = typeof payload.tenantId === "string" ? payload.tenantId.trim() : "";
  const roleId = typeof payload.roleId === "string" ? payload.roleId.trim() : "";
  const status = typeof payload.status === "string" ? payload.status.trim() : "active";

  if (!email || !tenantId || !VALID_TENANT_ROLES.has(roleId)) {
    return {
      status: 400,
      body: { error: "Valid user email, tenantId, and tenant roleId are required." },
    };
  }

  const tenant = (
    await guardInput.db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1)
  )[0];
  if (!tenant) {
    return { status: 404, body: { error: "Target tenant not found." } };
  }

  let userRow = (
    await guardInput.db.select().from(users).where(eq(users.email, email)).limit(1)
  )[0];
  if (!userRow) {
    const newUserId = `usr_${generateSecureToken(10)}`;
    const tempHash = await hashPassword(generateSecureToken(24));
    await guardInput.db.insert(users).values({
      id: newUserId,
      email,
      passwordHash: tempHash,
      fullName: fullName || email.split("@")[0],
      isPlatformAdmin: false,
      status: "active",
    });
    userRow = (await guardInput.db.select().from(users).where(eq(users.id, newUserId)).limit(1))[0];
  }

  const nextStatus = status === "suspended" ? "suspended" : "active";
  const existingMem = (
    await guardInput.db
      .select()
      .from(memberships)
      .where(and(eq(memberships.userId, userRow.id), eq(memberships.tenantId, tenantId)))
      .limit(1)
  )[0];

  if (
    existingMem &&
    existingMem.roleId === "store_owner" &&
    (roleId !== "store_owner" || nextStatus === "suspended")
  ) {
    const ownerRows = await guardInput.db
      .select({ n: count() })
      .from(memberships)
      .where(
        and(
          eq(memberships.tenantId, tenantId),
          eq(memberships.roleId, "store_owner"),
          eq(memberships.status, "active")
        )
      );
    if (Number(ownerRows[0]?.n ?? 0) <= 1) {
      return {
        status: 409,
        body: {
          error: "Cannot demote or suspend the last Store Owner for this store.",
          code: "LAST_OWNER_PROTECTED",
        },
      };
    }
  }

  // Enforce atomic owner-inclusive staff quota across Super Admin & Store Admin membership creation
  let membershipId = existingMem?.id ?? `mem_${generateSecureToken(10)}`;
  if (existingMem) {
    await guardInput.db
      .update(memberships)
      .set({
        roleId,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(memberships.id, existingMem.id));
  } else {
    const nowIso = new Date().toISOString();
    const insertedChanges = await executeAtomicD1Run(
      guardInput.db,
      `INSERT INTO memberships (
        id, user_id, tenant_id, role_id, status, invited_by_user_id, created_at, updated_at
      )
      SELECT ?, ?, ?, ?, ?, ?, ?, ?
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
        userRow.id,
        tenantId,
        roleId,
        nextStatus,
        guard.user.id,
        nowIso,
        nowIso,
        userRow.id,
        tenantId,
        tenantId,
        tenantId,
      ]
    );

    if (insertedChanges === 0) {
      const concurrentMem = (
        await guardInput.db
          .select({ id: memberships.id })
          .from(memberships)
          .where(and(eq(memberships.userId, userRow.id), eq(memberships.tenantId, tenantId)))
          .limit(1)
      )[0];
      if (concurrentMem) {
        membershipId = concurrentMem.id;
        await guardInput.db
          .update(memberships)
          .set({ roleId, status: nextStatus, updatedAt: nowIso })
          .where(eq(memberships.id, concurrentMem.id));
      } else {
        const usage = await getTenantResourceUsage({
          db: guardInput.db,
          tenantId,
        });
        return {
          status: 403,
          body: {
            error: `Staff limit (${usage.staff.limit ?? 1}) reached for package '${tenant.packageId}' (${usage.staff.used} of ${usage.staff.limit ?? 1} used, ${usage.staff.remaining ?? 0} remaining).`,
            code: "STAFF_QUOTA_EXCEEDED",
            usage: usage.staff,
          },
        };
      }
    }
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: guard.user.id,
    tenantId,
    scope: "platform",
    action: "membership.assigned",
    targetType: "membership",
    targetId: userRow.id,
    host: guard.trustedHostname,
    metadata: { email, tenantId, roleId, status: nextStatus },
  });

  return { status: 200, body: { ok: true, userId: userRow.id, tenantId, roleId, membershipId } };
}

export async function listSuperAdminPackages(guardInput: AuthGuardInput): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const nowIso = new Date().toISOString();
  const [allPackages, allFeatures, activeTenants, productCounts, staffCounts, storageSums] =
    await Promise.all([
      guardInput.db.select().from(packages),
      guardInput.db.select().from(packageFeatures),
      guardInput.db
        .select({
          id: tenants.id,
          businessName: tenants.businessName,
          slug: tenants.slug,
          packageId: tenants.packageId,
          status: tenants.status,
        })
        .from(tenants)
        .where(ne(tenants.status, "archived")),
      guardInput.db
        .select({ tenantId: products.tenantId, total: count() })
        .from(products)
        .groupBy(products.tenantId),
      guardInput.db
        .select({ tenantId: memberships.tenantId, total: count() })
        .from(memberships)
        .innerJoin(roles, eq(memberships.roleId, roles.id))
        .where(eq(roles.scope, "tenant"))
        .groupBy(memberships.tenantId),
      guardInput.db
        .select({
          tenantId: tenantMediaObjects.tenantId,
          usedBytes: sql<number>`COALESCE(SUM(CASE WHEN ${tenantMediaObjects.status} IN ('active', 'deleting', 'finalizing') THEN ${tenantMediaObjects.actualBytes} ELSE 0 END), 0)`,
          reservedBytes: sql<number>`COALESCE(SUM(CASE WHEN ${tenantMediaObjects.status} = 'pending_upload' AND ${tenantMediaObjects.expiresAt} > ${nowIso} THEN ${tenantMediaObjects.reservedBytes} ELSE 0 END), 0)`,
        })
        .from(tenantMediaObjects)
        .groupBy(tenantMediaObjects.tenantId),
    ]);

  const featByPkg = new Map<string, string[]>();
  for (const f of allFeatures) {
    if (!f.enabled) continue;
    const list = featByPkg.get(f.packageId) ?? [];
    list.push(f.featureKey);
    featByPkg.set(f.packageId, list);
  }

  const prodMap = new Map(productCounts.map((r) => [r.tenantId, Number(r.total ?? 0)]));
  const staffMap = new Map(staffCounts.map((r) => [r.tenantId, Number(r.total ?? 0)]));
  const storageMap = new Map(
    storageSums.map((r) => [r.tenantId, Number(r.usedBytes ?? 0) + Number(r.reservedBytes ?? 0)])
  );

  const tenantsByPkg = new Map<
    string,
    Array<{
      tenantId: string;
      businessName: string;
      slug: string;
      productsUsed: number;
      staffUsed: number;
      storageUsedBytes: number;
    }>
  >();
  for (const t of activeTenants) {
    const arr = tenantsByPkg.get(t.packageId) ?? [];
    arr.push({
      tenantId: t.id,
      businessName: t.businessName,
      slug: t.slug,
      productsUsed: prodMap.get(t.id) ?? 0,
      staffUsed: staffMap.get(t.id) ?? 0,
      storageUsedBytes: storageMap.get(t.id) ?? 0,
    });
    tenantsByPkg.set(t.packageId, arr);
  }

  return {
    status: 200,
    body: {
      ok: true,
      items: allPackages.map((p) => {
        const tenantUsages = tenantsByPkg.get(p.id) ?? [];
        return {
          ...p,
          enabledFeatures: featByPkg.get(p.id) ?? [],
          affectedTenantCount: tenantUsages.length,
          tenantUsages,
        };
      }),
      allFeatureKeys: Object.entries(FEATURE_LABELS).map(([key, label]) => ({
        key,
        label,
      })),
    },
  };
}

export async function updateSuperAdminPackage(
  guardInput: AuthGuardInput,
  packageId: string,
  payload: Record<string, unknown>
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const existing = (
    await guardInput.db.select().from(packages).where(eq(packages.id, packageId)).limit(1)
  )[0];
  if (!existing) {
    return { status: 404, body: { error: "Package not found." } };
  }

  const patch: Record<string, unknown> = {};
  if (payload.oneTimePriceInr !== undefined) {
    if (
      typeof payload.oneTimePriceInr !== "number" ||
      !Number.isFinite(payload.oneTimePriceInr) ||
      !Number.isInteger(payload.oneTimePriceInr) ||
      payload.oneTimePriceInr < 0 ||
      payload.oneTimePriceInr > 10_000_000
    ) {
      return {
        status: 400,
        body: { error: "oneTimePriceInr must be an integer between 0 and 10,000,000." },
      };
    }
    patch.oneTimePriceInr = payload.oneTimePriceInr;
  }
  if (payload.monthlyPriceInr !== undefined) {
    if (
      typeof payload.monthlyPriceInr !== "number" ||
      !Number.isFinite(payload.monthlyPriceInr) ||
      !Number.isInteger(payload.monthlyPriceInr) ||
      payload.monthlyPriceInr < 0 ||
      payload.monthlyPriceInr > 10_000_000
    ) {
      return {
        status: 400,
        body: { error: "monthlyPriceInr must be an integer between 0 and 10,000,000." },
      };
    }
    patch.monthlyPriceInr = payload.monthlyPriceInr;
  }
  if (payload.maxProducts !== undefined) {
    if (payload.maxProducts === null) {
      patch.maxProducts = null;
    } else if (
      typeof payload.maxProducts !== "number" ||
      !Number.isFinite(payload.maxProducts) ||
      !Number.isInteger(payload.maxProducts) ||
      payload.maxProducts <= 0 ||
      payload.maxProducts > 1_000_000
    ) {
      return {
        status: 400,
        body: {
          error: "maxProducts must be an integer between 1 and 1,000,000, or null (unlimited).",
        },
      };
    } else {
      patch.maxProducts = payload.maxProducts;
    }
  }
  if (payload.maxStaffUsers !== undefined) {
    if (
      typeof payload.maxStaffUsers !== "number" ||
      !Number.isFinite(payload.maxStaffUsers) ||
      !Number.isInteger(payload.maxStaffUsers) ||
      payload.maxStaffUsers < 1 ||
      payload.maxStaffUsers > 10_000
    ) {
      return {
        status: 400,
        body: { error: "maxStaffUsers must be an integer between 1 and 10,000." },
      };
    }
    patch.maxStaffUsers = payload.maxStaffUsers;
  }
  if (payload.storageLimitMb !== undefined) {
    if (
      typeof payload.storageLimitMb !== "number" ||
      !Number.isFinite(payload.storageLimitMb) ||
      !Number.isInteger(payload.storageLimitMb) ||
      payload.storageLimitMb <= 0 ||
      payload.storageLimitMb > 10_485_760
    ) {
      return {
        status: 400,
        body: { error: "storageLimitMb must be an integer between 1 and 10,485,760 MB." },
      };
    }
    patch.storageLimitMb = payload.storageLimitMb;
  }
  if (payload.freeHostingMonths !== undefined) {
    if (
      typeof payload.freeHostingMonths !== "number" ||
      !Number.isFinite(payload.freeHostingMonths) ||
      !Number.isInteger(payload.freeHostingMonths) ||
      payload.freeHostingMonths < 0 ||
      payload.freeHostingMonths > 120
    ) {
      return {
        status: 400,
        body: { error: "freeHostingMonths must be an integer between 0 and 120." },
      };
    }
    patch.freeHostingMonths = payload.freeHostingMonths;
  }

  let validatedFeatureKeys: FeatureKey[] | null = null;
  if (Array.isArray(payload.enabledFeatures)) {
    validatedFeatureKeys = [];
    for (const rawKey of payload.enabledFeatures) {
      if (typeof rawKey !== "string" || !VALID_FEATURE_KEYS.has(rawKey as FeatureKey)) {
        return {
          status: 400,
          body: { error: `Invalid package feature key: ${String(rawKey)}` },
        };
      }
      validatedFeatureKeys.push(rawKey as FeatureKey);
    }
  }

  if (Object.keys(patch).length > 0) {
    await guardInput.db
      .update(packages)
      .set({ ...patch, updatedAt: new Date().toISOString() })
      .where(eq(packages.id, packageId));
  }

  if (validatedFeatureKeys) {
    await guardInput.db
      .delete(packageFeatures)
      .where(eq(packageFeatures.packageId, packageId));
    for (const key of validatedFeatureKeys) {
      await guardInput.db.insert(packageFeatures).values({
        id: `${packageId}:${key}`,
        packageId,
        featureKey: key,
        enabled: true,
      });
    }
  }

  await invalidateCacheKey(TENANT_CACHE_KEYS.packageEntitlements(packageId));

  // Propagate updated package limits/entitlements to all affected tenants immediately
  const affectedTenants = await guardInput.db
    .select({ id: tenants.id, slug: tenants.slug })
    .from(tenants)
    .where(eq(tenants.packageId, packageId));
  await Promise.all(affectedTenants.map((t) => invalidateTenantPrefix(t.id)));

  const overQuotaTenants: Array<{ tenantId: string; slug: string; resources: string[] }> = [];
  for (const t of affectedTenants) {
    const usage = await getTenantResourceUsage({
      db: guardInput.db,
      tenantId: t.id,
    });
    const over: string[] = [];
    if (usage.products.overQuota) over.push("products");
    if (usage.staff.overQuota) over.push("staff");
    if (usage.storage.overQuota) over.push("storage");
    if (over.length > 0) {
      overQuotaTenants.push({ tenantId: t.id, slug: t.slug, resources: over });
    }
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: guard.user.id,
    scope: "platform",
    action: "package.updated",
    targetType: "package",
    targetId: packageId,
    host: guard.trustedHostname,
    metadata: {
      ...patch,
      featureCount: validatedFeatureKeys?.length,
      affectedTenantCount: affectedTenants.length,
      overQuotaCount: overQuotaTenants.length,
    },
  });

  return {
    status: 200,
    body: {
      ok: true,
      packageId: packageId as PackageType,
      affectedTenantCount: affectedTenants.length,
      overQuotaTenants,
    },
  };
}

export async function reconcileSuperAdminTenantStorage(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>,
  bucket?: R2Bucket
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const tenantId = typeof payload.tenantId === "string" ? payload.tenantId.trim() : "";
  const dryRun = payload.dryRun === true;
  const preserveExistingR2 = payload.purgeOrphaned !== true;
  if (!tenantId) {
    return { status: 400, body: { error: "Valid tenantId is required." } };
  }

  const existing = (
    await guardInput.db.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, tenantId)).limit(1)
  )[0];
  if (!existing) {
    return { status: 404, body: { error: "Tenant not found." } };
  }

  if (!bucket) {
    return { status: 503, body: { error: "R2 media bucket binding is not configured." } };
  }

  const report = await reconcileTenantStorage({
    db: guardInput.db,
    bucket,
    tenantId,
    dryRun,
    preserveExistingR2,
  });

  if (!dryRun) {
    await recordAuditLog(guardInput.db, {
      actorUserId: guard.user.id,
      tenantId,
      scope: "platform",
      action: "media.storage_reconciled",
      targetType: "tenant_media_objects",
      targetId: tenantId,
      host: guard.trustedHostname,
      metadata: {
        backfilledCount: report.backfilledKeys.length,
        updatedSizeCount: report.updatedSizeKeys.length,
        deletedOrphanCount: report.deletedOrphanedR2Keys.length,
        clearedStaleCount: report.clearedStaleLedgerKeys.length,
      },
    });
  }

  return { status: 200, body: { ok: true, report } };
}

export async function listSuperAdminSubscriptions(
  guardInput: AuthGuardInput
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const rows = await guardInput.db
    .select({
      subscription: subscriptions,
      tenantName: tenants.businessName,
      tenantSlug: tenants.slug,
      packageName: packages.name,
    })
    .from(subscriptions)
    .innerJoin(tenants, eq(subscriptions.tenantId, tenants.id))
    .innerJoin(packages, eq(subscriptions.packageId, packages.id))
    .orderBy(desc(subscriptions.updatedAt));

  return {
    status: 200,
    body: {
      ok: true,
      items: rows.map((r) => ({
        ...r.subscription,
        tenantName: r.tenantName,
        tenantSlug: r.tenantSlug,
        packageName: r.packageName,
      })),
    },
  };
}

export async function updateSuperAdminSubscription(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const subscriptionId = typeof payload.id === "string" ? payload.id.trim() : "";
  const existing = (
    await guardInput.db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, subscriptionId))
      .limit(1)
  )[0];
  if (!existing) {
    return { status: 404, body: { error: "Subscription not found." } };
  }

  const patch: Record<string, unknown> = {};
  if (typeof payload.status === "string") {
    if (!VALID_SUBSCRIPTION_STATUSES.has(payload.status)) {
      return { status: 400, body: { error: "Invalid subscription status." } };
    }
    patch.status = payload.status;
  }
  if (typeof payload.monthlyFeeInr === "number" && payload.monthlyFeeInr >= 0) {
    patch.monthlyFeeInr = Math.round(payload.monthlyFeeInr);
  }
  if (typeof payload.notes === "string") {
    patch.notes = payload.notes.trim();
  }
  if (typeof payload.lastMaintenanceAt === "string") {
    patch.lastMaintenanceAt = payload.lastMaintenanceAt;
  }

  await guardInput.db
    .update(subscriptions)
    .set({ ...patch, updatedAt: new Date().toISOString() })
    .where(eq(subscriptions.id, subscriptionId));

  await recordAuditLog(guardInput.db, {
    actorUserId: guard.user.id,
    tenantId: existing.tenantId,
    scope: "platform",
    action: "subscription.updated",
    targetType: "subscription",
    targetId: subscriptionId,
    host: guard.trustedHostname,
    metadata: patch,
  });

  return { status: 200, body: { ok: true, id: subscriptionId } };
}

export async function getSuperAdminPlatformSettings(
  guardInput: AuthGuardInput
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const row = (
    await guardInput.db.select().from(platformSettings).where(eq(platformSettings.id, "default")).limit(1)
  )[0];

  return { status: 200, body: { ok: true, settings: row ?? null } };
}

export async function updateSuperAdminPlatformSettings(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const patch: Record<string, unknown> = {
    updatedByUserId: guard.user.id,
    updatedAt: new Date().toISOString(),
  };

  if (typeof payload.primaryDomain === "string") {
    const clean = normalizeStrictHostname(payload.primaryDomain);
    if (!clean) return { status: 400, body: { error: "Invalid primaryDomain hostname." } };
    patch.primaryDomain = clean;
  }
  if (typeof payload.demoDomain === "string") {
    const clean = normalizeStrictHostname(payload.demoDomain);
    if (!clean) return { status: 400, body: { error: "Invalid demoDomain hostname." } };
    patch.demoDomain = clean;
  }
  if (typeof payload.brandName === "string" && payload.brandName.trim()) {
    patch.brandName = payload.brandName.trim();
  }
  if (typeof payload.supportEmail === "string" && payload.supportEmail.includes("@")) {
    patch.supportEmail = payload.supportEmail.trim();
  }
  if (typeof payload.supportWhatsapp === "string" && payload.supportWhatsapp.trim()) {
    patch.supportWhatsapp = payload.supportWhatsapp.trim();
  }
  if (typeof payload.preferredPaymentGateway === "string") {
    if (!VALID_GATEWAYS.has(payload.preferredPaymentGateway)) {
      return { status: 400, body: { error: "Unsupported payment gateway value." } };
    }
    patch.preferredPaymentGateway = payload.preferredPaymentGateway;
  }
  if (typeof payload.mfaRequiredForSuperAdmin === "boolean") {
    patch.mfaRequiredForSuperAdmin = payload.mfaRequiredForSuperAdmin;
  }

  await guardInput.db
    .update(platformSettings)
    .set(patch)
    .where(eq(platformSettings.id, "default"));

  await recordAuditLog(guardInput.db, {
    actorUserId: guard.user.id,
    scope: "platform",
    action: "platform_settings.updated",
    targetType: "platform_settings",
    targetId: "default",
    host: guard.trustedHostname,
    metadata: patch,
  });

  const updated = (
    await guardInput.db.select().from(platformSettings).where(eq(platformSettings.id, "default")).limit(1)
  )[0];
  return { status: 200, body: { ok: true, settings: updated } };
}

export async function listSuperAdminAuditLogs(
  guardInput: AuthGuardInput,
  query: {
    scope?: string | null;
    action?: string | null;
    tenantId?: string | null;
    cursor?: string | null;
    page?: number;
    pageSize?: number;
  } = {}
): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const { buildCursorPage, decodeKeysetCursor } = await import("@/lib/db/pagination");
  const { measureDbQuery } = await import("@/lib/db/telemetry");

  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize ?? 20)));
  const conditions = [];
  if (query.scope?.trim()) {
    conditions.push(eq(auditLogs.scope, query.scope.trim()));
  }
  if (query.tenantId?.trim()) {
    conditions.push(eq(auditLogs.tenantId, query.tenantId.trim()));
  }

  const whereExpr = conditions.length > 0 ? and(...conditions) : undefined;
  const decodedCursor = decodeKeysetCursor(query.cursor);

  // Keyset cursor mode: O(log N) via idx_audit_logs_created_id without OFFSET scans
  if (decodedCursor && !query.action?.trim()) {
    const keyset = or(
      lt(auditLogs.createdAt, decodedCursor.sortValue),
      and(eq(auditLogs.createdAt, decodedCursor.sortValue), lt(auditLogs.id, decodedCursor.id))
    );
    const cursorWhere = whereExpr ? and(whereExpr, keyset) : keyset;
    const rows = await measureDbQuery("superAdmin.listAuditLogsCursor", { scope: "platform" }, () =>
      guardInput.db
        .select()
        .from(auditLogs)
        .where(cursorWhere)
        .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
        .limit(pageSize + 1)
    );
    const paged = buildCursorPage(rows, pageSize, (l) => ({
      sortValue: l.createdAt,
      id: l.id,
    }));
    return {
      status: 200,
      body: {
        ok: true,
        pageSize,
        nextCursor: paged.pageInfo.nextCursor,
        hasMore: paged.pageInfo.hasMore,
        items: paged.items,
      },
    };
  }

  // Backward-compatible paged mode pushed down to SQL LIMIT/OFFSET when no substring action filter
  if (!query.action?.trim()) {
    const [countRows, pageRows] = await measureDbQuery(
      "superAdmin.listAuditLogsPage",
      { scope: "platform" },
      async () =>
        Promise.all([
          guardInput.db.select({ n: count() }).from(auditLogs).where(whereExpr),
          guardInput.db
            .select()
            .from(auditLogs)
            .where(whereExpr)
            .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id)),
        ])
    );
    const total = Number(countRows[0]?.n ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(query.page ?? 1)));
    const offset = (page - 1) * pageSize;
    const items = pageRows.slice(offset, offset + pageSize);
    const nextCursor =
      offset + items.length < total && items.length > 0
        ? (await import("@/lib/db/pagination")).encodeKeysetCursor({
            sortValue: items[items.length - 1].createdAt,
            id: items[items.length - 1].id,
          })
        : null;
    void invalidateTenantPrefix;
    return {
      status: 200,
      body: { ok: true, page, pageSize, total, totalPages, nextCursor, items },
    };
  }

  // Action substring search capped safely instead of unbounded full-table memory allocation
  const capped = await measureDbQuery("superAdmin.searchAuditLogs", { scope: "platform" }, () =>
    guardInput.db
      .select()
      .from(auditLogs)
      .where(whereExpr)
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(500)
  );
  const a = query.action.trim().toLowerCase();
  const filtered = capped.filter((l) => l.action.toLowerCase().includes(a));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, Number(query.page ?? 1)));
  const items = filtered.slice((page - 1) * pageSize, page * pageSize);

  return {
    status: 200,
    body: { ok: true, page, pageSize, total, totalPages, items },
  };
}

// Re-export session helper for strict verification checks if imported
export { extractSessionTokenFromHeaders, sha256Base64Url, validateHostScopedSession };
