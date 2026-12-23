"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Database,
  ExternalLink,
  Globe,
  Link as LinkIcon,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { TenantResourceUsageContract } from "@shared/contracts/api";
import { CANONICAL_PACKAGE_LABELS } from "@shared/contracts/packages";
import { adminApiFetch } from "@/lib/clientApi";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ClientExtensionsSection } from "./ClientExtensionsSection";
import type { EditablePackageItem } from "./PackageEditModal";

export interface TenantWebsiteConfig {
  devWebsiteUrl: string | null;
  prodWebsiteUrl: string | null;
  verifiedCustomDomain: string | null;
  resolvedWebsiteUrl: string | null;
  domainLabel: string | null;
  environment: "development" | "production";
  status: "custom_domain_verified" | "configured" | "partial" | "not_configured";
  statusMessage: string | null;
  updatedAt: string | null;
}

export interface TenantDomainRecord {
  id: string;
  hostname: string;
  domainType?: string;
  isPrimary?: boolean;
  verificationStatus: string;
  verificationToken?: string | null;
  sslStatus?: string;
}

export interface TenantDetailRecord {
  id: string;
  slug: string;
  businessName: string;
  industryType: string;
  packageId: string;
  status: string;
  devStatus?: string;
  domains: TenantDomainRecord[];
  websiteConfig?: TenantWebsiteConfig;
  paymentGatewayStatus?: {
    eligible: boolean;
    configured: boolean;
    enabled: boolean;
    mode: "test" | "live" | null;
    connectionStatus: string;
    lastVerifiedAt: string | null;
  };
  usage?: TenantResourceUsageContract;
}

interface ClientDetailsViewProps {
  tenantId: string;
  onBack: () => void;
  onTenantUpdated: () => Promise<void>;
  onBanner: (msg: string) => void;
}

const PACKAGE_LABELS: Record<string, string> = CANONICAL_PACKAGE_LABELS;

const inputClass =
  "w-full rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] text-[#102544] placeholder:text-[#64748B] focus:border-[#FF7900] focus:outline-none dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]";

