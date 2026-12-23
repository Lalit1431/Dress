"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Building2,
  Clock,
  Database,
  Globe,
  IndianRupee,
  Link as LinkIcon,
  Package,
  Repeat,
  Rocket,
  ScrollText,
  Search,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  UserPlus,
} from "lucide-react";
import { getCanonicalPackageLabel } from "@shared/contracts/packages";
import { StorageManagementView } from "./StorageManagementView";
import {
  adminApiFetch,
  setInMemoryCsrfToken,
  subscribeUnauthorized,
} from "@/components/shared/store-admin/clientApi";
import { APP_CONFIG } from "@/config/app.config";
import { formatINR } from "@/lib/utils";
import { ClientDetailsView, type TenantWebsiteConfig } from "./ClientDetailsView";
import { ClientOnboardingWizard } from "./ClientOnboardingWizard";
import {
  FeatureManagementMatrix,
  HIDDEN_LEGACY_DESIGN_FEATURE_KEYS,
} from "./FeatureManagementMatrix";
import { ExtensionsManagementView } from "./ExtensionsManagementView";
import { PackageEditModal, type EditablePackageItem } from "./PackageEditModal";
import { SuperAdminAuthPortal } from "./SuperAdminAuthPortal";
import { ADMIN_DASHBOARD_I18N, type AdminDashboardLang } from "./ui/adminDashboardI18n";
import { AdminLayout } from "./ui/AdminLayout";
import { ChartCard } from "./ui/ChartCard";
import { DataTable, type DataTableColumn } from "./ui/DataTable";
import type { GlobalSearchMatch } from "./ui/Header";
import { KPICard } from "./ui/KPICard";
import { StatusBadge } from "./ui/StatusBadge";
import type { AdminNavNotification, SuperAdminTab } from "./ui/types";

const THEME_STORAGE_KEY = "ddo_super_admin_theme";
const LANG_STORAGE_KEY = "ddo_super_admin_lang";

interface SuperContext {
  authenticated: boolean;
  mfaRequired?: boolean;
  mfaVerified: boolean;
  mfaEnrolled: boolean;
  user?: { id: string; email: string; fullName: string };
}

interface OverviewPayload {
  stats?: Record<string, number>;
  categoryDistribution?: Array<{ category: string; count: number; pct: number }>;
  subscriptionDistribution?: Array<{
    packageId: string;
    packageName: string;
    monthlyPriceInr: number;
    clientCount: number;
    pct: number;
  }>;
  monthlyRevenueSeries?: Array<{ ym: string; label: string; amountInr: number }>;
  recentWebsites?: WebsiteSummaryItem[];
  recentAuditLogs?: AuditLogItem[];
}

interface WebsiteSummaryItem {
  id: string;
  businessName: string;
  slug: string;
  industryType: string;
  packageId: string;
  packageName: string;
  status: string;
  devStatus: string;
  primaryDomain: string;
  websiteUrl?: string | null;
  websiteConfigStatus?: string;
  updatedAt: string;
}

interface TenantItem {
  id: string;
  slug: string;
  businessName: string;
  industryType: string;
  packageId: string;
  status: string;
  devStatus?: string;
  updatedAt?: string;
  domains: Array<{
    id: string;
    hostname: string;
    verificationStatus: string;
    domainType?: string;
  }>;
  websiteConfig?: TenantWebsiteConfig;
}

interface DomainItem {
  id: string;
  tenantId: string;
  tenantName: string;
  hostname: string;
  verificationStatus: string;
  verificationToken: string | null;
  sslStatus: string;
}

interface GlobalUserItem {
  id: string;
  email: string;
  fullName: string;
  isPlatformAdmin: boolean;
  mfaEnabled: boolean;
  status: string;
  memberships: Array<{ tenantName: string; roleId: string; status: string }>;
}

interface PackageItem extends EditablePackageItem {
  freeHostingMonths?: number;
}

interface SubscriptionItem {
  id: string;
  tenantName: string;
  tenantSlug?: string;
  packageName: string;
  status: string;
  monthlyFeeInr: number;
  nextBillingDate?: string | null;
  notes: string | null;
}

interface AuditLogItem {
  id: string;
  scope: string;
  action: string;
  targetType: string;
  targetId: string | null;
  tenantId: string | null;
  createdAt: string;
}

interface OperationsSnapshot {
  payments?: Array<{
    id: string;
    tenantId: string;
    tenantName: string;
    paymentType: string;
    provider: string;
    providerPaymentId: string | null;
    amountInr: number;
    status: string;
    createdAt: string;
  }>;
  roles?: Array<{
    id: string;
    scope: string;
    name: string;
    description: string;
    isConfigurable: boolean;
    permissionIds: string[];
  }>;
  permissions?: Array<{
    id: string;
    scope: string;
    resource: string;
    action: string;
    description: string;
  }>;
  mediaLibrary?: {
    productMedia: Array<{
      id: string;
      tenantId: string;
      tenantName: string;
      r2Key: string;
      url: string;
      altText: string;
    }>;
    privateDocuments: Array<{
      id: string;
      tenantId: string;
      tenantName: string;
      docKind: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      createdAt: string;
    }>;
  };
  dbCatalog?: Array<{
    table: string;
    scope: string;
    rowCount: number;
    purpose: string;
  }>;
  systemHealth?: {
    d1Connected: boolean;
    mfaRequiredForSuperAdmin: boolean;
    preferredPaymentGateway: string;
    totalSessionsRecorded: number;
    verifiedDomains: number;
    pendingDomains: number;
    dbTelemetry?: {
      totalQueries: number;
      slowQueryCount: number;
      errorCount: number;
      avgDurationMs: number;
      p95DurationMs: number;
      maxDurationMs: number;
      slowThresholdMs: number;
      recentSlowQueries: Array<{
        operation: string;
        scope: string;
        tenantId: string | null;
        durationMs: number;
        rows: number | null;
        recordedAt: string;
      }>;
    };
    cacheStats?: {
      hits: number;
      misses: number;
      invalidations: number;
      hitRatePct: number;
      l1Entries: number;
      l1MaxEntries: number;
    };
    scalabilityReadiness?: {
      engine: string;
      latestMigration: string;
      shardKey: string;
      shardingStrategy: string;
      backupStrategy: string;
      migrationThresholds: Array<{
        id: string;
        label: string;
        currentValue: number;
        unit: string;
        warningThreshold: number;
        migrateThreshold: number;
        status: "healthy" | "watch" | "action_required";
      }>;
    };
    recentDeployments: Array<{
      id: string;
      environment: string;
      deploymentRef: string;
      gitCommitSha: string;
      status: string;
      deployedAt: string;
    }>;
  };
}

const formatPackageDisplayName = getCanonicalPackageLabel;

const CHART_PALETTE = ["#102544", "#FF7900", "#16A34A", "#64748B", "#E06A00", "#1E3557"];

const inputClass =
  "w-full rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] text-[#102544] placeholder:text-[#64748B] focus:border-[#FF7900] focus:outline-none dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]";

