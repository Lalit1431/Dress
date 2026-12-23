"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import {
  CANONICAL_PACKAGE_META,
  CANONICAL_PACKAGE_ORDER,
} from "@shared/contracts/packages";
import { adminApiFetch } from "@/components/shared/store-admin/clientApi";
import { formatINR } from "@/lib/utils";
import { StatusBadge } from "./ui/StatusBadge";

export interface MatrixPackageItem {
  id: string;
  name: string;
  badge?: string;
  oneTimePriceInr: number;
  monthlyPriceInr: number;
  maxProducts: number | null;
  maxStaffUsers: number;
  storageLimitMb?: number;
  freeHostingMonths?: number;
  enabledFeatures: string[];
}

export interface BackendFeatureOption {
  key: string;
  label: string;
}

export type FeatureGroupId =
  | "core_management"
  | "sales_commerce"
  | "marketing_seo"
  | "advanced_business"
  | "planned";

export interface FeatureMatrixDefinition {
  key: string;
  name: string;
  description: string;
  group: FeatureGroupId;
  planned?: boolean;
  coreProtected?: boolean;
}

/**
 * Legacy template/presentation feature keys kept hidden from active package design
 * controls because independent client websites own their layout, motion, navigation,
 * and visual presentation. These keys are preserved intact on save for backward
 * compatibility with existing database records and legacy storefronts.
 */
export const HIDDEN_LEGACY_DESIGN_FEATURE_KEYS = new Set<string>([
  "standardHomepage",
  "premiumHomepage",
  "heroAnimations",
  "gsapAnimations",
  "megaMenu",
  "productQuickView",
  "instagramGallery",
  "editorialBanner",
  "occasionSection",
  "aboutPage",
  "contactPage",
]);

export const FEATURE_MATRIX_GROUP_META: Array<{
  id: FeatureGroupId;
  title: string;
  subtitle: string;
}> = [
  {
    id: "core_management",
    title: "Core Business Management",
    subtitle:
      "Operational Store Admin capabilities and public storefront APIs included across Starter, Business, and Premium.",
  },
  {
    id: "sales_commerce",
    title: "Sales & Commerce",
    subtitle:
      "Customer enquiry, shopping cart persistence, wishlist, and wholesale lead workflows.",
  },
  {
    id: "marketing_seo",
    title: "Marketing & SEO",
    subtitle:
      "Search engine metadata, OpenGraph sharing tags, and storefront discoverability.",
  },
  {
    id: "advanced_business",
    title: "Advanced Business Features",
    subtitle:
      "Higher-tier storefront search, collection filtering, and catalogue merchandising capabilities.",
  },
  {
    id: "planned",
    title: "Planned Features",
    subtitle:
      "Roadmap capabilities tracked for package entitlements; backend APIs are not yet operational.",
  },
];