const primaryBtnClass =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded bg-[#102544] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#1E3557] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#FF7900] dark:text-[#102544] dark:hover:bg-[#E06A00]";

const accentBtnClass =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded bg-[#FF7900] px-4 py-2 text-[13px] font-semibold text-[#102544] transition-colors hover:bg-[#E06A00] disabled:cursor-not-allowed disabled:opacity-50";

const secondaryBtnClass =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-3 py-1.5 text-[12px] font-medium text-[#102544] transition-colors hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#1E3557] dark:bg-[#102544] dark:text-[#F8FAFC] dark:hover:bg-[#1E3557]";

const panelClass =
  "rounded-lg border border-[#E2E8F0] bg-white p-5 dark:border-[#1E3557] dark:bg-[#102544]";

function validateUrlClientSide(raw: string, mode: "development" | "production"): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes("@")) {
    return "Website URLs cannot contain embedded credentials or '@' characters.";
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return `Enter a valid full ${mode} URL including protocol (e.g. ${
      mode === "development" ? "http://localhost:4001" : "https://store.webbharari.in"
    }).`;
  }
  if (parsed.username || parsed.password) {
    return "Website URLs cannot include credentials.";
  }
  if (parsed.search || parsed.hash) {
    return "Website URLs must be clean origin URLs without query parameters or fragments.";
  }
  const proto = parsed.protocol.toLowerCase();
  if (proto !== "http:" && proto !== "https:") {
    return "Only HTTP (localhost dev) and HTTPS protocols are allowed.";
  }
  const host = parsed.hostname.toLowerCase();
  const isLocal =
    host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost");
  if (mode === "development" && proto === "http:" && !isLocal) {
    return "HTTP development URLs are permitted only for localhost or 127.0.0.1.";
  }
  if (mode === "production") {
    if (proto !== "https:") {
      return "Production website URLs must use HTTPS.";
    }
    if (isLocal || !host.includes(".")) {
      return "Production website URL must point to an authorized public HTTPS domain.";
    }
  }
  return null;
}

function statusBadgeTone(
  status?: TenantWebsiteConfig["status"]
): { label: string; tone: "success" | "warning" | "navy" | "neutral" } {
  if (status === "custom_domain_verified") {
    return { label: "Verified Custom Domain", tone: "success" };
  }
  if (status === "configured") {
    return { label: "Configured", tone: "success" };
  }
  if (status === "partial") {
    return { label: "Partial Config", tone: "warning" };
  }
  return { label: "Not Configured", tone: "neutral" };
}

export function ClientDetailsView({
  tenantId,
  onBack,
  onTenantUpdated,
  onBanner,
}: ClientDetailsViewProps) {
  const [tenant, setTenant] = useState<TenantDetailRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [devWebsiteUrl, setDevWebsiteUrl] = useState("");
  const [prodWebsiteUrl, setProdWebsiteUrl] = useState("");
  const [savingUrls, setSavingUrls] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const [newCustomDomain, setNewCustomDomain] = useState("");
  const [addingDomain, setAddingDomain] = useState(false);
  const [domainTokens, setDomainTokens] = useState<Record<string, string>>({});
  const [domainError, setDomainError] = useState<string | null>(null);

  const [packagesCatalog, setPackagesCatalog] = useState<EditablePackageItem[]>([]);
  const [targetPackageId, setTargetPackageId] = useState<string>("");
  const [changingPackage, setChangingPackage] = useState(false);
  const [packageChangeError, setPackageChangeError] = useState<string | null>(null);
  const [downgradeConfirmNeeded, setDowngradeConfirmNeeded] = useState<{
    targetPackageId: string;
    targetName: string;
    overQuotaResources: Array<{ resource: string; used: number; newLimit: number }>;
  } | null>(null);
  const [reconcilingStorage, setReconcilingStorage] = useState(false);
  const [reconcileNotice, setReconcileNotice] = useState<string | null>(null);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const [res, pkgRes] = await Promise.all([
      adminApiFetch<{ ok?: boolean; tenant?: TenantDetailRecord; error?: string }>(
        `/api/super-admin/tenants/${encodeURIComponent(tenantId)}`
      ),
      adminApiFetch<{ ok?: boolean; items?: EditablePackageItem[] }>("/api/super-admin/packages"),
    ]);
    setLoading(false);
    if (!res.ok || !res.data.tenant) {
      setLoadError(res.data.error ?? "Failed to load client details.");
      return;
    }
    const rec = res.data.tenant;
    setTenant(rec);
    setTargetPackageId(rec.packageId);
    setDevWebsiteUrl(rec.websiteConfig?.devWebsiteUrl ?? "");
    setProdWebsiteUrl(rec.websiteConfig?.prodWebsiteUrl ?? "");
    if (pkgRes.ok && Array.isArray(pkgRes.data.items)) {
      setPackagesCatalog(pkgRes.data.items);
    }
  }, [tenantId]);

  useEffect(() => {
    void loadDetails();
  }, [loadDetails]);

  const handleSaveWebsiteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(null);

    const devErr = validateUrlClientSide(devWebsiteUrl, "development");
    if (devErr) {
      setSaveError(devErr);
      return;
    }
    const prodErr = validateUrlClientSide(prodWebsiteUrl, "production");
    if (prodErr) {
      setSaveError(prodErr);
      return;
    }

      const submittedDev = devWebsiteUrl.trim() || null;
      const submittedProd = prodWebsiteUrl.trim() || null;

      if (!submittedDev && !submittedProd) {
        setSaveError(
          "Enter at least one Website URL (Development or Production) before saving, or use Clear URLs."
        );
        return;
      }

      setSavingUrls(true);
      try {
        const res = await adminApiFetch<{
          ok?: boolean;
          error?: string;
          tenant?: TenantDetailRecord;
          websiteConfig?: TenantWebsiteConfig;
        }>(`/api/super-admin/tenants/${encodeURIComponent(tenantId)}`, {
          method: "PATCH",
          body: JSON.stringify({
            devWebsiteUrl: submittedDev,
            prodWebsiteUrl: submittedProd,
          }),
        });

        const returnedCfg = res.data.websiteConfig ?? res.data.tenant?.websiteConfig;
        if (!res.ok || !returnedCfg) {
          setSaveError(res.data.error ?? "Could not save website configuration.");
          return;
        }

        if (
          returnedCfg.devWebsiteUrl !== submittedDev ||
          returnedCfg.prodWebsiteUrl !== submittedProd
        ) {
          setSaveError("Saved configuration verification failed. Please reload and check database values.");
          return;
        }

        if (res.data.tenant) {
          const updatedTenant = res.data.tenant;
          setTenant((prev) => ({
            ...updatedTenant,
            domains: Array.isArray(updatedTenant.domains)
              ? updatedTenant.domains
              : (prev?.domains ?? []),
          }));
        }
        setDevWebsiteUrl(returnedCfg.devWebsiteUrl ?? "");
        setProdWebsiteUrl(returnedCfg.prodWebsiteUrl ?? "");

        if (returnedCfg.resolvedWebsiteUrl) {
          setSaveSuccess(
            `Website configuration persisted. Active URL for ${returnedCfg.environment}: ${returnedCfg.resolvedWebsiteUrl}`
          );
          onBanner("Client website URL configuration saved and active.");
        } else {
          setSaveSuccess(
            `URLs saved in database, but active environment (${returnedCfg.environment}) does not have an active URL configured yet.`
          );
          onBanner("Website configuration saved (partial for active environment).");
        }
        await onTenantUpdated();
      } finally {
        setSavingUrls(false);
      }
  };

  const handleClearWebsiteUrls = async () => {
    if (
      typeof window !== "undefined" &&
      !window.confirm("Clear stored development and production website URLs for this client?")
    ) {
      return;
    }
    setSaveError(null);
    setSaveSuccess(null);
    setSavingUrls(true);
    try {
      const res = await adminApiFetch<{
        ok?: boolean;
        error?: string;
        tenant?: TenantDetailRecord;
        websiteConfig?: TenantWebsiteConfig;
      }>(`/api/super-admin/tenants/${encodeURIComponent(tenantId)}`, {
        method: "PATCH",
        body: JSON.stringify({ devWebsiteUrl: null, prodWebsiteUrl: null }),
      });
      if (!res.ok) {
        setSaveError(res.data.error ?? "Could not clear website URLs.");
        return;
      }
      if (res.data.tenant) {
        const updatedTenant = res.data.tenant;
        setTenant((prev) => ({
          ...updatedTenant,
          domains: Array.isArray(updatedTenant.domains)
            ? updatedTenant.domains
            : (prev?.domains ?? []),
        }));
      }
      setDevWebsiteUrl("");
      setProdWebsiteUrl("");
      setSaveSuccess("Stored website URLs cleared.");
      onBanner("Client website URLs cleared.");
      await onTenantUpdated();
    } finally {
      setSavingUrls(false);
    }
  };

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomDomain.trim()) return;
    setDomainError(null);
    setAddingDomain(true);
    try {
      const res = await adminApiFetch<{ error?: string }>("/api/super-admin/domains", {
        method: "POST",
        body: JSON.stringify({
          tenantId,
          hostname: newCustomDomain.trim(),
          domainType: "custom_domain",
          isPrimary: true,
        }),
      });
      if (!res.ok) {
        setDomainError(res.data.error ?? "Failed to add domain.");
        return;
      }
      setNewCustomDomain("");
      onBanner("Custom domain registered. Complete DNS TXT verification to activate.");
      await Promise.all([loadDetails(), onTenantUpdated()]);
    } finally {
      setAddingDomain(false);
    }
  };

  if (loading && !tenant) {
    return (
      <div className={`${panelClass} flex items-center justify-center gap-2 py-14 text-[13px] text-[#64748B]`}>
        <Loader2 className="h-4 w-4 animate-spin text-[#FF7900]" />
        <span>Loading client details...</span>
      </div>
    );
  }

  if (loadError || !tenant) {
    return (
      <div className={`${panelClass} space-y-4`}>
        <button type="button" onClick={onBack} className={secondaryBtnClass}>
          <ArrowLeft className="h-4 w-4" /> Back to Clients Directory
        </button>
        <p className="text-[13px] text-[#DC2626]">{loadError ?? "Client not found."}</p>
      </div>
    );
  }

  const tenantDomains = Array.isArray(tenant.domains) ? tenant.domains : [];
  const websiteCfg = tenant.websiteConfig;
  const resolvedUrl = websiteCfg?.resolvedWebsiteUrl ?? null;
  const statusBadge = statusBadgeTone(websiteCfg?.status);
  const usage = tenant.usage ?? null;
  const selectedTargetPkg = packagesCatalog.find((p) => p.id === targetPackageId) ?? null;

  const formatBytes = (bytes: number) => {
    if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${bytes} B`;
  };

  const applyPackageChange = async (confirmOverQuotaDowngrade: boolean) => {
    if (!targetPackageId || targetPackageId === tenant.packageId) return;
    setChangingPackage(true);
    setPackageChangeError(null);
    try {
      const res = await adminApiFetch<{
        ok?: boolean;
        error?: string;
        code?: string;
        overQuotaResources?: Array<{ resource: string; used: number; newLimit: number }>;
        targetPackage?: { id: string; name: string };
      }>(`/api/super-admin/tenants/${encodeURIComponent(tenant.id)}`, {
        method: "PATCH",
        body: JSON.stringify({
          packageId: targetPackageId,
          ...(confirmOverQuotaDowngrade ? { confirmOverQuotaDowngrade: true } : {}),
        }),
      });

      if (res.status === 409 && res.data.code === "DOWNGRADE_OVER_QUOTA_CONFIRMATION_REQUIRED") {
        setDowngradeConfirmNeeded({
          targetPackageId,
          targetName:
            res.data.targetPackage?.name ??
            PACKAGE_LABELS[targetPackageId] ??
            targetPackageId,
          overQuotaResources: res.data.overQuotaResources ?? [],
        });
        return;
      }

      if (!res.ok) {
        setPackageChangeError(res.data?.error ?? `Failed to change package (HTTP ${res.status}).`);
        return;
      }

      setDowngradeConfirmNeeded(null);
      onBanner(
        `Updated ${tenant.businessName} package to ${PACKAGE_LABELS[targetPackageId] ?? targetPackageId}.`
      );
      await Promise.all([loadDetails(), onTenantUpdated()]);
    } finally {
      setChangingPackage(false);
    }
  };

  const runStorageReconcile = async (dryRun: boolean) => {
    setReconcilingStorage(true);
    setReconcileNotice(null);
    try {
      const res = await adminApiFetch<{
        ok?: boolean;
        error?: string;
        report?: {
          r2ObjectCount: number;
          backfilledKeys: string[];
          updatedSizeKeys: string[];
          expiredReservationsCleaned: string[];
          deletedOrphanedR2Keys: string[];
        };
      }>("/api/super-admin/media/reconcile", {
        method: "POST",
        body: JSON.stringify({ tenantId: tenant.id, dryRun }),
      });
      if (!res.ok || !res.data.report) {
        setReconcileNotice(res.data?.error ?? "Storage reconciliation failed.");
        return;
      }
      const r = res.data.report;
      setReconcileNotice(
        `${dryRun ? "[Dry Run] " : ""}Scanned ${r.r2ObjectCount} R2 object(s): ${r.backfilledKeys.length} backfilled, ${r.updatedSizeKeys.length} resized, ${r.expiredReservationsCleaned.length} expired reservations cleaned, ${r.deletedOrphanedR2Keys.length} orphaned files deleted.`
      );
      if (!dryRun) {
        await loadDetails();
      }
    } finally {
      setReconcilingStorage(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Bar & Client Summary */}
      <div className={`${panelClass} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={onBack} className={secondaryBtnClass}>
            <ArrowLeft className="h-4 w-4" /> Back to Clients
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                {tenant.businessName}
              </h2>
              <StatusBadge label={tenant.status} />
              <StatusBadge
                label={PACKAGE_LABELS[tenant.packageId] ?? tenant.packageId}
                tone="navy"
                showDot={false}
              />
            </div>
            <p className="mt-0.5 font-mono text-[12px] text-[#64748B] dark:text-[#94A3B8]">
              {tenant.slug} · {tenant.industryType} · ID: {tenant.id}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {resolvedUrl ? (
            <a
              href={resolvedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={accentBtnClass}
            >
              <ExternalLink className="h-4 w-4" /> Open Website
            </a>
          ) : (
            <button
              type="button"
              disabled
              title="Configure a Website URL for the active environment below"
              className={accentBtnClass}
            >
              <ExternalLink className="h-4 w-4" /> Open Website (Unconfigured)
            </button>
          )}
        </div>
      </div>

      {/* Payment Gateway Status (Read-Only, zero secrets) */}
      {tenant.paymentGatewayStatus ? (
        <section className={panelClass}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold text-[#102544] dark:text-white">
                Payment Gateway Status (Read-Only)
              </h3>
              <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                Merchant secrets and refund operations remain strictly scoped to the client&apos;s Store Admin.
              </p>
            </div>
            <StatusBadge
              label={
                !tenant.paymentGatewayStatus.eligible
                  ? "Not Eligible"
                  : tenant.paymentGatewayStatus.enabled
                    ? "Enabled"
                    : tenant.paymentGatewayStatus.configured
                      ? "Disabled"
                      : "Not Configured"
              }
              tone={
                !tenant.paymentGatewayStatus.eligible
                  ? "neutral"
                  : tenant.paymentGatewayStatus.enabled
                    ? "success"
                    : tenant.paymentGatewayStatus.configured
                      ? "warning"
                      : "neutral"
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-3 text-[12px] sm:grid-cols-4">
            <div className="rounded border border-[#E2E8F0] p-3 dark:border-[#1E3557]">
              <p className="text-[#64748B] dark:text-[#94A3B8]">Entitlement</p>
              <p className="mt-1 font-semibold text-[#102544] dark:text-white">
                {tenant.paymentGatewayStatus.eligible ? "Eligible (Premium)" : "Requires Premium"}
              </p>
            </div>
            <div className="rounded border border-[#E2E8F0] p-3 dark:border-[#1E3557]">
              <p className="text-[#64748B] dark:text-[#94A3B8]">Configuration</p>
              <p className="mt-1 font-semibold text-[#102544] dark:text-white">
                {tenant.paymentGatewayStatus.configured ? "Configured" : "Not Configured"}
              </p>
            </div>
            <div className="rounded border border-[#E2E8F0] p-3 dark:border-[#1E3557]">
              <p className="text-[#64748B] dark:text-[#94A3B8]">Mode</p>
              <p className="mt-1 font-semibold uppercase text-[#102544] dark:text-white">
                {tenant.paymentGatewayStatus.mode ?? "—"}
              </p>
            </div>
            <div className="rounded border border-[#E2E8F0] p-3 dark:border-[#1E3557]">
              <p className="text-[#64748B] dark:text-[#94A3B8]">Connection</p>
              <p className="mt-1 font-semibold capitalize text-[#102544] dark:text-white">
                {tenant.paymentGatewayStatus.connectionStatus.replace(/_/g, " ")}
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Resource Usage & Plan Upgrade / Downgrade Section */}
      <section className={`${panelClass} space-y-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4 dark:border-[#1E3557]">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FFF4E8] text-[#FF7900] dark:bg-[#FF7900]/15">
              <Database className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-[16px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                Resource Usage &amp; Package Plan
              </h3>
              <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                Live D1 products, staff memberships, and R2 storage ledger metrics for this client.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={reconcilingStorage}
              onClick={() => void runStorageReconcile(true)}
              className={secondaryBtnClass}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reconcilingStorage ? "animate-spin" : ""}`} />
              <span>Audit R2 Storage (Dry Run)</span>
            </button>
            <button
              type="button"
              disabled={reconcilingStorage}
              onClick={() => void runStorageReconcile(false)}
              className={secondaryBtnClass}
            >
              <Database className="h-3.5 w-3.5 text-[#FF7900]" />
              <span>Reconcile Storage</span>
            </button>
          </div>
        </div>

        {reconcileNotice ? (
          <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#102544] dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]">
            {reconcileNotice}
          </div>
        ) : null}

        {usage ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#1E3557] dark:bg-[#0B1220]">
              <div className="flex items-center justify-between text-[12px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                <span>Products</span>
                <span className="tabular-nums">
                  {usage.products.used} / {usage.products.limit ?? "∞"}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E3557]">
                <div
                  className={`h-full rounded-full ${
                    usage.products.overQuota || usage.products.limitReached
                      ? "bg-[#DC2626]"
                      : usage.products.nearLimit
                        ? "bg-[#D97706]"
                        : "bg-[#FF7900]"
                  }`}
                  style={{ width: `${Math.min(100, usage.products.percentage)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {usage.products.overQuota
                  ? `Over quota by ${usage.products.used - (usage.products.limit ?? 0)}`
                  : `${usage.products.remaining ?? "Unlimited"} remaining`}
              </p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#1E3557] dark:bg-[#0B1220]">
              <div className="flex items-center justify-between text-[12px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                <span>R2 Media Storage</span>
                <span className="tabular-nums">
                  {formatBytes(usage.storage.effectiveUsedBytes)} /{" "}
                  {formatBytes(usage.storage.limitBytes)}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E3557]">
                <div
                  className={`h-full rounded-full ${
                    usage.storage.overQuota || usage.storage.limitReached
                      ? "bg-[#DC2626]"
                      : usage.storage.nearLimit
                        ? "bg-[#D97706]"
                        : "bg-[#FF7900]"
                  }`}
                  style={{ width: `${Math.min(100, usage.storage.percentage)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {formatBytes(usage.storage.remainingBytes)} remaining
                {!usage.storage.accountingComplete
                  ? ` · ${usage.storage.unaccountedKeysCount} unaccounted R2 key(s)`
                  : ""}
              </p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#1E3557] dark:bg-[#0B1220]">
              <div className="flex items-center justify-between text-[12px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                <span>Staff Accounts</span>
                <span className="tabular-nums">
                  {usage.staff.used} / {usage.staff.limit ?? "∞"}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E3557]">
                <div
                  className={`h-full rounded-full ${
                    usage.staff.overQuota || usage.staff.limitReached
                      ? "bg-[#DC2626]"
                      : usage.staff.nearLimit
                        ? "bg-[#D97706]"
                        : "bg-[#16A34A]"
                  }`}
                  style={{ width: `${Math.min(100, usage.staff.percentage)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {usage.staff.overQuota
                  ? `Over quota by ${usage.staff.used - (usage.staff.limit ?? 0)}`
                  : `${usage.staff.remaining ?? "Unlimited"} remaining (incl. owner)`}
              </p>
            </div>
          </div>
        ) : null}

        {/* Package Switcher with Pre-Change Comparison */}
        {packagesCatalog.length > 0 && usage ? (
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E3557] dark:bg-[#0B1220]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex-1">
                <label className="mb-1 block text-[12px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                  Switch Subscription Tier (Upgrade / Downgrade)
                </label>
                <select
                  value={targetPackageId}
                  onChange={(e) => {
                    setTargetPackageId(e.target.value);
                    setDowngradeConfirmNeeded(null);
                    setPackageChangeError(null);
                  }}
                  className={inputClass}
                >
                  {packagesCatalog.map((p) => (
                    <option key={p.id} value={p.id}>
                      {PACKAGE_LABELS[p.id] ?? p.name} ({p.maxProducts ?? "∞"} prod ·{" "}
                      {p.storageLimitMb ?? 500} MB · {p.maxStaffUsers} staff)
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={changingPackage || !targetPackageId || targetPackageId === tenant.packageId}
                onClick={() => void applyPackageChange(false)}
                className={primaryBtnClass}
              >
                {changingPackage ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span>Apply Package Change</span>
              </button>
            </div>

            {selectedTargetPkg && targetPackageId !== tenant.packageId ? (
              <div className="mt-3 text-[12px] text-[#475569] dark:text-[#CBD5E1]">
                <strong>Target Plan Limits:</strong> Products {usage.products.used} vs{" "}
                {selectedTargetPkg.maxProducts ?? "∞"} · Storage{" "}
                {formatBytes(usage.storage.effectiveUsedBytes)} vs{" "}
                {selectedTargetPkg.storageLimitMb ?? 500} MB · Staff {usage.staff.used} vs{" "}
                {selectedTargetPkg.maxStaffUsers}
              </div>
            ) : null}

            {packageChangeError ? (
              <p className="mt-2 text-[12px] font-medium text-[#DC2626] dark:text-rose-300">
                {packageChangeError}
              </p>
            ) : null}

            {downgradeConfirmNeeded ? (
              <div className="mt-3 rounded border border-[#D97706]/50 bg-[#FEF3C7] p-3 text-[12px] text-[#78350F] dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Downgrading to {downgradeConfirmNeeded.targetName} will exceed limits on:{" "}
                    {downgradeConfirmNeeded.overQuotaResources
                      .map((r) =>
                        r.resource === "storage"
                          ? `storage (${formatBytes(r.used)} / ${formatBytes(r.newLimit)})`
                          : `${r.resource} (${r.used} / ${r.newLimit})`
                      )
                      .join(", ")}
                    . Existing data will be preserved, and new additions will be blocked.
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={changingPackage}
                    onClick={() => void applyPackageChange(true)}
                    className="cursor-pointer rounded bg-[#102544] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1E3557]"
                  >
                    Confirm Over-Quota Downgrade
                  </button>
                  <button
                    type="button"
                    disabled={changingPackage}
                    onClick={() => {
                      setDowngradeConfirmNeeded(null);
                      setTargetPackageId(tenant.packageId);
                    }}
                    className={secondaryBtnClass}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Website Configuration Section */}
      <section className={`${panelClass} space-y-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4 dark:border-[#1E3557]">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FFF4E8] text-[#FF7900] dark:bg-[#FF7900]/15">
              <Globe className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-[16px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                Website Configuration
              </h3>
              <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                Manage tenant-specific development and production storefront URLs served to Store Admin.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge label={statusBadge.label} tone={statusBadge.tone} />
            <span className="rounded bg-[#F1F5F9] px-2.5 py-1 font-mono text-[11px] font-medium text-[#102544] dark:bg-[#0B1220] dark:text-[#CBD5E1]">
              Env: {websiteCfg?.environment ?? "development"}
            </span>
          </div>
        </div>

        {/* Summary Readout */}
        <div className="grid gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:grid-cols-2 dark:border-[#1E3557] dark:bg-[#0B1220]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              Active Storefront URL ({websiteCfg?.environment ?? "development"})
            </p>
            {resolvedUrl ? (
              <a
                href={resolvedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1.5 font-mono text-[13px] font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
              >
                <span>{resolvedUrl}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <p className="mt-1 text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                Not configured for {websiteCfg?.environment ?? "development"} environment
              </p>
            )}
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              Verified Custom Domain
            </p>
            <p className="mt-1 flex items-center gap-1.5 font-mono text-[13px] text-[#102544] dark:text-[#F8FAFC]">
              {websiteCfg?.verifiedCustomDomain ? (
                <>
                  <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
                  <span>{websiteCfg.verifiedCustomDomain}</span>
                </>
              ) : (
                <span className="font-sans text-[#64748B] dark:text-[#94A3B8]">
                  None verified yet
                </span>
              )}
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveWebsiteConfig} className="space-y-4">
          {saveError ? (
            <div className="rounded border border-[#DC2626]/30 bg-[#FEE2E2] px-3.5 py-2.5 text-[13px] text-[#991B1B] dark:bg-[#7F1D1D]/40 dark:text-[#FCA5A5]">
              {saveError}
            </div>
          ) : null}
          {saveSuccess ? (
            <div className="flex items-center gap-2 rounded border border-[#16A34A]/30 bg-[#DCFCE7] px-3.5 py-2.5 text-[13px] text-[#166534] dark:bg-[#14532D]/40 dark:text-[#86EFAC]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{saveSuccess}</span>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-[12px] font-semibold text-[#102544] dark:text-[#E2E8F0]">
                  Development Website URL
                </label>
                <span className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  {websiteCfg?.devWebsiteUrl ? "Saved in DB" : "Not set"}
                </span>
              </div>
              <input
                type="url"
                value={devWebsiteUrl}
                onChange={(e) => setDevWebsiteUrl(e.target.value)}
                placeholder="Enter URL, e.g. http://localhost:4001"
                className={inputClass}
              />
              <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Used when backend runs in development mode. Plain HTTP is allowed only for localhost / 127.0.0.1.
              </p>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-[12px] font-semibold text-[#102544] dark:text-[#E2E8F0]">
                  Production Website URL
                </label>
                <span className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  {websiteCfg?.prodWebsiteUrl ? "Saved in DB" : "Not set"}
                </span>
              </div>
              <input
                type="url"
                value={prodWebsiteUrl}
                onChange={(e) => setProdWebsiteUrl(e.target.value)}
                placeholder={`Enter HTTPS URL, e.g. https://${tenant.slug}.webbharari.in`}
                className={inputClass}
              />
              <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                HTTPS fallback in production when no verified custom domain is active.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4 dark:border-[#1E3557]">
            <div className="flex flex-wrap gap-2">
              {websiteCfg?.devWebsiteUrl || websiteCfg?.prodWebsiteUrl ? (
                <button
                  type="button"
                  disabled={savingUrls}
                  onClick={handleClearWebsiteUrls}
                  className={secondaryBtnClass}
                >
                  Clear URLs
                </button>
              ) : null}
              {websiteCfg?.devWebsiteUrl ? (
                <a
                  href={websiteCfg.devWebsiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={secondaryBtnClass}
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open Dev URL
                </a>
              ) : null}
              {websiteCfg?.prodWebsiteUrl ? (
                <a
                  href={websiteCfg.prodWebsiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={secondaryBtnClass}
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open Prod URL
                </a>
              ) : null}
            </div>

            <button type="submit" disabled={savingUrls} className={primaryBtnClass}>
              {savingUrls ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>{savingUrls ? "Saving..." : "Save Website Configuration"}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Modular Extensions */}
      <ClientExtensionsSection
        tenantId={tenant.id}
        tenantName={tenant.businessName}
        packageLabel={PACKAGE_LABELS[tenant.packageId] ?? tenant.packageId}
        onBanner={onBanner}
      />

      {/* Custom Domain Management (Existing Domains Infrastructure) */}
      <section className={`${panelClass} space-y-4`}>
        <div className="border-b border-[#E2E8F0] pb-3 dark:border-[#1E3557]">
          <h3 className="text-[16px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
            Custom &amp; Tenant Domains
          </h3>
          <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
            Verified custom domains automatically take priority in production website resolution. Unverified domains are never treated as trusted.
          </p>
        </div>

        <form onSubmit={handleAddDomain} className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            required
            value={newCustomDomain}
            onChange={(e) => setNewCustomDomain(e.target.value)}
            placeholder="shop.clientdomain.com"
            className={`${inputClass} min-w-[240px] flex-1`}
          />
          <button type="submit" disabled={addingDomain} className={accentBtnClass}>
            {addingDomain ? <Loader2 className="h-4 w-4 animate-spin" /> : <LinkIcon className="h-4 w-4" />}
            <span>Add Custom Domain</span>
          </button>
        </form>

        {domainError ? (
          <p className="text-[12px] text-[#DC2626]">{domainError}</p>
        ) : null}

        {tenantDomains.length === 0 ? (
          <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
            No domains registered for this client yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded border border-[#E2E8F0] dark:border-[#1E3557]">
            <table className="w-full text-left text-[12px]">
              <thead className="bg-[#F1F5F9] text-[#475569] dark:bg-[#0B1220] dark:text-[#CBD5E1]">
                <tr>
                  <th className="px-3 py-2">Hostname</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Verification</th>
                  <th className="px-3 py-2">TXT Proof</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3557]">
                {tenantDomains.map((d) => (
                  <tr key={d.id}>
                    <td className="px-3 py-2.5 font-mono font-medium">{d.hostname}</td>
                    <td className="px-3 py-2.5">{d.domainType ?? "custom_domain"}</td>
                    <td className="px-3 py-2.5">
                      <StatusBadge label={d.verificationStatus} />
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-[#64748B]">
                      {d.verificationToken ?? "Verified"}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {d.verificationStatus !== "verified" ? (
                          <>
                            <input
                              value={domainTokens[d.id] ?? ""}
                              onChange={(e) =>
                                setDomainTokens((prev) => ({ ...prev, [d.id]: e.target.value }))
                              }
                              placeholder="TXT Token"
                              className="w-28 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 font-mono text-[11px] dark:border-[#1E3557] dark:bg-[#0B1220]"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await adminApiFetch<{ error?: string }>(
                                  `/api/super-admin/domains/${d.id}`,
                                  {
                                    method: "POST",
                                    body: JSON.stringify({
                                      verificationToken: domainTokens[d.id] ?? "",
                                    }),
                                  }
                                );
                                onBanner(
                                  res.ok ? "Domain verified." : (res.data.error ?? "Verification failed.")
                                );
                                await Promise.all([loadDetails(), onTenantUpdated()]);
                              }}
                              className={secondaryBtnClass}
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
                            await Promise.all([loadDetails(), onTenantUpdated()]);
                          }}
                          aria-label={`Remove ${d.hostname}`}
                          className="cursor-pointer rounded p-1 text-[#DC2626] hover:bg-[#FEE2E2]/60"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
