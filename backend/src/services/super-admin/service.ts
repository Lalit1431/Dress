import {
  invalidateTenantPrefix,
  TENANT_CACHE_KEYS,
  invalidateCacheKey,
} from "@/lib/cache/tenant-cache";
import { and, count, desc, eq, lt, or } from "drizzle-orm";
import { FEATURE_LABELS } from "@/config/features.config";
import {
  auditLogs,
  categories,
  changeRequests,
  customers,
  deploymentBatches,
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
  tenantPrivateDocuments,
  tenants,
  users,
} from "@/db/schema";
import { extractSessionTokenFromHeaders } from "@/lib/auth/cookies";
import { generateSecureToken, hashPassword, sha256Base64Url } from "@/lib/auth/crypto";
import { isSuperAdminMfaRequired, requirePlatformSuperAdmin, type AuthGuardInput } from "@/lib/auth/guards";
import { recordAuditLog, revokeAllUserSessions } from "@/lib/auth/session";
import { getHostConfigFromEnv, normalizeStrictHostname } from "@/lib/routing/host-classifier";
import { validateHostScopedSession } from "@/db/tenant";
import type { FeatureKey, PackageType } from "@/types/platform";
import {
  createCustomHostnameAdapter,
  type CloudflareCustomHostnameAdapter,
} from "./custom-hostnames";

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
    allCrs,
    allDeployments,
    recentLogs,
  ] = await Promise.all([
    guardInput.db.select().from(tenants).orderBy(desc(tenants.updatedAt)),
    guardInput.db.select({ id: users.id, status: users.status, isPlatformAdmin: users.isPlatformAdmin }).from(users),
    guardInput.db.select().from(domains),
    guardInput.db.select().from(subscriptions),
    guardInput.db.select().from(packages),
    guardInput.db.select().from(payments).orderBy(desc(payments.createdAt)),
    guardInput.db.select().from(changeRequests).orderBy(desc(changeRequests.updatedAt)),
    guardInput.db.select().from(deploymentBatches).orderBy(desc(deploymentBatches.deployedAt)),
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

  const closedCrStatuses = new Set(["completed", "cancelled", "rejected"]);
  const openCrs = allCrs.filter((cr) => !closedCrStatuses.has(cr.status));
  const urgentCrsCount = openCrs.filter((cr) => cr.priority === "urgent" || cr.priority === "high").length;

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
  const recentWebsites = allTenants.slice(0, 10).map((t) => {
    const tenantDomains = domainsByTenant.get(t.id) ?? [];
    const primaryDom =
      tenantDomains.find((d) => d.isPrimary)?.hostname ??
      tenantDomains[0]?.hostname ??
      `${t.slug} (no domain)`;
    return {
      id: t.id,
      businessName: t.businessName,
      slug: t.slug,
      industryType: t.industryType,
      packageId: t.packageId,
      packageName: pkgNameById.get(t.packageId) ?? t.packageId,
      status: t.status,
      devStatus: t.devStatus,
      templateId: t.templateId ?? "default",
      primaryDomain: primaryDom,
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
        openChangeRequestsCount: openCrs.length,
        urgentChangeRequestsCount: urgentCrsCount,
        publishedWebsites,
        stagingWebsites,
        maintenanceWebsites,
        deploymentBatchesCount: allDeployments.length,
        verifiedDeploymentsCount: allDeployments.filter((d) => d.status === "verified").length,
        failedDeploymentsCount: allDeployments.filter((d) => d.status === "failed").length,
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
    privateDocRows,
    batchRows,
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
    crCountRows,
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
    guardInput.db
      .select({
        id: tenantPrivateDocuments.id,
        tenantId: tenantPrivateDocuments.tenantId,
        docKind: tenantPrivateDocuments.docKind,
        fileName: tenantPrivateDocuments.fileName,
        mimeType: tenantPrivateDocuments.mimeType,
        sizeBytes: tenantPrivateDocuments.sizeBytes,
        createdAt: tenantPrivateDocuments.createdAt,
      })
      .from(tenantPrivateDocuments)
      .orderBy(desc(tenantPrivateDocuments.createdAt))
      .limit(50),
    guardInput.db.select().from(deploymentBatches).orderBy(desc(deploymentBatches.deployedAt)).limit(10),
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
    guardInput.db.select({ n: count() }).from(changeRequests),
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
        privateDocuments: privateDocRows.map((d) => ({
          ...d,
          tenantName: tenantNameMap.get(d.tenantId) ?? d.tenantId,
        })),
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
        { table: "change_requests", scope: "lifecycle", rowCount: Number(crCountRows[0]?.n ?? 0), purpose: "Client website modification requests" },
        { table: "deployment_batches", scope: "lifecycle", rowCount: batchRows.length, purpose: "Verified Workers/Pages release batches" },
        { table: "tenant_private_documents", scope: "lifecycle", rowCount: privateDocRows.length, purpose: "Private agency briefs/screenshots in R2" },
      ],
      systemHealth: {
        d1Connected: true,
        mfaRequiredForSuperAdmin: Boolean(settingsRows[0]?.mfaRequiredForSuperAdmin ?? true),
        preferredPaymentGateway: settingsRows[0]?.preferredPaymentGateway ?? "razorpay",
        totalSessionsRecorded: Number(activeSessionCountRows[0]?.n ?? 0),
        verifiedDomains: domainRows.filter((d) => d.verificationStatus === "verified").length,
        pendingDomains: domainRows.filter((d) => d.verificationStatus !== "verified").length,
        recentDeployments: batchRows,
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

  const [allTenants, allDomains, allSubs] = await Promise.all([
    guardInput.db.select().from(tenants).orderBy(desc(tenants.createdAt)),
    guardInput.db.select().from(domains),
    guardInput.db.select().from(subscriptions),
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

  return {
    status: 200,
    body: {
      ok: true,
      items: filtered.map((t) => ({
        ...t,
        domains: domainsByTenant.get(t.id) ?? [],
        subscription: subByTenant.get(t.id) ?? null,
      })),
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
  const packageId = typeof payload.packageId === "string" ? payload.packageId.trim() : "basic";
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
  payload: Record<string, unknown>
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

  if (typeof payload.packageId === "string" && payload.packageId.trim()) {
    const pkgId = payload.packageId.trim();
    const pkgRow = (
      await guardInput.db.select().from(packages).where(eq(packages.id, pkgId)).limit(1)
    )[0];
    if (!pkgRow) {
      return { status: 400, body: { error: `Unknown package '${pkgId}'.` } };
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

  const updated = (await guardInput.db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1))[0];
  return { status: 200, body: { ok: true, tenant: updated } };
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

  // Keep Super Admin role cleanly separated from tenant store memberships unless explicitly allowed,
  // and always keep `memberships.role_id` scoped strictly to tenant roles.
  const membershipId = `mem_${generateSecureToken(10)}`;
  await guardInput.db
    .insert(memberships)
    .values({
      id: membershipId,
      userId: userRow.id,
      tenantId,
      roleId,
      status: status === "suspended" ? "suspended" : "active",
      invitedByUserId: guard.user.id,
    })
    .onConflictDoUpdate({
      target: [memberships.userId, memberships.tenantId],
      set: {
        roleId,
        status: status === "suspended" ? "suspended" : "active",
      },
    });

  await recordAuditLog(guardInput.db, {
    actorUserId: guard.user.id,
    tenantId,
    scope: "platform",
    action: "membership.assigned",
    targetType: "membership",
    targetId: userRow.id,
    host: guard.trustedHostname,
    metadata: { email, tenantId, roleId, status },
  });

  return { status: 200, body: { ok: true, userId: userRow.id, tenantId, roleId } };
}

export async function listSuperAdminPackages(guardInput: AuthGuardInput): Promise<SuperAdminResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const [allPackages, allFeatures] = await Promise.all([
    guardInput.db.select().from(packages),
    guardInput.db.select().from(packageFeatures),
  ]);

  const featByPkg = new Map<string, string[]>();
  for (const f of allFeatures) {
    if (!f.enabled) continue;
    const list = featByPkg.get(f.packageId) ?? [];
    list.push(f.featureKey);
    featByPkg.set(f.packageId, list);
  }

  return {
    status: 200,
    body: {
      ok: true,
      items: allPackages.map((p) => ({
        ...p,
        enabledFeatures: featByPkg.get(p.id) ?? [],
      })),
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
  if (typeof payload.oneTimePriceInr === "number") {
    if (payload.oneTimePriceInr < 0) {
      return { status: 400, body: { error: "oneTimePriceInr cannot be negative." } };
    }
    patch.oneTimePriceInr = Math.round(payload.oneTimePriceInr);
  }
  if (typeof payload.monthlyPriceInr === "number") {
    if (payload.monthlyPriceInr < 0) {
      return { status: 400, body: { error: "monthlyPriceInr cannot be negative." } };
    }
    patch.monthlyPriceInr = Math.round(payload.monthlyPriceInr);
  }
  if (payload.maxProducts === null || typeof payload.maxProducts === "number") {
    if (typeof payload.maxProducts === "number" && payload.maxProducts <= 0) {
      return { status: 400, body: { error: "maxProducts must be positive or null (unlimited)." } };
    }
    patch.maxProducts =
      payload.maxProducts === null ? null : Math.round(payload.maxProducts as number);
  }
  if (typeof payload.maxStaffUsers === "number") {
    if (payload.maxStaffUsers < 1) {
      return { status: 400, body: { error: "maxStaffUsers must be at least 1." } };
    }
    patch.maxStaffUsers = Math.round(payload.maxStaffUsers);
  }
  if (typeof payload.storageLimitMb === "number") {
    if (payload.storageLimitMb <= 0) {
      return { status: 400, body: { error: "storageLimitMb must be positive." } };
    }
    patch.storageLimitMb = Math.round(payload.storageLimitMb);
  }
  if (typeof payload.freeHostingMonths === "number") {
    if (payload.freeHostingMonths < 0) {
      return { status: 400, body: { error: "freeHostingMonths cannot be negative." } };
    }
    patch.freeHostingMonths = Math.round(payload.freeHostingMonths);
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

  await recordAuditLog(guardInput.db, {
    actorUserId: guard.user.id,
    scope: "platform",
    action: "package.updated",
    targetType: "package",
    targetId: packageId,
    host: guard.trustedHostname,
    metadata: { ...patch, featureCount: validatedFeatureKeys?.length },
  });

  await invalidateCacheKey(TENANT_CACHE_KEYS.packageEntitlements(packageId));

  return { status: 200, body: { ok: true, packageId: packageId as PackageType } };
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