export const FEATURE_MATRIX_DEFINITIONS: FeatureMatrixDefinition[] = [
  // 1. Core Business Management
  {
    key: "adminDashboard",
    name: "Store Admin Portal & Staff Access",
    description:
      "Authenticated Store Admin dashboard, role-based access, and team invitations up to package staff limits.",
    group: "core_management",
    coreProtected: true,
  },
  {
    key: "productManagement",
    name: "Product Management (CRUD & Bulk Import)",
    description:
      "Create, edit, activate/deactivate products, and validate/import CSV or XLSX catalogues within plan quotas.",
    group: "core_management",
    coreProtected: true,
  },
  {
    key: "categoryManagement",
    name: "Category Management",
    description:
      "Organize store categories, display sort order, active visibility, and R2 category imagery.",
    group: "core_management",
    coreProtected: true,
  },
  {
    key: "inventoryManagement",
    name: "Inventory & Stock Management",
    description:
      "Track SKU stock levels, size/colour variants, available quantities, and low-stock indicators.",
    group: "core_management",
    coreProtected: true,
  },
  {
    key: "websiteManagement",
    name: "Website Content, Branding & Media",
    description:
      "Manage business name, logo, favicon, homepage copy, contact details, policies, and R2 media uploads.",
    group: "core_management",
    coreProtected: true,
  },
  {
    key: "productCatalogue",
    name: "Public Product Catalogue API",
    description:
      "Expose active storefront product listings and paginated catalogue endpoints for independent client frontends.",
    group: "core_management",
    coreProtected: true,
  },
  {
    key: "productDetails",
    name: "Product Detail & Variant API",
    description:
      "Serve slug-based product details, gallery media, pricing visibility, and variant availability.",
    group: "core_management",
    coreProtected: true,
  },
  {
    key: "categoryNavigation",
    name: "Category Listing & Counts API",
    description:
      "Serve active categories and live active product counts via public storefront APIs.",
    group: "core_management",
    coreProtected: true,
  },

  // 2. Sales & Commerce
  {
    key: "whatsappEnquiry",
    name: "WhatsApp Product Enquiry",
    description:
      "Direct product-level WhatsApp enquiries (automatically narrowed when Business Mode is Catalogue Only).",
    group: "sales_commerce",
    coreProtected: true,
  },
  {
    key: "shoppingCart",
    name: "Shopping Cart & Bag Persistence",
    description:
      "Persistent tenant-isolated multi-item shopping cart with live price and stock revalidation before checkout.",
    group: "sales_commerce",
  },
  {
    key: "whatsappOrdering",
    name: "WhatsApp Multi-Item Bag Checkout",
    description:
      "Generate verified multi-item cart summaries with live prices and quantities for WhatsApp ordering.",
    group: "sales_commerce",
  },
  {
    key: "wishlist",
    name: "Saved Wishlist & Revalidation",
    description:
      "Allow shoppers to save favourites locally with tenant-isolated batch availability revalidation.",
    group: "sales_commerce",
  },
  {
    key: "resellerEnquiries",
    name: "Wholesale & Reseller Lead Capture",
    description:
      "Structured bulk/B2B reseller enquiry workflow for boutiques and trade buyers.",
    group: "sales_commerce",
  },

  // 3. Marketing & SEO
  {
    key: "basicSeo",
    name: "Basic SEO Metadata",
    description:
      "Public storefront SEO title and meta description managed from Store Admin Website Settings.",
    group: "marketing_seo",
    coreProtected: true,
  },
  {
    key: "advancedSeo",
    name: "Enhanced OpenGraph & Rich SEO",
    description:
      "Social sharing OpenGraph image (`ogImageUrl`) and extended search metadata configuration.",
    group: "marketing_seo",
  },

  // 4. Advanced Business Features
  {
    key: "productSearch",
    name: "Storefront Product Search",
    description:
      "Keyword product search across active catalogue items (`GET /api/v1/storefront/:tenant/products?search=`).",
    group: "advanced_business",
  },
  {
    key: "productFilters",
    name: "Catalogue Filtering & Sorting",
    description:
      "Category filtering, New Arrival/Bestseller/Trending filters, and price or newest sorting.",
    group: "advanced_business",
  },

  // 5. Planned Features
  {
    key: "customerAuth",
    name: "Customer Registration & Login",
    description:
      "Customer storefront accounts and authentication. Backend APIs are not implemented yet.",
    group: "planned",
    planned: true,
  },
  {
    key: "paymentGateway",
    name: "Online Payment Gateway Integration",
    description:
      "Automated online checkout and payment gateway webhooks. Checkout APIs are pending implementation.",
    group: "planned",
    planned: true,
  },
  {
    key: "orderManagement",
    name: "Order Lifecycle Management",
    description:
      "Store Admin order processing and fulfillment transitions. Order APIs are pending implementation.",
    group: "planned",
    planned: true,
  },
  {
    key: "orderTracking",
    name: "Customer Order Tracking",
    description:
      "Self-serve customer shipment and order lookup. Public tracking APIs are pending implementation.",
    group: "planned",
    planned: true,
  },
  {
    key: "salesAnalytics",
    name: "Sales & Revenue Analytics",
    description:
      "Store-level revenue and conversion analytics endpoints. Reporting APIs are pending implementation.",
    group: "planned",
    planned: true,
  },
  {
    key: "couponManagement",
    name: "Coupon & Discount Management",
    description:
      "Promotional discount code engine. Database schema and backend APIs are not implemented yet.",
    group: "planned",
    planned: true,
  },
];

const MATRIX_DEF_BY_KEY = new Map(FEATURE_MATRIX_DEFINITIONS.map((d) => [d.key, d]));