const primaryBtnClass =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded bg-[#102544] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#1E3557] disabled:opacity-50 dark:bg-[#FF7900] dark:text-[#102544] dark:hover:bg-[#E06A00]";

const accentBtnClass =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded bg-[#FF7900] px-4 py-2 text-[13px] font-semibold text-[#102544] transition-colors hover:bg-[#E06A00] disabled:opacity-50";

const secondaryBtnClass =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-3 py-1.5 text-[12px] font-medium text-[#102544] transition-colors hover:bg-[#F1F5F9] dark:border-[#1E3557] dark:bg-[#102544] dark:text-[#F8FAFC] dark:hover:bg-[#1E3557]";

const panelClass =
  "rounded-lg border border-[#E2E8F0] bg-white p-5 dark:border-[#1E3557] dark:bg-[#102544]";

function formatInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "ST";
}

function formatShortTimestamp(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function SuperAdminApp({
  platformBrandName = APP_CONFIG.salesEnquiry.agencyName,
}: {
  platformBrandName?: string;
} = {}) {
  const [ctx, setCtx] = useState<SuperContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [contextError, setContextError] = useState<string | null>(null);
  const [tab, setTab] = useState<SuperAdminTab>("overview");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [lang, setLang] = useState<AdminDashboardLang>("en");
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState("");

  // Overview state
  const [overview, setOverview] = useState<OverviewPayload>({});
  // Tenants state
  const [tenantsList, setTenantsList] = useState<TenantItem[]>([]);
  const [tenantQuery, setTenantQuery] = useState("");
  const [tenantStatusFilter, setTenantStatusFilter] = useState("");
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);
  const [showOnboardingWizard, setShowOnboardingWizard] = useState(false);
  const [wizardKey, setWizardKey] = useState(0);

  // Domains state
  const [domainsList, setDomainsList] = useState<DomainItem[]>([]);
  const [domTenantId, setDomTenantId] = useState("");
  const [domHostname, setDomHostname] = useState("");
  const [verifyTokens, setVerifyTokens] = useState<Record<string, string>>({});

  // Users & Memberships state
  const [usersList, setUsersList] = useState<GlobalUserItem[]>([]);
  const [userQuery, setUserQuery] = useState("");
  const [assignEmail, setAssignEmail] = useState("");
  const [assignTenantId, setAssignTenantId] = useState("");
  const [assignRoleId, setAssignRoleId] = useState("store_owner");

  // Packages & Features state
  const [packagesList, setPackagesList] = useState<PackageItem[]>([]);
  const [featureCatalog, setFeatureCatalog] = useState<Array<{ key: string; label: string }>>([]);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [editingPackage, setEditingPackage] = useState<PackageItem | null>(null);

  // Subscriptions & Settings state
  const [subsList, setSubsList] = useState<SubscriptionItem[]>([]);
  const [platBrandName, setPlatBrandName] = useState("");
  const [platPrimaryDomain, setPlatPrimaryDomain] = useState("");
  const [platDemoDomain, setPlatDemoDomain] = useState("");
  const [platSupportEmail, setPlatSupportEmail] = useState("");
  const [platSupportWhatsapp, setPlatSupportWhatsapp] = useState("");
  const [platMfaRequired, setPlatMfaRequired] = useState(true);

  // Audit logs state
  const [auditList, setAuditList] = useState<AuditLogItem[]>([]);
  const [auditScope, setAuditScope] = useState("");
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotalPages, setAuditTotalPages] = useState(1);

  // Operations snapshot
  const [ops, setOps] = useState<OperationsSnapshot>({});

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (savedTheme === "dark" || savedTheme === "light") setTheme(savedTheme);
        const savedLang = window.localStorage.getItem(LANG_STORAGE_KEY);
        if (savedLang === "en" || savedLang === "mr") setLang(savedLang);
      } catch {
        // Ignore storage access errors
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore
    }
  };

  const handleToggleLang = () => {
    const next: AdminDashboardLang = lang === "en" ? "mr" : "en";
    setLang(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // Ignore
    }
  };

  const fetchContext = useCallback(async (isCancelled: () => boolean = () => false) => {
    setContextError(null);
    const res = await adminApiFetch<SuperContext & { error?: string }>("/api/super-admin/context");
    if (isCancelled()) return;
    if (!res.ok && (res.status === 0 || res.status >= 500)) {
      setContextError(
        res.data?.error ||
          "Unable to reach WebBharari backend API. Please verify the server is running and retry."
      );
      setLoading(false);
      return;
    }
    setCtx(
      res.ok
        ? res.data
        : { authenticated: false, mfaRequired: true, mfaVerified: false, mfaEnrolled: false }
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => fetchContext(() => cancelled));
    return () => {
      cancelled = true;
    };
  }, [fetchContext]);

  const loadTabData = useCallback(
    async (activeTab: SuperAdminTab, isCancelled: () => boolean = () => false) => {
      const mfaSatisfied = ctx?.mfaVerified || ctx?.mfaRequired === false;
      if (!ctx?.authenticated || !mfaSatisfied) return;

      if (activeTab === "overview" || activeTab === "analytics") {
        const res = await adminApiFetch<OverviewPayload>("/api/super-admin/overview");
        if (!isCancelled() && res.ok) {
          setOverview(res.data);
        }
      }

      if (activeTab === "tenants" || activeTab === "websites") {
        const qs = new URLSearchParams({
          ...(tenantQuery.trim() && activeTab === "tenants" ? { q: tenantQuery.trim() } : {}),
          ...(tenantStatusFilter && activeTab === "tenants" ? { status: tenantStatusFilter } : {}),
        });
        const res = await adminApiFetch<{ items?: TenantItem[] }>(
          `/api/super-admin/tenants${qs.toString() ? `?${qs.toString()}` : ""}`
        );
        if (!isCancelled() && res.ok) setTenantsList(res.data.items ?? []);
      }

      if (activeTab === "domains") {
        const [dRes, tRes] = await Promise.all([
          adminApiFetch<{ items?: DomainItem[] }>("/api/super-admin/domains"),
          adminApiFetch<{ items?: TenantItem[] }>("/api/super-admin/tenants"),
        ]);
        if (!isCancelled() && dRes.ok) setDomainsList(dRes.data.items ?? []);
        if (!isCancelled() && tRes.ok && tRes.data.items) {
          setTenantsList(tRes.data.items);
          if (!domTenantId && tRes.data.items[0]) setDomTenantId(tRes.data.items[0].id);
        }
      } else if (activeTab === "users") {
        const qs = userQuery.trim() ? `?q=${encodeURIComponent(userQuery.trim())}` : "";
        const [uRes, tRes] = await Promise.all([
          adminApiFetch<{ items?: GlobalUserItem[] }>(`/api/super-admin/users${qs}`),
          adminApiFetch<{ items?: TenantItem[] }>("/api/super-admin/tenants"),
        ]);
        if (!isCancelled() && uRes.ok) setUsersList(uRes.data.items ?? []);
        if (!isCancelled() && tRes.ok && tRes.data.items) {
          setTenantsList(tRes.data.items);
          if (!assignTenantId && tRes.data.items[0]) setAssignTenantId(tRes.data.items[0].id);
        }
      } else if (activeTab === "packages" || activeTab === "features") {
        setPackagesLoading(true);
        setPackagesError(null);
        const res = await adminApiFetch<{
          items?: PackageItem[];
          allFeatureKeys?: Array<{ key: string; label: string }>;
          error?: string;
        }>("/api/super-admin/packages");
        if (!isCancelled()) {
          if (res.ok) {
            setPackagesList(res.data.items ?? []);
            setFeatureCatalog(res.data.allFeatureKeys ?? []);
          } else {
            setPackagesError(res.data?.error || `Failed to load packages (HTTP ${res.status}).`);
          }
          setPackagesLoading(false);
        }
      } else if (activeTab === "subscriptions" || activeTab === "invoices") {
        const [sRes, opRes] = await Promise.all([
          adminApiFetch<{ items?: SubscriptionItem[] }>("/api/super-admin/subscriptions"),
          adminApiFetch<OperationsSnapshot>("/api/super-admin/operations"),
        ]);
        if (!isCancelled() && sRes.ok) setSubsList(sRes.data.items ?? []);
        if (!isCancelled() && opRes.ok) setOps(opRes.data);
      } else if (activeTab === "settings") {
        const cfgRes = await adminApiFetch<{
          settings?: {
            brandName: string;
            primaryDomain: string;
            demoDomain: string;
            supportEmail: string;
            supportWhatsapp: string;
            mfaRequiredForSuperAdmin: boolean;
          };
        }>("/api/super-admin/settings");
        if (!isCancelled() && cfgRes.ok && cfgRes.data.settings) {
          const s = cfgRes.data.settings;
          setPlatBrandName(s.brandName);
          setPlatPrimaryDomain(s.primaryDomain);
          setPlatDemoDomain(s.demoDomain);
          setPlatSupportEmail(s.supportEmail);
          setPlatSupportWhatsapp(s.supportWhatsapp);
          setPlatMfaRequired(s.mfaRequiredForSuperAdmin);
        }
      } else if (activeTab === "audit") {
        const qs = new URLSearchParams({
          page: String(auditPage),
          pageSize: "15",
          ...(auditScope ? { scope: auditScope } : {}),
        });
        const res = await adminApiFetch<{ items?: AuditLogItem[]; totalPages?: number }>(
          `/api/super-admin/audit-logs?${qs.toString()}`
        );
        if (!isCancelled() && res.ok) {
          setAuditList(res.data.items ?? []);
          setAuditTotalPages(res.data.totalPages ?? 1);
        }
      } else if (
        activeTab === "payments" ||
        activeTab === "roles" ||
        activeTab === "media" ||
        activeTab === "db_explorer" ||
        activeTab === "system_health"
      ) {
        const res = await adminApiFetch<OperationsSnapshot>("/api/super-admin/operations");
        if (!isCancelled() && res.ok) setOps(res.data);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      ctx?.authenticated,
      ctx?.mfaVerified,
      ctx?.mfaRequired,
      tenantQuery,
      tenantStatusFilter,
      userQuery,
      auditPage,
      auditScope,
    ]
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => loadTabData(tab, () => cancelled));
    return () => {
      cancelled = true;
    };
  }, [tab, loadTabData]);

  useEffect(() => {
    return subscribeUnauthorized(() => {
      setInMemoryCsrfToken("");
      setCtx((prev) => {
        if (!prev?.authenticated) return prev;
        return {
          authenticated: false,
          mfaRequired: prev.mfaRequired,
          mfaVerified: false,
          mfaEnrolled: false,
        };
      });
      if (typeof window !== "undefined" && window.location.pathname !== "/admin/login") {
        window.history.replaceState(null, "", "/admin/login");
      }
    });
  }, []);

  const handleLogout = async () => {
    await adminApiFetch("/api/auth/logout", { method: "POST" });
    setCtx((prev) => ({
      authenticated: false,
      mfaRequired: prev?.mfaRequired,
      mfaVerified: false,
      mfaEnrolled: false,
    }));
    if (typeof window !== "undefined" && window.location.pathname === "/admin") {
      window.history.replaceState(null, "", "/admin/login");
    }
  };

  const copy = ADMIN_DASHBOARD_I18N[lang];
  const stats = overview.stats ?? {};
  const recentWebsites = useMemo(
    () => overview.recentWebsites ?? [],
    [overview.recentWebsites]
  );

  const notifications = useMemo<AdminNavNotification[]>(() => {
    const items: AdminNavNotification[] = [];
    if ((stats.pendingPaymentsCount ?? 0) > 0 || (stats.pastDueSubscriptions ?? 0) > 0) {
      items.push({
        id: "notif-billing",
        title: `${stats.pendingPaymentsCount ?? 0} pending payment(s) · ${stats.pastDueSubscriptions ?? 0} past due`,
        subtitle: "Review billing ledger and subscription status",
        tone: "warning",
        targetTab: "payments",
      });
    }
    if ((stats.pendingDomains ?? 0) > 0) {
      items.push({
        id: "notif-domains",
        title: `${stats.pendingDomains} domain(s) awaiting verification`,
        subtitle: "Verify DNS TXT records to route live storefront traffic",
        tone: "info",
        targetTab: "domains",
      });
    }
    return items;
  }, [
    stats.pendingPaymentsCount,
    stats.pastDueSubscriptions,
    stats.pendingDomains,
  ]);

  const searchMatches = useMemo<GlobalSearchMatch[]>(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const results: GlobalSearchMatch[] = [];

    for (const [key, label] of Object.entries(copy.nav) as Array<[SuperAdminTab, string]>) {
      if (label.toLowerCase().includes(q) || key.toLowerCase().includes(q)) {
        results.push({
          id: `nav-${key}`,
          label,
          subtitle: "Dashboard module",
          targetTab: key,
        });
      }
    }
    for (const w of recentWebsites) {
      if (
        w.businessName.toLowerCase().includes(q) ||
        w.primaryDomain.toLowerCase().includes(q) ||
        w.slug.toLowerCase().includes(q)
      ) {
        results.push({
          id: `web-${w.id}`,
          label: w.businessName,
          subtitle: `${w.primaryDomain} · ${formatPackageDisplayName(w.packageId, w.packageName)}`,
          targetTab: "tenants",
          tenantId: w.id,
        });
      }
    }
    return results.slice(0, 8);
  }, [globalSearch, copy.nav, recentWebsites]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-6 text-sm font-medium text-[#64748B]">
        Initializing Platform Control Plane...
      </div>
    );
  }

  if (contextError && !ctx?.authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-6">
        <div className="w-full max-w-md rounded-lg border border-[#FECACA] bg-white p-6 text-center shadow-sm">
          <p className="text-[15px] font-semibold text-[#102544]">
            Platform Control Plane Unavailable
          </p>
          <p className="mt-2 text-[13px] text-[#64748B]">{contextError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void fetchContext();
            }}
            className="mt-4 inline-flex cursor-pointer items-center justify-center rounded bg-[#FF7900] px-4 py-2 text-[13px] font-semibold text-[#102544] transition-colors hover:bg-[#E06A00]"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  const mfaSatisfied = Boolean(ctx?.mfaVerified || ctx?.mfaRequired === false);

  if (!ctx?.authenticated || !mfaSatisfied) {
    return (
      <SuperAdminAuthPortal
        ctx={ctx}
        platformBrandName={platformBrandName}
        onRefreshContext={async () => {
          await fetchContext();
        }}
        onResetSession={handleLogout}
      />
    );
  }

  const openWorkspace = (tenantId: string) => {
    setSelectedTenantId(tenantId);
    setShowOnboardingWizard(false);
    setTab("tenants");
  };

  // Compute SVG revenue area chart coordinates strictly from real monthlyRevenueSeries
  const revenueSeries = overview.monthlyRevenueSeries ?? [];
  const maxRev = Math.max(...revenueSeries.map((r) => r.amountInr), 1);
  const revCoords = revenueSeries.map((point, idx) => {
    const x = revenueSeries.length > 1 ? (idx / (revenueSeries.length - 1)) * 600 : 300;
    const y = 152 - (point.amountInr / maxRev) * 124;
    return { ...point, x: Math.round(x), y: Math.round(y) };
  });
  const revLinePath = revCoords.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const revAreaPath =
    revCoords.length > 0 ? `${revLinePath} L ${revCoords[revCoords.length - 1].x} 160 L ${revCoords[0].x} 160 Z` : "";

  // Compute SVG Donut arcs from real categoryDistribution
  const categoriesDist = overview.categoryDistribution ?? [];
  const donutCircumference = 377; // 2 * pi * 60
  const donutArcs = categoriesDist.reduce<
    Array<{
      category: string;
      count: number;
      pct: number;
      dash: number;
      offset: number;
      color: string;
    }>
  >((acc, item, idx) => {
    const prevUsed = acc.reduce((sum, a) => sum + a.dash, 0);
    const total = categoriesDist.reduce((s, c) => s + c.count, 0) || 1;
    const dash = (item.count / total) * donutCircumference;
    acc.push({
      ...item,
      dash,
      offset: -prevUsed,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
    });
    return acc;
  }, []);

  const recentWebsiteColumns: Array<DataTableColumn<WebsiteSummaryItem>> = [
    {
      key: "website",
      header: "Website",
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-[#FFF0E0] text-[12px] font-semibold text-[#102544]">
            {formatInitials(row.businessName)}
          </span>
          <div>
            <p className="font-medium text-[#102544] dark:text-[#F8FAFC]">{row.businessName}</p>
            <p className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">{row.slug}</p>
          </div>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (row) => (
        <span className="capitalize text-[#64748B] dark:text-[#94A3B8]">{row.industryType}</span>
      ),
    },
    {
      key: "package",
      header: "Package",
      render: (row) => (
        <span className="font-medium">
          {formatPackageDisplayName(row.packageId, row.packageName)}
        </span>
      ),
    },
    {
      key: "domain",
      header: "Website URL & Domain",
      render: (row) => (
        <div className="flex flex-col gap-0.5 font-mono text-[12px]">
          {row.websiteUrl ? (
            <a
              href={row.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
            >
              {row.websiteUrl}
            </a>
          ) : (
            <span className="font-sans text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Not configured
            </span>
          )}
          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {row.primaryDomain}
          </span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <StatusBadge label={row.status} />,
    },
    {
      key: "updated",
      header: "Last Updated",
      render: (row) => (
        <span className="text-[13px] text-[#64748B] tabular-nums dark:text-[#94A3B8]">
          {formatShortTimestamp(row.updatedAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <button
          type="button"
          onClick={() => openWorkspace(row.id)}
          className={secondaryBtnClass}
        >
          {copy.common.openWorkspace}
        </button>
      ),
    },
  ];

  const todayFormatted = new Date().toLocaleDateString(lang === "mr" ? "mr-IN" : "en-US", {
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return (
    <AdminLayout
      brandName={platformBrandName}
      lang={lang}
      theme={theme}
      activeTab={tab}
      user={ctx.user}
      mfaRequired={ctx.mfaRequired}
      d1Connected={ops.systemHealth?.d1Connected ?? true}
      notifications={notifications}
      searchQuery={globalSearch}
      searchMatches={searchMatches}
      bannerMsg={bannerMsg}
      onDismissBanner={() => setBannerMsg(null)}
      onSearchChange={setGlobalSearch}
      onSelectSearchMatch={(m) => {
        setGlobalSearch("");
        if (m.tenantId) {
          openWorkspace(m.tenantId);
        } else {
          setTab(m.targetTab);
        }
      }}
      onToggleLang={handleToggleLang}
      onToggleTheme={handleToggleTheme}
      onSelectTab={(nextTab) => {
        if (nextTab !== "tenants") {
          setSelectedTenantId(null);
        }
        setTab(nextTab);
      }}
      onLogout={handleLogout}
    >
      {/* OVERVIEW */}
      {tab === "overview" ? (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h1
                id="page-title"
                className="text-[24px] font-semibold leading-8 tracking-[-0.4px] text-[#102544] dark:text-[#F8FAFC]"
              >
                {copy.overview.welcomeTitle}
              </h1>
              <p className="text-[14px] leading-5 text-[#64748B] dark:text-[#94A3B8]">
                {todayFormatted} • {copy.overview.subtitleSuffix}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTab("tenants")}
                className={accentBtnClass}
              >
                <Building2 className="h-4 w-4" aria-hidden="true" />
                <span>{copy.nav.tenants}</span>
              </button>
              <button
                type="button"
                onClick={() => setTab("websites")}
                className={secondaryBtnClass}
              >
                <span>{copy.nav.websites}</span>
              </button>
            </div>
          </section>

          {/* 8 Real D1 KPI Cards */}
          <section
            aria-label="Key Performance Indicators"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <KPICard
              label={copy.overview.kpi.totalClients}
              value={stats.totalTenants ?? 0}
              badgeText={`${stats.activeTenants ?? 0} active`}
              badgeTone="success"
              sublabel={`${stats.suspendedTenants ?? 0} suspended · ${stats.onboardingTenants ?? 0} onboarding`}
              icon={Building2}
              onClick={() => setTab("tenants")}
            />
            <KPICard
              label={copy.overview.kpi.activeWebsites}
              value={stats.publishedWebsites ?? stats.activeTenants ?? 0}
              badgeText={`${stats.verifiedDomains ?? 0}/${stats.totalDomains ?? 0} DNS`}
              badgeTone={(stats.verifiedDomains ?? 0) > 0 ? "success" : "neutral"}
              sublabel={`${stats.stagingWebsites ?? 0} staging · ${stats.maintenanceWebsites ?? 0} maintenance`}
              icon={Globe}
              onClick={() => setTab("websites")}
            />
            <KPICard
              label={copy.overview.kpi.mrr}
              value={formatINR(stats.monthlyRecurringRevenueInr ?? 0)}
              badgeText={`${stats.activeSubscriptions ?? 0} subs`}
              badgeTone="success"
              sublabel="Active monthly recurring billing in D1"
              icon={IndianRupee}
              onClick={() => setTab("subscriptions")}
            />
            <KPICard
              label={copy.overview.kpi.arr}
              value={formatINR(stats.annualRecurringRevenueInr ?? 0)}
              badgeText="12x MRR"
              badgeTone="navy"
              sublabel="Annualized from active tenant subscriptions"
              icon={TrendingUp}
              onClick={() => setTab("analytics")}
            />
            <KPICard
              label={copy.overview.kpi.activeSubs}
              value={stats.activeSubscriptions ?? 0}
              badgeText={`${stats.totalSubscriptions ?? 0} total`}
              badgeTone="success"
              sublabel={`${stats.pastDueSubscriptions ?? 0} past due contract(s)`}
              icon={Repeat}
              onClick={() => setTab("subscriptions")}
            />
            <KPICard
              label={copy.overview.kpi.pendingPayments}
              value={formatINR(stats.pendingPaymentsInr ?? 0)}
              badgeText={`${stats.pendingPaymentsCount ?? 0} pending`}
              badgeTone={(stats.pendingPaymentsCount ?? 0) > 0 ? "warning" : "neutral"}
              sublabel="Recorded in D1 payments ledger"
              icon={Clock}
              onClick={() => setTab("payments")}
            />
            <KPICard
              label={copy.overview.kpi.newClientsMonth}
              value={stats.newTenantsThisMonth ?? 0}
              badgeText="MTD"
              badgeTone="accent"
              sublabel={`${stats.totalUsers ?? 0} total platform & store users`}
              icon={UserPlus}
              onClick={() => setTab("users")}
            />
            <KPICard
              label={copy.overview.kpi.openRequests}
              value={`${stats.verifiedDomains ?? 0} / ${stats.totalDomains ?? 0}`}
              badgeText={`${stats.pendingDomains ?? 0} pending`}
              badgeTone={(stats.pendingDomains ?? 0) > 0 ? "warning" : "success"}
              sublabel="Verified custom & platform domains"
              icon={LinkIcon}
              onClick={() => setTab("domains")}
            />
          </section>

          {/* Row 1 Charts: Revenue Overview + Websites by Category */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <ChartCard
              className="lg:col-span-8"
              title={copy.overview.revenueTitle}
              subtitle={copy.overview.revenueSub}
              rightSlot={
                <span className="text-[12px] font-medium text-[#102544] tabular-nums dark:text-[#F8FAFC]">
                  {revenueSeries.length > 0
                    ? `${revenueSeries[0].label} – ${revenueSeries[revenueSeries.length - 1].label}`
                    : "6-Month Window"}
                </span>
              }
            >
              {revenueSeries.every((r) => r.amountInr === 0) ? (
                <div className="flex h-56 flex-col items-center justify-center rounded border border-dashed border-[#E2E8F0] text-center dark:border-[#1E3557]">
                  <p className="text-[14px] font-medium text-[#102544] dark:text-[#F8FAFC]">
                    No settled subscription payments or active MRR recorded yet
                  </p>
                  <p className="mt-1 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                    Monthly recurring billing and captured payment rows will plot here automatically.
                  </p>
                </div>
              ) : (
                <div className="flex h-56 flex-col justify-end">
                  <svg
                    viewBox="0 0 600 180"
                    className="h-full w-full overflow-visible"
                    role="img"
                    aria-label="Revenue Overview area chart"
                  >
                    <defs>
                      <linearGradient id="revGradReal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FF7900" stopOpacity="0.24" />
                        <stop offset="100%" stopColor="#FF7900" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>
                    <line x1="0" y1="30" x2="600" y2="30" stroke="#E2E8F0" strokeDasharray="4 4" />
                    <line x1="0" y1="80" x2="600" y2="80" stroke="#E2E8F0" strokeDasharray="4 4" />
                    <line x1="0" y1="130" x2="600" y2="130" stroke="#E2E8F0" strokeDasharray="4 4" />
                    {revAreaPath ? <path d={revAreaPath} fill="url(#revGradReal)" /> : null}
                    {revLinePath ? (
                      <path d={revLinePath} fill="none" stroke="#FF7900" strokeWidth="2.5" />
                    ) : null}
                    {revCoords.map((pt, idx) => (
                      <circle
                        key={pt.ym}
                        cx={pt.x}
                        cy={pt.y}
                        r={idx === revCoords.length - 1 ? 5 : 4}
                        fill={idx === revCoords.length - 1 ? "#102544" : "#FF7900"}
                        stroke={idx === revCoords.length - 1 ? "#FF7900" : undefined}
                        strokeWidth={idx === revCoords.length - 1 ? 2 : undefined}
                      />
                    ))}
                  </svg>
                  <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2 text-[11px] font-semibold text-[#64748B] tabular-nums dark:border-[#1E3557] dark:text-[#94A3B8]">
                    {revCoords.map((pt) => (
                      <span key={pt.ym}>
                        {pt.label} ({formatINR(pt.amountInr)})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </ChartCard>

            <ChartCard
              className="lg:col-span-4"
              title={copy.overview.categoryTitle}
              subtitle={`${stats.totalTenants ?? 0} ${copy.overview.categorySub}`}
            >
              <div className="flex flex-col items-center gap-4">
                <svg
                  viewBox="0 0 160 160"
                  className="h-40 w-40"
                  role="img"
                  aria-label="Donut chart of websites by category"
                >
                  <circle cx="80" cy="80" r="60" fill="none" stroke="#E2E8F0" strokeWidth="18" />
                  {donutArcs.map((arc) => (
                    <circle
                      key={arc.category}
                      cx="80"
                      cy="80"
                      r="60"
                      fill="none"
                      stroke={arc.color}
                      strokeWidth="18"
                      strokeDasharray={`${arc.dash} ${donutCircumference}`}
                      strokeDashoffset={arc.offset}
                      transform="rotate(-90 80 80)"
                    />
                  ))}
                  <text
                    x="80"
                    y="76"
                    textAnchor="middle"
                    className="fill-[#102544] text-[20px] font-semibold tabular-nums dark:fill-[#F8FAFC]"
                  >
                    {stats.totalTenants ?? 0}
                  </text>
                  <text
                    x="80"
                    y="95"
                    textAnchor="middle"
                    className="fill-[#64748B] text-[11px] font-medium dark:fill-[#94A3B8]"
                  >
                    Websites
                  </text>
                </svg>

                {categoriesDist.length === 0 ? (
                  <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                    No tenants grouped yet.
                  </p>
                ) : (
                  <ul className="w-full space-y-1.5">
                    {donutArcs.map((arc) => (
                      <li
                        key={arc.category}
                        className="flex items-center justify-between text-[13px]"
                      >
                        <span className="flex items-center gap-2 capitalize text-[#102544] dark:text-[#F8FAFC]">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: arc.color }}
                          />
                          {arc.category}
                        </span>
                        <span className="text-[12px] font-medium text-[#64748B] tabular-nums dark:text-[#94A3B8]">
                          {arc.count} ({arc.pct}%)
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </ChartCard>
          </section>

          {/* Row 2: Subscription Distribution, Deployment Status, Recent Activity */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <ChartCard
              className="lg:col-span-4"
              title={copy.overview.subscriptionTitle}
              subtitle={`${stats.activeSubscriptions ?? 0} active paid subscriptions`}
            >
              <div className="flex h-full flex-col justify-between gap-4">
                <div className="space-y-3">
                  {(overview.subscriptionDistribution ?? []).map((pkg, idx) => (
                    <div key={pkg.packageId}>
                      <div className="mb-1 flex justify-between text-[12px] font-medium">
                        <span className="text-[#102544] dark:text-[#F8FAFC]">
                          {formatPackageDisplayName(pkg.packageId, pkg.packageName)} ({formatINR(pkg.monthlyPriceInr)}/mo)
                        </span>
                        <span className="text-[#64748B] tabular-nums dark:text-[#94A3B8]">
                          {pkg.clientCount} client(s)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-[#1E3557]">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pkg.pct}%`,
                            backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length],
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-[13px] dark:border-[#1E3557]">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Total Tenants</span>
                  <StatusBadge label={`${stats.totalTenants ?? 0} tenants`} tone="success" />
                </div>
              </div>
            </ChartCard>

            <ChartCard
              className="lg:col-span-4"
              title={copy.overview.deploymentTitle}
              subtitle={copy.overview.deploymentSub}
              rightSlot={
                <StatusBadge
                  label={(stats.failedDeploymentsCount ?? 0) > 0 ? "Attention" : "Healthy"}
                  tone={(stats.failedDeploymentsCount ?? 0) > 0 ? "warning" : "success"}
                />
              }
            >
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E3557] dark:bg-[#0B1220]">
                  <p className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Published Live
                  </p>
                  <p className="mt-1 text-[20px] font-semibold text-[#102544] tabular-nums dark:text-[#F8FAFC]">
                    {stats.publishedWebsites ?? 0}
                  </p>
                </div>
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E3557] dark:bg-[#0B1220]">
                  <p className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Draft / Staging
                  </p>
                  <p className="mt-1 text-[20px] font-semibold text-[#102544] tabular-nums dark:text-[#F8FAFC]">
                    {stats.stagingWebsites ?? 0}
                  </p>
                </div>
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E3557] dark:bg-[#0B1220]">
                  <p className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Release Batches
                  </p>
                  <p className="mt-1 text-[20px] font-semibold text-[#102544] tabular-nums dark:text-[#F8FAFC]">
                    {stats.deploymentBatchesCount ?? 0}
                  </p>
                </div>
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E3557] dark:bg-[#0B1220]">
                  <p className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Suspended
                  </p>
                  <p className="mt-1 text-[20px] font-semibold text-[#DC2626] tabular-nums">
                    {stats.suspendedTenants ?? 0}
                  </p>
                </div>
              </div>
            </ChartCard>

            <ChartCard
              className="lg:col-span-4"
              title={copy.overview.recentActivityTitle}
              rightSlot={
                <button
                  type="button"
                  onClick={() => setTab("audit")}
                  className="cursor-pointer text-[12px] font-medium text-[#102544] underline hover:text-[#E06A00] dark:text-[#F8FAFC]"
                >
                  {copy.overview.viewAllLogs}
                </button>
              }
            >
              {(overview.recentAuditLogs ?? []).length === 0 ? (
                <p className="py-6 text-center text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                  {copy.overview.noActivity}
                </p>
              ) : (
                <ul className="space-y-3">
                  {(overview.recentAuditLogs ?? []).slice(0, 5).map((log) => (
                    <li key={log.id} className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#FF7900]" />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] text-[#102544] dark:text-[#F8FAFC]">
                          <span className="font-semibold">{log.action}</span> · {log.targetType}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {log.scope} • {formatShortTimestamp(log.createdAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </ChartCard>
          </section>

          {/* Recent Websites DataTable */}
          <DataTable
            title={copy.overview.recentWebsitesTitle}
            subtitle={copy.overview.recentWebsitesSub}
            headerActions={
              <button
                type="button"
                onClick={() => setTab("websites")}
                className={secondaryBtnClass}
              >
                {copy.overview.viewAllWebsites}
              </button>
            }
            columns={recentWebsiteColumns}
            rows={recentWebsites}
            rowKey={(r) => r.id}
            emptyTitle={copy.overview.noWebsites}
          />
        </div>
      ) : null}

      {/* CLIENTS / TENANTS */}
      {tab === "tenants" && showOnboardingWizard ? (
        <ClientOnboardingWizard
          key={wizardKey}
          onCancel={() => {
            if (!window.confirm("Return to Clients Directory? Any unsaved onboarding data will be discarded.")) {
              return;
            }
            setShowOnboardingWizard(false);
            setWizardKey((k) => k + 1);
          }}
          onSuccess={async (msg) => {
            setShowOnboardingWizard(false);
            setWizardKey((k) => k + 1);
            setBannerMsg(msg);
            await loadTabData("tenants");
          }}
        />
      ) : tab === "tenants" && selectedTenantId ? (
        <ClientDetailsView
          tenantId={selectedTenantId}
          onBack={() => setSelectedTenantId(null)}
          onTenantUpdated={async () => {
            await loadTabData("tenants");
          }}
          onBanner={setBannerMsg}
        />
      ) : tab === "tenants" ? (
        <div className="space-y-6">
          <DataTable
            title="Clients Directory"
            subtitle="Provision, inspect, upgrade packages, or suspend multi-tenant client stores"
            headerActions={
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                  <input
                    value={tenantQuery}
                    onChange={(e) => setTenantQuery(e.target.value)}
                    placeholder="Search clients..."
                    className="rounded border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pr-3 pl-8 text-[12px] focus:border-[#FF7900] focus:outline-none dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]"
                  />
                </div>
                <select
                  value={tenantStatusFilter}
                  onChange={(e) => setTenantStatusFilter(e.target.value)}
                  className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[12px] dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]"
                >
                  <option value="">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="onboarding">Onboarding</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setWizardKey((k) => k + 1);
                    setShowOnboardingWizard(true);
                  }}
                  className={accentBtnClass}
                >
                  + Add Client
                </button>
              </>
            }
            columns={[
              {
                key: "name",
                header: "Client",
                render: (t) => (
                  <button
                    type="button"
                    onClick={() => setSelectedTenantId(t.id)}
                    className="group cursor-pointer text-left"
                  >
                    <p className="font-semibold text-[#102544] group-hover:text-[#FF7900] dark:text-[#F8FAFC]">
                      {t.businessName}
                    </p>
                    <p className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {t.slug} · {t.industryType}
                    </p>
                  </button>
                ),
              },
              {
                key: "domains",
                header: "Website & Domains",
                render: (t) => {
                  const activeUrl = t.websiteConfig?.resolvedWebsiteUrl;
                  return (
                    <div className="flex flex-col gap-0.5 font-mono text-[12px]">
                      {activeUrl ? (
                        <a
                          href={activeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                        >
                          {activeUrl}
                        </a>
                      ) : (
                        <span className="font-sans text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          Website not configured
                        </span>
                      )}
                      {t.domains.map((d) => (
                        <span
                          key={d.id}
                          className="text-[11px] text-[#64748B] dark:text-[#94A3B8]"
                        >
                          {d.hostname} ({d.verificationStatus})
                        </span>
                      ))}
                    </div>
                  );
                },
              },
              {
                key: "package",
                header: "Package",
                render: (t) => (
                  <select
                    aria-label={`Package for ${t.businessName}`}
                    value={t.packageId}
                    onChange={async (e) => {
                      const nextPkgId = e.target.value;
                      const res = await adminApiFetch<{
                        ok?: boolean;
                        error?: string;
                        code?: string;
                        overQuotaResources?: Array<{
                          resource: string;
                          used: number;
                          newLimit: number;
                        }>;
                      }>(`/api/super-admin/tenants/${t.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ packageId: nextPkgId }),
                      });
                      if (
                        res.status === 409 &&
                        res.data?.code === "DOWNGRADE_OVER_QUOTA_CONFIRMATION_REQUIRED"
                      ) {
                        const summary = (res.data.overQuotaResources ?? [])
                          .map((r) => `${r.resource} (${r.used}/${r.newLimit})`)
                          .join(", ");
                        if (
                          typeof window !== "undefined" &&
                          window.confirm(
                            `Downgrading ${t.businessName} exceeds limits on: ${summary}. Existing data will stay intact and new additions will be blocked. Confirm downgrade?`
                          )
                        ) {
                          const confirmRes = await adminApiFetch<{ error?: string }>(
                            `/api/super-admin/tenants/${t.id}`,
                            {
                              method: "PATCH",
                              body: JSON.stringify({
                                packageId: nextPkgId,
                                confirmOverQuotaDowngrade: true,
                              }),
                            }
                          );
                          if (!confirmRes.ok) {
                            setBannerMsg(
                              confirmRes.data?.error ?? "Package downgrade failed."
                            );
                          } else {
                            setBannerMsg(`Updated package for ${t.businessName}.`);
                          }
                        }
                      } else if (!res.ok) {
                        setBannerMsg(res.data?.error ?? "Failed to update package.");
                      }
                      await loadTabData("tenants");
                    }}
                    className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[12px] dark:border-[#1E3557] dark:bg-[#0B1220]"
                  >
                    <option value="starter">Starter</option>
                    <option value="business">Business</option>
                    <option value="premium">Premium</option>
                  </select>
                ),
              },
              {
                key: "status",
                header: "Status",
                render: (t) => <StatusBadge label={t.status} />,
              },
              {
                key: "actions",
                header: "Actions",
                align: "right",
                render: (t) => (
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedTenantId(t.id)}
                      className={secondaryBtnClass}
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const nextStatus = t.status === "active" ? "suspended" : "active";
                        if (
                          nextStatus === "suspended" &&
                          !window.confirm(
                            `Suspend tenant ${t.businessName}? Storefront traffic will be blocked.`
                          )
                        ) {
                          return;
                        }
                        await adminApiFetch(`/api/super-admin/tenants/${t.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ status: nextStatus }),
                        });
                        await loadTabData("tenants");
                      }}
                      className={secondaryBtnClass}
                    >
                      {t.status === "active" ? "Suspend" : "Activate"}
                    </button>
                  </div>
                ),
              },
            ]}
            rows={tenantsList}
            rowKey={(t) => t.id}
            emptyTitle="No client tenants match the current filter"
          />
        </div>
      ) : null}

      {/* WEBSITES */}
      {tab === "websites" ? (
        <DataTable
          title="Tenant Websites"
          subtitle="Configured client websites, live storefront URLs, release states and verified domains"
          columns={[
            {
              key: "site",
              header: "Storefront",
              render: (t) => (
                <div>
                  <p className="font-semibold">{t.businessName}</p>
                  <p className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {t.slug} · {t.industryType}
                  </p>
                </div>
              ),
            },
            {
              key: "websiteUrl",
              header: "Storefront URL",
              render: (t) => {
                const activeUrl = t.websiteConfig?.resolvedWebsiteUrl;
                return activeUrl ? (
                  <a
                    href={activeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-[12px] font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                  >
                    {activeUrl}
                  </a>
                ) : (
                  <StatusBadge label="Not Configured" tone="neutral" showDot={false} />
                );
              },
            },
            {
              key: "domain",
              header: "Registered Domains",
              render: (t) => (
                <div className="flex flex-col gap-0.5 font-mono text-[12px]">
                  {t.domains.length > 0 ? (
                    t.domains.map((d) => (
                      <span key={d.id} className="text-[#64748B] dark:text-[#94A3B8]">
                        {d.hostname} ({d.verificationStatus})
                      </span>
                    ))
                  ) : (
                    <span className="font-sans text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      No domains registered
                    </span>
                  )}
                </div>
              ),
            },
            {
              key: "pkg",
              header: "Package",
              render: (t) => (
                <StatusBadge
                  label={formatPackageDisplayName(t.packageId)}
                  tone="navy"
                  showDot={false}
                />
              ),
            },
            {
              key: "devStatus",
              header: "Release State",
              render: (t) => <StatusBadge label={t.devStatus ?? "live"} />,
            },
            {
              key: "status",
              header: "Traffic",
              render: (t) => <StatusBadge label={t.status} />,
            },
            {
              key: "action",
              header: "Manage",
              align: "right",
              render: (t) => {
                const configuredWebsiteUrl = t.websiteConfig?.resolvedWebsiteUrl ?? null;
                return (
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTenantId(t.id);
                        setTab("tenants");
                      }}
                      className={secondaryBtnClass}
                    >
                      Configure URL
                    </button>
                    {configuredWebsiteUrl ? (
                      <a
                        href={configuredWebsiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={accentBtnClass}
                      >
                        Open Website
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        title="Configure a Website URL in Client Details first"
                        className={accentBtnClass}
                      >
                        Open Website
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setDomTenantId(t.id);
                        setTab("domains");
                      }}
                      className={secondaryBtnClass}
                    >
                      Connect Domain
                    </button>
                    <button
                      type="button"
                      onClick={() => openWorkspace(t.id)}
                      className={secondaryBtnClass}
                    >
                      Open Workspace
                    </button>
                  </div>
                );
              },
            },
          ]}
          rows={tenantsList}
          rowKey={(t) => t.id}
        />
      ) : null}

      {/* DOMAINS */}
      {tab === "domains" ? (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await adminApiFetch<{ error?: string }>("/api/super-admin/domains", {
                method: "POST",
                body: JSON.stringify({ tenantId: domTenantId, hostname: domHostname }),
              });
              setBannerMsg(
                res.ok ? "Domain registered (pending DNS TXT verification)." : (res.data.error ?? "Failed.")
              );
              if (res.ok) {
                setDomHostname("");
                await loadTabData("domains");
              }
            }}
            className={`${panelClass} grid gap-3 sm:grid-cols-3`}
          >
            <select
              value={domTenantId}
              onChange={(e) => setDomTenantId(e.target.value)}
              className={inputClass}
            >
              {tenantsList.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.businessName}
                </option>
              ))}
            </select>
            <input
              required
              value={domHostname}
              onChange={(e) => setDomHostname(e.target.value)}
              placeholder="shop.customdomain.com"
              className={inputClass}
            />
            <button type="submit" className={accentBtnClass}>
              <LinkIcon className="h-4 w-4" aria-hidden="true" />
              <span>Add Custom Domain</span>
            </button>
          </form>

          <DataTable
            title="Custom & Platform Domains"
            subtitle="Verified hostnames route live customer storefronts & /admin login"
            columns={[
              {
                key: "host",
                header: "Hostname",
                render: (d) => <span className="font-mono font-medium">{d.hostname}</span>,
              },
              {
                key: "tenant",
                header: "Client",
                render: (d) => d.tenantName,
              },
              {
                key: "verify",
                header: "Verification",
                render: (d) => <StatusBadge label={d.verificationStatus} />,
              },
              {
                key: "ssl",
                header: "SSL",
                render: (d) => <StatusBadge label={d.sslStatus} />,
              },
              {
                key: "token",
                header: "TXT Proof Token",
                render: (d) => (
                  <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {d.verificationToken ?? "Verified"}
                  </span>
                ),
              },
              {
                key: "actions",
                header: "Actions",
                align: "right",
                render: (d) => (
                  <div className="flex items-center justify-end gap-2">
                    {d.verificationStatus !== "verified" ? (
                      <>
                        <input
                          value={verifyTokens[d.id] ?? ""}
                          onChange={(e) =>
                            setVerifyTokens((prev) => ({ ...prev, [d.id]: e.target.value }))
                          }
                          placeholder="TXT Proof Token"
                          className="w-36 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 font-mono text-[11px] dark:border-[#1E3557] dark:bg-[#0B1220]"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await adminApiFetch<{ ok?: boolean }>(
                              `/api/super-admin/domains/${d.id}`,
                              {
                                method: "POST",
                                body: JSON.stringify({
                                  verificationToken: verifyTokens[d.id] ?? "",
                                }),
                              }
                            );
                            setBannerMsg(res.ok ? "Domain verified." : "Verification proof mismatch.");
                            await loadTabData("domains");
                          }}
                          className={accentBtnClass}
                        >
                          Verify
                        </button>
                      </>
                    ) : null}
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Remove domain ${d.hostname}?`)) return;
                        await adminApiFetch(`/api/super-admin/domains/${d.id}`, {
                          method: "DELETE",
                        });
                        await loadTabData("domains");
                      }}
                      aria-label="Remove domain"
                      className="cursor-pointer rounded p-1.5 text-[#DC2626] hover:bg-[#FEE2E2]/60"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ),
              },
            ]}
            rows={domainsList}
            rowKey={(d) => d.id}
            emptyTitle="No domains registered yet"
          />
        </div>
      ) : null}

      {/* PACKAGES */}
      {tab === "packages" ? (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            {packagesList.map((pkg) => (
              <article key={pkg.id} className={panelClass}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] font-semibold uppercase text-[#E06A00]">
                      Plan Tier
                    </p>
                    <h2 className="text-[18px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                      {formatPackageDisplayName(pkg.id, pkg.name)}
                    </h2>
                  </div>
                  <Package className="h-5 w-5 text-[#FF7900]" aria-hidden="true" />
                </div>
                <div className="mt-4 space-y-1 border-y border-[#E2E8F0] py-3 text-[13px] dark:border-[#1E3557]">
                  <p>
                    Setup Fee:{" "}
                    <strong className="tabular-nums">{formatINR(pkg.oneTimePriceInr)}</strong>
                  </p>
                  <p>
                    Monthly Fee:{" "}
                    <strong className="tabular-nums">{formatINR(pkg.monthlyPriceInr)}/mo</strong>
                    {typeof pkg.freeHostingMonths === "number"
                      ? ` · ${pkg.freeHostingMonths} mo free`
                      : ""}
                  </p>
                  <p className="text-[#64748B] dark:text-[#94A3B8]">
                    Quotas: {pkg.maxProducts ?? "Unlimited"} products · {pkg.maxStaffUsers} staff
                    user(s)
                    {pkg.storageLimitMb
                      ? ` · ${pkg.storageLimitMb >= 1024 ? `${(pkg.storageLimitMb / 1024).toFixed(pkg.storageLimitMb % 1024 === 0 ? 0 : 1)} GB` : `${pkg.storageLimitMb} MB`} storage`
                      : ""}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                  <span>
                    {
                      pkg.enabledFeatures.filter((k) => !HIDDEN_LEGACY_DESIGN_FEATURE_KEYS.has(k))
                        .length
                    }{" "}
                    business capability entitlement(s)
                  </span>
                  {typeof pkg.affectedTenantCount === "number" ? (
                    <span className="font-mono text-[11px]">
                      {pkg.affectedTenantCount} tenant(s)
                    </span>
                  ) : null}
                </div>
                <div className="mt-3 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingPackage(pkg)}
                    className={`${primaryBtnClass} w-full`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit Limits &amp; Pricing</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("features")}
                    className={`${secondaryBtnClass} w-full`}
                  >
                    <span>Configure Feature Matrix</span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          <PackageEditModal
            open={Boolean(editingPackage)}
            pkg={editingPackage}
            packageDisplayName={
              editingPackage ? formatPackageDisplayName(editingPackage.id, editingPackage.name) : ""
            }
            onClose={() => setEditingPackage(null)}
            onSaved={async (msg) => {
              setBannerMsg(msg);
              await loadTabData("packages", () => false);
            }}
          />
        </div>
      ) : null}

      {/* FEATURE MANAGEMENT */}
      {tab === "features" ? (
        <FeatureManagementMatrix
          packages={packagesList}
          backendFeatureCatalog={featureCatalog}
          loading={packagesLoading}
          loadError={packagesError}
          onReload={async () => {
            await loadTabData("features", () => false);
          }}
          onSuccessNotice={(msg) => setBannerMsg(msg)}
        />
      ) : null}

      {/* EXTENSIONS MANAGEMENT */}
      {tab === "extensions" ? <ExtensionsManagementView onBanner={setBannerMsg} /> : null}

      {/* MEDIA & STORAGE MANAGEMENT */}
      {tab === "media" ? (
        <div className="space-y-6">
          <StorageManagementView />
          <DataTable
            title="Public Product Media Registry (D1 Metadata)"
            subtitle="Tenant-scoped storefront images indexed in product_images"
            columns={[
              { key: "tenant", header: "Client", render: (m) => m.tenantName },
              {
                key: "key",
                header: "R2 Object Key",
                render: (m) => <span className="font-mono text-[12px]">{m.r2Key}</span>,
              },
              {
                key: "alt",
                header: "Alt Text",
                render: (m) => m.altText || "—",
              },
            ]}
            rows={ops.mediaLibrary?.productMedia ?? []}
            rowKey={(m) => m.id}
            emptyTitle="No product images indexed in D1 yet"
          />
        </div>
      ) : null}

      {/* SUBSCRIPTIONS */}
      {tab === "subscriptions" ? (
        <DataTable
          title="Client Subscriptions"
          subtitle="Monthly maintenance billing status tracked per tenant"
          columns={[
            {
              key: "tenant",
              header: "Client",
              render: (s) => <span className="font-semibold">{s.tenantName}</span>,
            },
            { key: "pkg", header: "Package", render: (s) => s.packageName },
            {
              key: "fee",
              header: "Monthly Fee",
              render: (s) => <span className="tabular-nums">{formatINR(s.monthlyFeeInr)}/mo</span>,
            },
            {
              key: "status",
              header: "Status",
              render: (s) => <StatusBadge label={s.status} />,
            },
            {
              key: "update",
              header: "Manage Status",
              align: "right",
              render: (s) => (
                <select
                  aria-label={`Subscription status for ${s.tenantName}`}
                  value={s.status}
                  onChange={async (e) => {
                    await adminApiFetch("/api/super-admin/subscriptions", {
                      method: "PATCH",
                      body: JSON.stringify({ id: s.id, status: e.target.value }),
                    });
                    await loadTabData("subscriptions");
                  }}
                  className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[12px] dark:border-[#1E3557] dark:bg-[#0B1220]"
                >
                  <option value="active">active</option>
                  <option value="past_due">past_due</option>
                  <option value="cancelled">cancelled</option>
                </select>
              ),
            },
          ]}
          rows={subsList}
          rowKey={(s) => s.id}
          emptyTitle="No subscriptions provisioned yet"
        />
      ) : null}

      {/* PAYMENTS */}
      {tab === "payments" ? (
        <DataTable
          title="Payments Ledger"
          subtitle="Checkout, setup fee, and monthly maintenance records from D1 payments"
          columns={[
            { key: "tenant", header: "Client", render: (p) => p.tenantName },
            { key: "type", header: "Type", render: (p) => p.paymentType },
            { key: "provider", header: "Gateway", render: (p) => p.provider },
            {
              key: "amount",
              header: "Amount",
              render: (p) => <span className="font-semibold tabular-nums">{formatINR(p.amountInr)}</span>,
            },
            { key: "status", header: "Status", render: (p) => <StatusBadge label={p.status} /> },
            {
              key: "date",
              header: "Recorded",
              render: (p) => formatShortTimestamp(p.createdAt),
            },
          ]}
          rows={ops.payments ?? []}
          rowKey={(p) => p.id}
          emptyTitle="No payment transactions recorded in D1 yet"
          emptyDescription="Once Razorpay or manual setup/maintenance payments are logged, they will appear here."
        />
      ) : null}

      {/* INVOICES */}
      {tab === "invoices" ? (
        <DataTable
          title="Invoices & Billing Statements"
          subtitle="Derived from active subscription billing commitments and recorded payments"
          columns={[
            {
              key: "ref",
              header: "Reference",
              render: (s) => <span className="font-mono text-[12px]">{s.id}</span>,
            },
            { key: "client", header: "Client", render: (s) => s.tenantName },
            { key: "plan", header: "Plan", render: (s) => s.packageName },
            {
              key: "amount",
              header: "Recurring Amount",
              render: (s) => <span className="font-semibold tabular-nums">{formatINR(s.monthlyFeeInr)}</span>,
            },
            {
              key: "nextBilling",
              header: "Next Cycle",
              render: (s) => s.nextBillingDate || "Unscheduled",
            },
            { key: "status", header: "Status", render: (s) => <StatusBadge label={s.status} /> },
          ]}
          rows={subsList}
          rowKey={(s) => s.id}
          emptyTitle="No billing schedules recorded"
        />
      ) : null}

      {/* USERS */}
      {tab === "users" ? (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await adminApiFetch<{ error?: string }>("/api/super-admin/memberships", {
                method: "POST",
                body: JSON.stringify({
                  email: assignEmail,
                  tenantId: assignTenantId,
                  roleId: assignRoleId,
                }),
              });
              setBannerMsg(res.ok ? "Store membership assigned." : (res.data.error ?? "Failed."));
              if (res.ok) {
                setAssignEmail("");
                await loadTabData("users");
              }
            }}
            className={`${panelClass} grid gap-3 sm:grid-cols-4`}
          >
            <input
              type="email"
              required
              value={assignEmail}
              onChange={(e) => setAssignEmail(e.target.value)}
              placeholder="User Email"
              className={inputClass}
            />
            <select
              value={assignTenantId}
              onChange={(e) => setAssignTenantId(e.target.value)}
              className={inputClass}
            >
              {tenantsList.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.businessName}
                </option>
              ))}
            </select>
            <select
              value={assignRoleId}
              onChange={(e) => setAssignRoleId(e.target.value)}
              className={inputClass}
            >
              <option value="store_owner">store_owner</option>
              <option value="store_manager">store_manager</option>
              <option value="product_manager">product_manager</option>
              <option value="order_manager">order_manager</option>
            </select>
            <button type="submit" className={accentBtnClass}>
              Assign Membership
            </button>
          </form>

          <DataTable
            title="Global Platform & Store Users"
            subtitle="Shared identity table with strict isolation between Super Admin and tenant store memberships"
            headerActions={
              <input
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                placeholder="Search users..."
                className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[12px] dark:border-[#1E3557] dark:bg-[#0B1220]"
              />
            }
            columns={[
              {
                key: "user",
                header: "User",
                render: (u) => (
                  <div>
                    <p className="font-semibold">
                      {u.fullName} {u.isPlatformAdmin ? "· SUPER ADMIN" : ""}
                    </p>
                    <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">{u.email}</p>
                  </div>
                ),
              },
              {
                key: "stores",
                header: "Store Memberships",
                render: (u) =>
                  u.memberships.map((m) => `${m.tenantName} (${m.roleId})`).join(", ") || "None",
              },
              {
                key: "status",
                header: "Status",
                render: (u) => <StatusBadge label={u.status} />,
              },
              {
                key: "action",
                header: "Actions",
                align: "right",
                render: (u) => (
                  <button
                    type="button"
                    onClick={async () => {
                      const next = u.status === "active" ? "disabled" : "active";
                      if (next === "disabled" && !window.confirm(`Disable account ${u.email}?`)) {
                        return;
                      }
                      const res = await adminApiFetch<{ error?: string }>(
                        `/api/super-admin/users/${u.id}`,
                        {
                          method: "PATCH",
                          body: JSON.stringify({ status: next }),
                        }
                      );
                      if (!res.ok) setBannerMsg(res.data.error ?? "Failed.");
                      await loadTabData("users");
                    }}
                    className={secondaryBtnClass}
                  >
                    {u.status === "active" ? "Disable" : "Enable"}
                  </button>
                ),
              },
            ]}
            rows={usersList}
            rowKey={(u) => u.id}
          />
        </div>
      ) : null}

      {/* ROLES & PERMISSIONS */}
      {tab === "roles" ? (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {(ops.roles ?? []).map((role) => (
              <article key={role.id} className={panelClass}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] font-semibold uppercase text-[#E06A00]">
                      {role.scope}
                    </p>
                    <h3 className="text-[16px] font-semibold">{role.name}</h3>
                  </div>
                  <StatusBadge label={`${role.permissionIds.length} perms`} tone="navy" showDot={false} />
                </div>
                <p className="mt-2 text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                  {role.description}
                </p>
                <div className="mt-3 flex flex-wrap gap-1">
                  {role.permissionIds.slice(0, 6).map((pid) => (
                    <span
                      key={pid}
                      className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] dark:bg-[#1E3557]"
                    >
                      {pid}
                    </span>
                  ))}
                  {role.permissionIds.length > 6 ? (
                    <span className="text-[11px] text-[#64748B]">
                      +{role.permissionIds.length - 6} more
                    </span>
                  ) : null}
                </div>
              </article>
            ))}
          </div>

          <DataTable
            title="Normalized RBAC Permissions Catalog"
            subtitle="Server-verified permissions enforced by requirePlatformSuperAdmin() and requireStoreMember()"
            columns={[
              {
                key: "id",
                header: "Permission Key",
                render: (p) => <span className="font-mono text-[12px] font-medium">{p.id}</span>,
              },
              { key: "scope", header: "Scope", render: (p) => <StatusBadge label={p.scope} /> },
              { key: "resource", header: "Resource", render: (p) => p.resource },
              { key: "action", header: "Action", render: (p) => p.action },
              { key: "desc", header: "Description", render: (p) => p.description },
            ]}
            rows={ops.permissions ?? []}
            rowKey={(p) => p.id}
          />
        </div>
      ) : null}

      {/* ANALYTICS */}
      {tab === "analytics" ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KPICard
              label="Active MRR"
              value={formatINR(stats.monthlyRecurringRevenueInr ?? 0)}
              sublabel="Active D1 contracts"
              icon={IndianRupee}
            />
            <KPICard
              label="Annual Run Rate"
              value={formatINR(stats.annualRecurringRevenueInr ?? 0)}
              sublabel="Projected 12 months"
              icon={BarChart3}
            />
            <KPICard
              label="Verified Domains"
              value={`${stats.verifiedDomains ?? 0} / ${stats.totalDomains ?? 0}`}
              sublabel="Custom & platform routing"
              icon={Globe}
            />
            <KPICard
              label="Verified Releases"
              value={stats.verifiedDeploymentsCount ?? 0}
              sublabel={`${stats.deploymentBatchesCount ?? 0} total deployment batches`}
              icon={Rocket}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <ChartCard title="Industry Breakdown" subtitle="Distribution across onboarded tenants">
              <div className="space-y-2.5">
                {(overview.categoryDistribution ?? []).length === 0 ? (
                  <p className="text-[13px] text-[#64748B]">No tenant industries recorded yet.</p>
                ) : (
                  (overview.categoryDistribution ?? []).map((c, idx) => (
                    <div key={c.category} className="space-y-1">
                      <div className="flex justify-between text-[13px]">
                        <span className="capitalize">{c.category}</span>
                        <span className="font-medium tabular-nums">
                          {c.count} ({c.pct}%)
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-[#1E3557]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${c.pct}%`,
                            backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length],
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </ChartCard>

            <ChartCard title="Package Adoption" subtitle="Subscriptions & client allocation">
              <div className="space-y-2.5">
                {(overview.subscriptionDistribution ?? []).map((p, idx) => (
                  <div key={p.packageId} className="space-y-1">
                    <div className="flex justify-between text-[13px]">
                      <span>{formatPackageDisplayName(p.packageId, p.packageName)}</span>
                      <span className="font-medium tabular-nums">
                        {p.clientCount} ({p.pct}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-[#1E3557]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${p.pct}%`,
                          backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </ChartCard>
          </div>
        </div>
      ) : null}

      {/* READ-ONLY DATABASE EXPLORER */}
      {tab === "db_explorer" ? (
        <DataTable
          title="Database Explorer (Read-Only D1 Schema Telemetry)"
          subtitle="Allowlisted table row counts from Cloudflare D1. Arbitrary SQL queries & credential columns are restricted."
          columns={[
            {
              key: "table",
              header: "Table",
              render: (r) => (
                <span className="inline-flex items-center gap-2 font-mono text-[13px] font-semibold">
                  <Database className="h-3.5 w-3.5 text-[#FF7900]" aria-hidden="true" />
                  {r.table}
                </span>
              ),
            },
            { key: "scope", header: "Scope", render: (r) => <StatusBadge label={r.scope} /> },
            {
              key: "rows",
              header: "Row Count",
              render: (r) => <span className="font-semibold tabular-nums">{r.rowCount}</span>,
            },
            { key: "purpose", header: "Purpose", render: (r) => r.purpose },
          ]}
          rows={ops.dbCatalog ?? []}
          rowKey={(r) => r.table}
        />
      ) : null}

      {/* AUDIT LOGS */}
      {tab === "audit" ? (
        <DataTable
          title="Immutable Audit Logs"
          subtitle="Security, authentication, RBAC and tenant mutation trail"
          headerActions={
            <select
              value={auditScope}
              onChange={(e) => {
                setAuditScope(e.target.value);
                setAuditPage(1);
              }}
              className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[12px] dark:border-[#1E3557] dark:bg-[#0B1220]"
            >
              <option value="">All Scopes</option>
              <option value="platform">Platform</option>
              <option value="tenant">Tenant</option>
            </select>
          }
          columns={[
            {
              key: "action",
              header: "Action",
              render: (a) => (
                <span className="inline-flex items-center gap-1.5 font-mono text-[12px] font-semibold">
                  <ScrollText className="h-3.5 w-3.5 text-[#FF7900]" aria-hidden="true" />
                  {a.action}
                </span>
              ),
            },
            { key: "scope", header: "Scope", render: (a) => <StatusBadge label={a.scope} /> },
            {
              key: "target",
              header: "Target",
              render: (a) => `${a.targetType} ${a.targetId ?? ""}`,
            },
            {
              key: "time",
              header: "Timestamp",
              render: (a) => formatShortTimestamp(a.createdAt),
            },
          ]}
          rows={auditList}
          rowKey={(a) => a.id}
          footer={
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-[#64748B] dark:text-[#94A3B8]">
                Page {auditPage} of {auditTotalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={auditPage <= 1}
                  onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                  className={`${secondaryBtnClass} disabled:opacity-40`}
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={auditPage >= auditTotalPages}
                  onClick={() => setAuditPage((p) => p + 1)}
                  className={`${secondaryBtnClass} disabled:opacity-40`}
                >
                  Next
                </button>
              </div>
            </div>
          }
        />
      ) : null}

      {/* SYSTEM HEALTH */}
      {tab === "system_health" ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KPICard
              label="Cloudflare D1 Database"
              value={ops.systemHealth?.d1Connected ? "Connected" : "Checking"}
              badgeText={ops.systemHealth?.scalabilityReadiness?.latestMigration ?? "sqlite_d1"}
              badgeTone="success"
              sublabel={`Avg ${ops.systemHealth?.dbTelemetry?.avgDurationMs ?? 0}ms · P95 ${ops.systemHealth?.dbTelemetry?.p95DurationMs ?? 0}ms`}
              icon={Server}
            />
            <KPICard
              label="Query Telemetry (Isolate)"
              value={ops.systemHealth?.dbTelemetry?.totalQueries ?? 0}
              badgeText={`${ops.systemHealth?.dbTelemetry?.slowQueryCount ?? 0} slow`}
              badgeTone={(ops.systemHealth?.dbTelemetry?.slowQueryCount ?? 0) > 10 ? "warning" : "success"}
              sublabel={`Max ${ops.systemHealth?.dbTelemetry?.maxDurationMs ?? 0}ms · Errors ${ops.systemHealth?.dbTelemetry?.errorCount ?? 0}`}
              icon={Activity}
            />
            <KPICard
              label="Tenant Cache Layer"
              value={`${ops.systemHealth?.cacheStats?.hitRatePct ?? 0}% hit`}
              badgeText={`${ops.systemHealth?.cacheStats?.l1Entries ?? 0}/${ops.systemHealth?.cacheStats?.l1MaxEntries ?? 500} L1`}
              badgeTone="navy"
              sublabel={`${ops.systemHealth?.cacheStats?.hits ?? 0} hits · ${ops.systemHealth?.cacheStats?.misses ?? 0} misses · ${ops.systemHealth?.cacheStats?.invalidations ?? 0} inv`}
              icon={Database}
            />
            <KPICard
              label="Super Admin MFA Policy"
              value={ops.systemHealth?.mfaRequiredForSuperAdmin ? "Enforced" : "Deferred"}
              badgeText={ops.systemHealth?.mfaRequiredForSuperAdmin ? "Production" : "Testing"}
              badgeTone={ops.systemHealth?.mfaRequiredForSuperAdmin ? "success" : "warning"}
              sublabel={`${ops.systemHealth?.verifiedDomains ?? 0} verified / ${ops.systemHealth?.pendingDomains ?? 0} pending domains`}
              icon={ShieldCheck}
            />
          </div>

          <div className={panelClass}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-semibold">
                  D1 Scalability, Sharding &amp; PostgreSQL Migration Thresholds
                </h2>
                <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                  Shard strategy: {ops.systemHealth?.scalabilityReadiness?.shardingStrategy ?? "Hash-routed by tenant_id"} • Backup: {ops.systemHealth?.scalabilityReadiness?.backupStrategy ?? "D1 Time Travel + R2 export"}
                </p>
              </div>
              <StatusBadge
                label={ops.systemHealth?.scalabilityReadiness?.engine ?? "sqlite_d1"}
                tone="navy"
                showDot={false}
              />
            </div>

            <DataTable
              columns={[
                { key: "metric", header: "Scalability Threshold", render: (m) => m.label },
                {
                  key: "current",
                  header: "Observed Value",
                  render: (m) => (
                    <span className="font-semibold tabular-nums">
                      {m.currentValue} {m.unit}
                    </span>
                  ),
                },
                {
                  key: "warn",
                  header: "Warning Threshold",
                  render: (m) => <span className="tabular-nums">{m.warningThreshold} {m.unit}</span>,
                },
                {
                  key: "migrate",
                  header: "Shard / PG Threshold",
                  render: (m) => <span className="tabular-nums">{m.migrateThreshold} {m.unit}</span>,
                },
                { key: "status", header: "Status", render: (m) => <StatusBadge label={m.status} /> },
              ]}
              rows={ops.systemHealth?.scalabilityReadiness?.migrationThresholds ?? []}
              rowKey={(m) => m.id}
            />
          </div>

          <DataTable
            title="Slow Query Monitor (>= 50ms)"
            subtitle="Recent D1 queries exceeding latency threshold in the current Worker isolate"
            columns={[
              {
                key: "op",
                header: "Operation",
                render: (q) => <span className="font-mono text-[12px] font-semibold">{q.operation}</span>,
              },
              { key: "scope", header: "Scope", render: (q) => <StatusBadge label={q.scope} /> },
              {
                key: "dur",
                header: "Duration",
                render: (q) => <span className="font-semibold tabular-nums">{q.durationMs.toFixed(1)} ms</span>,
              },
              {
                key: "rows",
                header: "Rows",
                render: (q) => <span className="tabular-nums">{q.rows ?? "—"}</span>,
              },
              {
                key: "at",
                header: "Recorded",
                render: (q) => formatShortTimestamp(q.recordedAt),
              },
            ]}
            rows={ops.systemHealth?.dbTelemetry?.recentSlowQueries ?? []}
            rowKey={(q) => `${q.operation}-${q.recordedAt}`}
            emptyTitle="Zero slow queries recorded (>= 50ms)"
            emptyDescription="Queries exceeding 50ms appear here automatically for index optimization."
          />

          <DataTable
            title="Recent Deployment Batches"
            subtitle="Verified multi-tenant Cloudflare Workers & Pages releases"
            columns={[
              {
                key: "env",
                header: "Environment",
                render: (b) => <StatusBadge label={b.environment} tone="navy" />,
              },
              { key: "ref", header: "Deployment Ref", render: (b) => b.deploymentRef },
              {
                key: "sha",
                header: "Git SHA",
                render: (b) => <span className="font-mono text-[12px]">{b.gitCommitSha}</span>,
              },
              { key: "status", header: "Status", render: (b) => <StatusBadge label={b.status} /> },
              {
                key: "time",
                header: "Deployed",
                render: (b) => formatShortTimestamp(b.deployedAt),
              },
            ]}
            rows={ops.systemHealth?.recentDeployments ?? []}
            rowKey={(b) => b.id}
            emptyTitle="No deployment batches recorded yet"
          />
        </div>
      ) : null}

      {/* PLATFORM SETTINGS */}
      {tab === "settings" ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await adminApiFetch("/api/super-admin/settings", {
              method: "PUT",
              body: JSON.stringify({
                brandName: platBrandName,
                primaryDomain: platPrimaryDomain,
                demoDomain: platDemoDomain,
                supportEmail: platSupportEmail,
                supportWhatsapp: platSupportWhatsapp,
                mfaRequiredForSuperAdmin: platMfaRequired,
              }),
            });
            setBannerMsg(res.ok ? "Platform settings updated." : "Update failed.");
          }}
          className={`${panelClass} grid gap-4 sm:grid-cols-2`}
        >
          <div className="sm:col-span-2">
            <h2 className="text-[18px] font-semibold">Global Platform Settings</h2>
            <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
              Controls central branding, primary/demo domain host classification, and Super Admin security policy.
            </p>
          </div>
          <label className="space-y-1">
            <span className="text-[12px] font-medium">Platform Brand Name</span>
            <input
              value={platBrandName}
              onChange={(e) => setPlatBrandName(e.target.value)}
              placeholder="Platform Brand Name"
              className={inputClass}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[12px] font-medium">Primary Hostname</span>
            <input
              value={platPrimaryDomain}
              onChange={(e) => setPlatPrimaryDomain(e.target.value)}
              placeholder="Primary Domain"
              className={inputClass}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[12px] font-medium">Demo Hostname</span>
            <input
              value={platDemoDomain}
              onChange={(e) => setPlatDemoDomain(e.target.value)}
              placeholder="Demo Domain"
              className={inputClass}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[12px] font-medium">Support Email</span>
            <input
              value={platSupportEmail}
              onChange={(e) => setPlatSupportEmail(e.target.value)}
              placeholder="Support Email"
              className={inputClass}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[12px] font-medium">Support WhatsApp</span>
            <input
              value={platSupportWhatsapp}
              onChange={(e) => setPlatSupportWhatsapp(e.target.value)}
              placeholder="Support WhatsApp"
              className={inputClass}
            />
          </label>
          <label className="flex items-center gap-2.5 self-end pb-2 text-[13px] font-medium">
            <input
              type="checkbox"
              checked={platMfaRequired}
              onChange={(e) => setPlatMfaRequired(e.target.checked)}
              className="rounded border-[#CBD5E1] text-[#FF7900] focus:ring-[#FF7900]"
            />
            <span>Require TOTP MFA for Super Admin (Production Policy)</span>
          </label>
          <button type="submit" className={`${accentBtnClass} sm:col-span-2`}>
            Save Platform Settings
          </button>
        </form>
      ) : null}
    </AdminLayout>
  );
}