const PACKAGE_DISPLAY_META: Record<string, { label: string; badge: string }> = {
  starter: {
    label: CANONICAL_PACKAGE_META.starter.name,
    badge: CANONICAL_PACKAGE_META.starter.badge,
  },
  business: {
    label: CANONICAL_PACKAGE_META.business.name,
    badge: CANONICAL_PACKAGE_META.business.badge,
  },
  premium: {
    label: CANONICAL_PACKAGE_META.premium.name,
    badge: CANONICAL_PACKAGE_META.premium.badge,
  },
};

const PACKAGE_ORDER = CANONICAL_PACKAGE_ORDER;

function sortPackages(items: MatrixPackageItem[]): MatrixPackageItem[] {
  const rank = new Map<string, number>(PACKAGE_ORDER.map((id, idx) => [id, idx]));
  return [...items].sort((a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99));
}

function formatStorageLabel(mb?: number): string {
  if (!mb || mb <= 0) return "Standard Storage";
  if (mb >= 1024) {
    const gb = mb / 1024;
    return `${Number.isInteger(gb) ? gb : gb.toFixed(1)} GB R2`;
  }
  return `${mb} MB R2`;
}

export function FeatureManagementMatrix({
  packages,
  backendFeatureCatalog,
  loading,
  loadError,
  onReload,
  onSuccessNotice,
}: {
  packages: MatrixPackageItem[];
  backendFeatureCatalog: BackendFeatureOption[];
  loading: boolean;
  loadError: string | null;
  onReload: () => Promise<void>;
  onSuccessNotice: (msg: string) => void;
}) {
  const orderedPackages = useMemo(() => sortPackages(packages), [packages]);

  // Include any unknown future non-legacy backend key so it is never silently dropped
  const allMatrixRows = useMemo(() => {
    const rows = [...FEATURE_MATRIX_DEFINITIONS];
    for (const opt of backendFeatureCatalog) {
      if (!MATRIX_DEF_BY_KEY.has(opt.key) && !HIDDEN_LEGACY_DESIGN_FEATURE_KEYS.has(opt.key)) {
        rows.push({
          key: opt.key,
          name: opt.label || opt.key,
          description: "Registered backend entitlement capability.",
          group: "advanced_business",
        });
      }
    }
    return rows;
  }, [backendFeatureCatalog]);

  const visibleKeySet = useMemo(() => new Set(allMatrixRows.map((r) => r.key)), [allMatrixRows]);

  // Server baseline per package split cleanly into visible matrix keys vs preserved hidden legacy keys
  const { serverVisibleByPkg, preservedHiddenByPkg } = useMemo(() => {
    const visible: Record<string, Set<string>> = {};
    const hidden: Record<string, string[]> = {};
    for (const pkg of orderedPackages) {
      const vis = new Set<string>();
      const hid: string[] = [];
      for (const key of pkg.enabledFeatures) {
        if (visibleKeySet.has(key)) {
          vis.add(key);
        } else {
          hid.push(key);
        }
      }
      visible[pkg.id] = vis;
      hidden[pkg.id] = hid;
    }
    return { serverVisibleByPkg: visible, preservedHiddenByPkg: hidden };
  }, [orderedPackages, visibleKeySet]);

  const [draftVisibleByPkg, setDraftVisibleByPkg] = useState<Record<string, Set<string>>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<"all" | FeatureGroupId>("all");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Sync draft when authoritative server packages reload
  useEffect(() => {
    const next: Record<string, Set<string>> = {};
    for (const pkg of orderedPackages) {
      next[pkg.id] = new Set(serverVisibleByPkg[pkg.id] ?? []);
    }
    setDraftVisibleByPkg(next);
  }, [orderedPackages, serverVisibleByPkg]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMatrixRows.filter((row) => {
      if (groupFilter !== "all" && row.group !== groupFilter) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.description.toLowerCase().includes(q) ||
        row.key.toLowerCase().includes(q)
      );
    });
  }, [allMatrixRows, groupFilter, searchQuery]);

  const groupedRows = useMemo(() => {
    const byGroup = new Map<FeatureGroupId, FeatureMatrixDefinition[]>();
    for (const meta of FEATURE_MATRIX_GROUP_META) {
      byGroup.set(meta.id, []);
    }
    for (const row of filteredRows) {
      const list = byGroup.get(row.group) ?? [];
      list.push(row);
      byGroup.set(row.group, list);
    }
    return FEATURE_MATRIX_GROUP_META.map((meta) => ({
      meta,
      rows: byGroup.get(meta.id) ?? [],
    })).filter((g) => g.rows.length > 0);
  }, [filteredRows]);

  // Compute exact package diffs between draft and server baseline
  const packageDiffs = useMemo(() => {
    const diffs: Array<{
      packageId: string;
      packageLabel: string;
      added: FeatureMatrixDefinition[];
      removed: FeatureMatrixDefinition[];
      nextEnabledVisible: string[];
      preservedHidden: string[];
    }> = [];

    for (const pkg of orderedPackages) {
      const base = serverVisibleByPkg[pkg.id] ?? new Set<string>();
      const draft = draftVisibleByPkg[pkg.id] ?? base;
      const added: FeatureMatrixDefinition[] = [];
      const removed: FeatureMatrixDefinition[] = [];

      for (const row of allMatrixRows) {
        const wasOn = base.has(row.key);
        const isOn = draft.has(row.key);
        if (!wasOn && isOn) added.push(row);
        if (wasOn && !isOn) removed.push(row);
      }

      if (added.length > 0 || removed.length > 0) {
        diffs.push({
          packageId: pkg.id,
          packageLabel: PACKAGE_DISPLAY_META[pkg.id]?.label ?? pkg.name,
          added,
          removed,
          nextEnabledVisible: allMatrixRows.filter((r) => draft.has(r.key)).map((r) => r.key),
          preservedHidden: preservedHiddenByPkg[pkg.id] ?? [],
        });
      }
    }
    return diffs;
  }, [orderedPackages, serverVisibleByPkg, draftVisibleByPkg, allMatrixRows, preservedHiddenByPkg]);

  const totalUnsavedChanges = useMemo(
    () => packageDiffs.reduce((sum, d) => sum + d.added.length + d.removed.length, 0),
    [packageDiffs]
  );

  const hasCoreRemovalWarning = useMemo(
    () => packageDiffs.some((d) => d.removed.some((r) => r.coreProtected)),
    [packageDiffs]
  );

  const hasPlannedActivationNotice = useMemo(
    () => packageDiffs.some((d) => d.added.some((r) => r.planned)),
    [packageDiffs]
  );

  const toggleFeature = (packageId: string, featureKey: string) => {
    if (saving) return;
    setSaveError(null);
    setDraftVisibleByPkg((prev) => {
      const current = new Set(prev[packageId] ?? serverVisibleByPkg[packageId] ?? []);
      if (current.has(featureKey)) {
        current.delete(featureKey);
      } else {
        current.add(featureKey);
      }
      return {
        ...prev,
        [packageId]: current,
      };
    });
  };

  const discardChanges = () => {
    setSaveError(null);
    setConfirmOpen(false);
    const reset: Record<string, Set<string>> = {};
    for (const pkg of orderedPackages) {
      reset[pkg.id] = new Set(serverVisibleByPkg[pkg.id] ?? []);
    }
    setDraftVisibleByPkg(reset);
  };

  const handleConfirmSave = async () => {
    if (packageDiffs.length === 0 || saving) return;
    setSaving(true);
    setSaveError(null);

    const failures: string[] = [];
    let savedCount = 0;

    for (const diff of packageDiffs) {
      // Combine edited capability flags with untouched legacy design flags so
      // saving the matrix never disables hidden compatibility rows in package_features.
      const combinedFeatures = Array.from(
        new Set([...diff.nextEnabledVisible, ...diff.preservedHidden])
      );

      const res = await adminApiFetch<{ ok?: boolean; error?: string }>(
        "/api/super-admin/packages",
        {
          method: "PUT",
          body: JSON.stringify({
            packageId: diff.packageId,
            enabledFeatures: combinedFeatures,
          }),
        }
      );

      if (!res.ok) {
        failures.push(
          `${diff.packageLabel}: ${res.data?.error || `HTTP ${res.status}`}`
        );
      } else {
        savedCount += 1;
      }
    }

    await onReload();
    setSaving(false);

    if (failures.length > 0) {
      setConfirmOpen(false);
      setSaveError(
        `Saved ${savedCount} package(s), failed ${failures.length}: ${failures.join(" · ")}`
      );
      return;
    }

    setConfirmOpen(false);
    onSuccessNotice(
      `Saved ${totalUnsavedChanges} entitlement change(s) across ${savedCount} package tier(s). Hidden legacy flags, pricing, and quotas preserved.`
    );
  };

  if (loading && orderedPackages.length === 0) {
    return (
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-8 dark:border-[#1E3557] dark:bg-[#102544]">
        <div className="flex items-center gap-3 text-[14px] font-medium text-[#102544] dark:text-[#F8FAFC]">
          <Loader2 className="h-5 w-5 animate-spin text-[#FF7900]" aria-hidden="true" />
          <span>Loading package entitlements from D1...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Architecture & Context Header */}
      <section className="rounded-lg border border-[#E2E8F0] bg-white p-5 dark:border-[#1E3557] dark:bg-[#102544]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#E06A00]">
                Server-Authoritative Capabilities
              </span>
              <StatusBadge label="Custom Frontend Architecture" tone="navy" />
            </div>
            <h2 className="text-[20px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
              Feature Comparison Matrix
            </h2>
            <p className="max-w-3xl text-[13px] leading-5 text-[#64748B] dark:text-[#94A3B8]">
              Control commercial business capabilities across Starter, Business, and Premium tiers.
              Independent client websites govern their own layout, animations, typography, and
              navigation outside package entitlements.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void onReload()}
              disabled={loading || saving}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-3 py-1.5 text-[12px] font-medium text-[#102544] transition-colors hover:bg-[#F1F5F9] disabled:opacity-50 dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC] dark:hover:bg-[#1E3557]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-[12px] text-[#475569] dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#CBD5E1] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7900]" aria-hidden="true" />
            <span>
              <strong>All Plans Include:</strong> R2 Media Uploads (subject to plan storage quota)
              and Custom Domain Support. Legacy template presentation flags are hidden here and
              preserved automatically on save.
            </span>
          </div>
          <span className="shrink-0 font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {allMatrixRows.length} capabilities · {HIDDEN_LEGACY_DESIGN_FEATURE_KEYS.size} legacy UI
            keys preserved
          </span>
        </div>

        {/* Search & Group Filter Toolbar */}
        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter capabilities by name, description, or key..."
              aria-label="Filter feature comparison matrix"
              className="w-full rounded border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-9 pr-3 text-[13px] text-[#102544] placeholder:text-[#64748B] focus:border-[#FF7900] focus:outline-none dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Feature groups">
            <button
              type="button"
              onClick={() => setGroupFilter("all")}
              className={`cursor-pointer rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
                groupFilter === "all"
                  ? "bg-[#102544] text-white dark:bg-[#FF7900] dark:text-[#102544]"
                  : "border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F1F5F9] dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#CBD5E1]"
              }`}
            >
              All Groups ({allMatrixRows.length})
            </button>
            {FEATURE_MATRIX_GROUP_META.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGroupFilter(g.id)}
                className={`cursor-pointer rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
                  groupFilter === g.id
                    ? "bg-[#102544] text-white dark:bg-[#FF7900] dark:text-[#102544]"
                    : "border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F1F5F9] dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#CBD5E1]"
                }`}
              >
                {g.title}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Error Alerts */}
      {loadError || saveError ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-[#DC2626]/40 bg-[#FEE2E2] px-4 py-3 text-[13px] text-[#7F1D1D] dark:border-rose-700/60 dark:bg-rose-950/70 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{saveError || loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveError(null)}
            aria-label="Dismiss error"
            className="cursor-pointer rounded p-0.5 hover:bg-black/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Unsaved Changes Sticky Action Bar */}
      {totalUnsavedChanges > 0 ? (
        <div className="sticky top-3 z-20 flex flex-col gap-3 rounded-lg border border-[#FF7900] bg-[#FFF7ED] px-4 py-3 shadow-md dark:bg-[#1E293B] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 text-[13px] font-medium text-[#102544] dark:text-[#F8FAFC]">
            <Sparkles className="h-4 w-4 shrink-0 text-[#FF7900]" aria-hidden="true" />
            <span>
              <strong>{totalUnsavedChanges}</strong> unsaved entitlement change(s) across{" "}
              <strong>{packageDiffs.length}</strong> package tier(s). Hidden legacy keys, pricing,
              and resource quotas remain untouched.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={discardChanges}
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#102544] hover:bg-[#F1F5F9] disabled:opacity-50 dark:border-[#334155] dark:bg-[#0B1220] dark:text-[#F8FAFC]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Discard</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#FF7900] px-4 py-1.5 text-[12px] font-semibold text-[#102544] transition-colors hover:bg-[#E06A00] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Review &amp; Save Changes</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Matrix Content */}
      {orderedPackages.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white p-8 text-center text-[13px] text-[#64748B] dark:border-[#1E3557] dark:bg-[#102544] dark:text-[#94A3B8]">
          No packages returned from `/api/super-admin/packages`.
        </div>
      ) : groupedRows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white p-8 text-center text-[13px] text-[#64748B] dark:border-[#1E3557] dark:bg-[#102544] dark:text-[#94A3B8]">
          No capabilities match &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <>
          {/* Desktop / Tablet Matrix Table */}
          <div className="hidden overflow-hidden rounded-lg border border-[#E2E8F0] bg-white dark:border-[#1E3557] dark:bg-[#102544] md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#102544] text-white dark:border-[#1E3557] dark:bg-[#0B1220]">
                    <th scope="col" className="w-[46%] px-5 py-4 align-top">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#FF7900]">
                        Platform Capabilities
                      </span>
                      <div className="mt-1 text-[15px] font-semibold">Feature Name</div>
                      <p className="mt-0.5 text-[12px] font-normal text-slate-300">
                        Grouped business &amp; storefront capabilities enforced by backend D1
                      </p>
                    </th>
                    {orderedPackages.map((pkg) => {
                      const meta = PACKAGE_DISPLAY_META[pkg.id];
                      const enabledVisibleCount = Array.from(
                        draftVisibleByPkg[pkg.id] ?? serverVisibleByPkg[pkg.id] ?? []
                      ).length;
                      const pkgDiffCount =
                        packageDiffs.find((d) => d.packageId === pkg.id)?.added.length ?? 0;
                      const pkgRemCount =
                        packageDiffs.find((d) => d.packageId === pkg.id)?.removed.length ?? 0;
                      const totalPkgChanges = pkgDiffCount + pkgRemCount;

                      return (
                        <th key={pkg.id} scope="col" className="w-[18%] px-4 py-4 text-center align-top">
                          <div className="inline-flex items-center gap-1.5">
                            <span className="text-[15px] font-semibold">
                              {meta?.label ?? pkg.name}
                            </span>
                            {totalPkgChanges > 0 ? (
                              <span className="rounded-full bg-[#FF7900] px-1.5 py-0.5 text-[10px] font-bold text-[#102544]">
                                {totalPkgChanges} edited
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-1 font-mono text-[11px] font-normal text-slate-300 tabular-nums">
                            {formatINR(pkg.oneTimePriceInr)} + {formatINR(pkg.monthlyPriceInr)}/mo
                          </div>
                          <div className="mt-0.5 text-[11px] font-normal text-slate-400">
                            {pkg.maxProducts ?? "Unlimited"} prod · {formatStorageLabel(pkg.storageLimitMb)} ·{" "}
                            {pkg.maxStaffUsers} staff
                          </div>
                          <div className="mt-2 inline-flex rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-200 tabular-nums">
                            {enabledVisibleCount} / {allMatrixRows.length} active
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3557]">
                  {groupedRows.map(({ meta, rows }) => (
                    <React.Fragment key={meta.id}>
                      <tr className="bg-[#F8FAFC] dark:bg-[#0B1220]">
                        <td colSpan={1 + orderedPackages.length} className="px-5 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[#102544] dark:text-[#F8FAFC]">
                                {meta.title}
                              </h3>
                              <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                                {meta.subtitle}
                              </p>
                            </div>
                            <StatusBadge
                              label={`${rows.length} item${rows.length === 1 ? "" : "s"}`}
                              tone={meta.id === "planned" ? "warning" : "neutral"}
                              showDot={false}
                            />
                          </div>
                        </td>
                      </tr>
                      {rows.map((row) => (
                        <tr
                          key={row.key}
                          className="transition-colors hover:bg-[#F8FAFC]/80 dark:hover:bg-[#1E3557]/30"
                        >
                          <td className="px-5 py-3.5 align-top">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[14px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                                {row.name}
                              </span>
                              {row.planned ? (
                                <StatusBadge label="Planned · API Pending" tone="warning" />
                              ) : row.coreProtected ? (
                                <StatusBadge label="Core Included" tone="success" />
                              ) : null}
                            </div>
                            <p className="mt-1 text-[12px] leading-5 text-[#64748B] dark:text-[#94A3B8]">
                              {row.description}
                            </p>
                            <span className="mt-1 inline-block font-mono text-[11px] text-[#94A3B8] dark:text-slate-500">
                              key: {row.key}
                            </span>
                          </td>

                          {orderedPackages.map((pkg) => {
                            const pkgLabel = PACKAGE_DISPLAY_META[pkg.id]?.label ?? pkg.name;
                            const baselineOn = (serverVisibleByPkg[pkg.id] ?? new Set()).has(
                              row.key
                            );
                            const draftOn = (
                              draftVisibleByPkg[pkg.id] ??
                              serverVisibleByPkg[pkg.id] ??
                              new Set()
                            ).has(row.key);
                            const isModified = baselineOn !== draftOn;

                            return (
                              <td
                                key={`${pkg.id}:${row.key}`}
                                className={`px-4 py-3.5 text-center align-middle transition-colors ${
                                  isModified
                                    ? "bg-[#FFF7ED] dark:bg-orange-950/30"
                                    : ""
                                }`}
                              >
                                <label className="inline-flex cursor-pointer flex-col items-center gap-1 rounded-md px-3 py-1.5 hover:bg-[#F1F5F9] dark:hover:bg-[#1E3557]/60">
                                  <input
                                    type="checkbox"
                                    checked={draftOn}
                                    disabled={saving}
                                    aria-label={`${row.name} for ${pkgLabel}`}
                                    onChange={() => toggleFeature(pkg.id, row.key)}
                                    className="h-4 w-4 cursor-pointer rounded border-[#CBD5E1] text-[#FF7900] focus:ring-[#FF7900] disabled:cursor-not-allowed dark:border-[#334155]"
                                  />
                                  <span
                                    className={`text-[11px] font-medium ${
                                      isModified
                                        ? "text-[#C2410C] dark:text-[#FDBA74]"
                                        : draftOn
                                          ? "text-[#16A34A] dark:text-emerald-300"
                                          : "text-[#94A3B8]"
                                    }`}
                                  >
                                    {isModified
                                      ? draftOn
                                        ? "Will Enable"
                                        : "Will Disable"
                                      : draftOn
                                        ? row.planned
                                          ? "Entitled (Planned)"
                                          : "Enabled"
                                        : "Not Included"}
                                  </span>
                                </label>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Responsive Card View */}
          <div className="space-y-4 md:hidden">
            {groupedRows.map(({ meta, rows }) => (
              <section
                key={meta.id}
                className="rounded-lg border border-[#E2E8F0] bg-white p-4 dark:border-[#1E3557] dark:bg-[#102544]"
              >
                <div className="mb-3 border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E3557]">
                  <h3 className="text-[14px] font-semibold uppercase tracking-wide text-[#102544] dark:text-[#F8FAFC]">
                    {meta.title}
                  </h3>
                  <p className="mt-0.5 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                    {meta.subtitle}
                  </p>
                </div>

                <div className="space-y-3">
                  {rows.map((row) => (
                    <article
                      key={row.key}
                      className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E3557] dark:bg-[#0B1220]"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-[13px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                          {row.name}
                        </h4>
                        {row.planned ? (
                          <StatusBadge label="Planned" tone="warning" />
                        ) : null}
                      </div>
                      <p className="mt-1 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                        {row.description}
                      </p>
                      <div className="mt-2.5 grid grid-cols-3 gap-2">
                        {orderedPackages.map((pkg) => {
                          const pkgLabel = PACKAGE_DISPLAY_META[pkg.id]?.label ?? pkg.name;
                          const baselineOn = (serverVisibleByPkg[pkg.id] ?? new Set()).has(row.key);
                          const draftOn = (
                            draftVisibleByPkg[pkg.id] ??
                            serverVisibleByPkg[pkg.id] ??
                            new Set()
                          ).has(row.key);
                          const isModified = baselineOn !== draftOn;

                          return (
                            <label
                              key={`${pkg.id}:${row.key}:m`}
                              className={`flex cursor-pointer flex-col items-center gap-1 rounded border px-2 py-2 text-center text-[11px] font-medium ${
                                isModified
                                  ? "border-[#FF7900] bg-[#FFF7ED] text-[#9A3412] dark:bg-orange-950/40 dark:text-[#FDBA74]"
                                  : draftOn
                                    ? "border-[#16A34A]/40 bg-[#DCFCE7]/50 text-[#102544] dark:border-emerald-700/60 dark:bg-emerald-950/30 dark:text-emerald-200"
                                    : "border-[#E2E8F0] bg-white text-[#64748B] dark:border-[#1E3557] dark:bg-[#102544] dark:text-[#94A3B8]"
                              }`}
                            >
                              <span>{pkgLabel}</span>
                              <input
                                type="checkbox"
                                checked={draftOn}
                                disabled={saving}
                                aria-label={`${row.name} for ${pkgLabel}`}
                                onChange={() => toggleFeature(pkg.id, row.key)}
                                className="h-4 w-4 rounded border-[#CBD5E1] text-[#FF7900] focus:ring-[#FF7900]"
                              />
                            </label>
                          );
                        })}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}

      {/* Save Confirmation Modal */}
      {confirmOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1220]/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="feature-save-confirm-title"
        >
          <div className="w-full max-w-xl rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3557] dark:bg-[#102544]">
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3 dark:border-[#1E3557]">
              <div>
                <h3
                  id="feature-save-confirm-title"
                  className="text-[17px] font-semibold text-[#102544] dark:text-[#F8FAFC]"
                >
                  Confirm Package Entitlement Updates
                </h3>
                <p className="mt-0.5 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                  Changes apply immediately to D1 `package_features` and invalidate tenant KV cache.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmOpen(false)}
                aria-label="Close confirmation modal"
                className="cursor-pointer rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#1E3557]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 max-h-72 space-y-3 overflow-y-auto pr-1">
              {packageDiffs.map((diff) => (
                <div
                  key={diff.packageId}
                  className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#1E3557] dark:bg-[#0B1220]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                      {diff.packageLabel}
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {diff.preservedHidden.length} legacy compatibility flag(s) preserved
                    </span>
                  </div>
                  <div className="mt-2 space-y-1.5 text-[12px]">
                    {diff.added.map((f) => (
                      <div
                        key={`add-${f.key}`}
                        className="flex items-center gap-1.5 text-[#15803D] dark:text-emerald-300"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Enable <strong>{f.name}</strong> ({f.key})
                        </span>
                      </div>
                    ))}
                    {diff.removed.map((f) => (
                      <div
                        key={`rem-${f.key}`}
                        className="flex items-center gap-1.5 text-[#B91C1C] dark:text-rose-300"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Disable <strong>{f.name}</strong> ({f.key})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {hasCoreRemovalWarning ? (
              <div className="mt-3 flex items-start gap-2 rounded-md border border-[#D97706]/40 bg-[#FEF3C7] px-3 py-2 text-[12px] text-[#78350F] dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  You are disabling one or more <strong>Core Business Management</strong> capabilities.
                  Active stores on that package will immediately lose API access to those modules.
                </span>
              </div>
            ) : null}

            {hasPlannedActivationNotice ? (
              <div className="mt-3 flex items-start gap-2 rounded-md border border-[#FF7900]/40 bg-[#FFF7ED] px-3 py-2 text-[12px] text-[#9A3412] dark:border-orange-700/60 dark:bg-orange-950/40 dark:text-orange-200">
                <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  You are enabling a <strong>Planned</strong> capability whose backend APIs are not yet
                  live. Storefront &amp; Store Admin workflows will remain inactive until backend APIs ship.
                </span>
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] pt-4 dark:border-[#1E3557]">
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmOpen(false)}
                className="cursor-pointer rounded border border-[#E2E8F0] bg-white px-4 py-2 text-[13px] font-medium text-[#102544] hover:bg-[#F1F5F9] disabled:opacity-50 dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleConfirmSave()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#102544] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#1E3557] disabled:opacity-50 dark:bg-[#FF7900] dark:text-[#102544] dark:hover:bg-[#E06A00]"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Confirm &amp; Save Entitlements</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
