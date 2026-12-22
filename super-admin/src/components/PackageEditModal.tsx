"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, Info, Loader2, X } from "lucide-react";
import { adminApiFetch } from "@/components/shared/store-admin/clientApi";
import { formatINR } from "@/lib/utils";
import { StatusBadge } from "./ui/StatusBadge";

export interface PackageTenantUsageSummary {
  tenantId: string;
  businessName: string;
  slug: string;
  productsUsed: number;
  staffUsed: number;
  storageUsedBytes: number;
}

export interface EditablePackageItem {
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
  affectedTenantCount?: number;
  tenantUsages?: PackageTenantUsageSummary[];
}

function formatBytesShort(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function PackageEditModal({
  open,
  pkg,
  packageDisplayName,
  onClose,
  onSaved,
}: {
  open: boolean;
  pkg: EditablePackageItem | null;
  packageDisplayName: string;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [maxProducts, setMaxProducts] = useState("");
  const [storageLimitMb, setStorageLimitMb] = useState("");
  const [maxStaffUsers, setMaxStaffUsers] = useState("");
  const [oneTimePriceInr, setOneTimePriceInr] = useState("");
  const [monthlyPriceInr, setMonthlyPriceInr] = useState("");
  const [freeHostingMonths, setFreeHostingMonths] = useState("");

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !pkg) return;
    setErrorMsg(null);
    setSaving(false);
    setMaxProducts(pkg.maxProducts === null ? "" : String(pkg.maxProducts));
    setStorageLimitMb(String(pkg.storageLimitMb ?? 500));
    setMaxStaffUsers(String(pkg.maxStaffUsers));
    setOneTimePriceInr(String(pkg.oneTimePriceInr));
    setMonthlyPriceInr(String(pkg.monthlyPriceInr));
    setFreeHostingMonths(String(pkg.freeHostingMonths ?? 3));
  }, [open, pkg]);

  const parsedValues = useMemo(() => {
    const cleanMaxProducts = maxProducts.trim() === "" ? null : Math.round(Number(maxProducts));
    const cleanStorageMb = Math.round(Number(storageLimitMb));
    const cleanStaff = Math.round(Number(maxStaffUsers));
    const cleanSetup = Math.round(Number(oneTimePriceInr));
    const cleanMonthly = Math.round(Number(monthlyPriceInr));
    const cleanFreeMonths = Math.round(Number(freeHostingMonths));
    return {
      maxProducts: cleanMaxProducts,
      storageLimitMb: cleanStorageMb,
      maxStaffUsers: cleanStaff,
      oneTimePriceInr: cleanSetup,
      monthlyPriceInr: cleanMonthly,
      freeHostingMonths: cleanFreeMonths,
    };
  }, [
    maxProducts,
    storageLimitMb,
    maxStaffUsers,
    oneTimePriceInr,
    monthlyPriceInr,
    freeHostingMonths,
  ]);

  const overQuotaImpact = useMemo(() => {
    if (!pkg?.tenantUsages) return [];
    const targetStorageBytes =
      Number.isFinite(parsedValues.storageLimitMb) && parsedValues.storageLimitMb > 0
        ? parsedValues.storageLimitMb * 1024 * 1024
        : Number.MAX_SAFE_INTEGER;
    const targetStaff =
      Number.isFinite(parsedValues.maxStaffUsers) && parsedValues.maxStaffUsers > 0
        ? parsedValues.maxStaffUsers
        : Number.MAX_SAFE_INTEGER;
    const targetProducts =
      parsedValues.maxProducts === null
        ? null
        : Number.isFinite(parsedValues.maxProducts) && parsedValues.maxProducts > 0
          ? parsedValues.maxProducts
          : null;

    return pkg.tenantUsages
      .map((t) => {
        const breaches: string[] = [];
        if (targetProducts !== null && t.productsUsed > targetProducts) {
          breaches.push(`Products ${t.productsUsed}/${targetProducts}`);
        }
        if (t.staffUsed > targetStaff) {
          breaches.push(`Staff ${t.staffUsed}/${targetStaff}`);
        }
        if (t.storageUsedBytes > targetStorageBytes) {
          breaches.push(
            `Storage ${formatBytesShort(t.storageUsedBytes)}/${parsedValues.storageLimitMb} MB`
          );
        }
        return { ...t, breaches };
      })
      .filter((t) => t.breaches.length > 0);
  }, [pkg, parsedValues]);

  if (!open || !pkg) return null;

  const affectedTenantCount = pkg.affectedTenantCount ?? pkg.tenantUsages?.length ?? 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (
      parsedValues.maxProducts !== null &&
      (!Number.isFinite(parsedValues.maxProducts) || parsedValues.maxProducts <= 0)
    ) {
      setErrorMsg("Product limit must be a positive whole number (or leave blank for unlimited).");
      return;
    }
    if (!Number.isFinite(parsedValues.storageLimitMb) || parsedValues.storageLimitMb <= 0) {
      setErrorMsg("Storage limit (MB) must be a positive whole number.");
      return;
    }
    if (!Number.isFinite(parsedValues.maxStaffUsers) || parsedValues.maxStaffUsers < 1) {
      setErrorMsg("Total staff accounts limit must be at least 1 (includes Store Owner).");
      return;
    }
    if (!Number.isFinite(parsedValues.oneTimePriceInr) || parsedValues.oneTimePriceInr < 0) {
      setErrorMsg("Setup fee cannot be negative.");
      return;
    }
    if (!Number.isFinite(parsedValues.monthlyPriceInr) || parsedValues.monthlyPriceInr < 0) {
      setErrorMsg("Monthly hosting fee cannot be negative.");
      return;
    }
    if (!Number.isFinite(parsedValues.freeHostingMonths) || parsedValues.freeHostingMonths < 0) {
      setErrorMsg("Free hosting duration (months) cannot be negative.");
      return;
    }

    setSaving(true);
    try {
      const res = await adminApiFetch<{ ok?: boolean; error?: string }>(
        "/api/super-admin/packages",
        {
          method: "PUT",
          body: JSON.stringify({
            packageId: pkg.id,
            maxProducts: parsedValues.maxProducts,
            storageLimitMb: parsedValues.storageLimitMb,
            maxStaffUsers: parsedValues.maxStaffUsers,
            oneTimePriceInr: parsedValues.oneTimePriceInr,
            monthlyPriceInr: parsedValues.monthlyPriceInr,
            freeHostingMonths: parsedValues.freeHostingMonths,
          }),
        }
      );

      if (!res.ok) {
        setErrorMsg(res.data?.error ?? `Failed to update package (HTTP ${res.status}).`);
        return;
      }

      await onSaved(
        `Updated limits & pricing for ${packageDisplayName} (${affectedTenantCount} active tenant(s) synchronized).`
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] text-[#102544] focus:border-[#FF7900] focus:outline-none dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1220]/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-pkg-modal-title"
    >
      <div className="w-full max-w-2xl rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3557] dark:bg-[#102544]">
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3 dark:border-[#1E3557]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="edit-pkg-modal-title"
                className="text-[18px] font-semibold text-[#102544] dark:text-[#F8FAFC]"
              >
                Edit Package Limits &amp; Pricing — {packageDisplayName}
              </h3>
              <StatusBadge label={`id: ${pkg.id}`} tone="navy" showDot={false} />
            </div>
            <p className="mt-0.5 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
              Updates authoritative quotas in D1 `packages` without changing feature entitlements.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close modal"
            className="cursor-pointer rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#1E3557]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-5">
          {errorMsg ? (
            <div
              role="alert"
              className="rounded border border-[#DC2626]/40 bg-[#FEE2E2] px-3 py-2 text-[12px] text-[#991B1B] dark:bg-rose-950/60 dark:text-rose-200"
            >
              {errorMsg}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                Storage Limit (MB)
              </label>
              <input
                type="number"
                min={1}
                step={1}
                required
                value={storageLimitMb}
                onChange={(e) => setStorageLimitMb(e.target.value)}
                className={inputClass}
              />
              <span className="mt-1 block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {Number(storageLimitMb) >= 1024
                  ? `= ${(Number(storageLimitMb) / 1024).toFixed(2)} GB`
                  : `${storageLimitMb || 0} MB`}
              </span>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                Product Limit
              </label>
              <input
                type="number"
                min={1}
                step={1}
                placeholder="Unlimited"
                value={maxProducts}
                onChange={(e) => setMaxProducts(e.target.value)}
                className={inputClass}
              />
              <span className="mt-1 block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Counts active &amp; inactive products
              </span>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                Total Staff Accounts
              </label>
              <input
                type="number"
                min={1}
                step={1}
                required
                value={maxStaffUsers}
                onChange={(e) => setMaxStaffUsers(e.target.value)}
                className={inputClass}
              />
              <span className="mt-1 block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Includes Store Owner + team
              </span>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                Setup Fee (INR)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={oneTimePriceInr}
                onChange={(e) => setOneTimePriceInr(e.target.value)}
                className={inputClass}
              />
              <span className="mt-1 block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {formatINR(Number(oneTimePriceInr) || 0)}
              </span>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                Monthly Hosting (INR)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={monthlyPriceInr}
                onChange={(e) => setMonthlyPriceInr(e.target.value)}
                className={inputClass}
              />
              <span className="mt-1 block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {formatINR(Number(monthlyPriceInr) || 0)}/mo
              </span>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                Free Hosting (Months)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={freeHostingMonths}
                onChange={(e) => setFreeHostingMonths(e.target.value)}
                className={inputClass}
              />
              <span className="mt-1 block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Applied to new client onboarding
              </span>
            </div>
          </div>

          <div className="space-y-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-[12px] dark:border-[#1E3557] dark:bg-[#0B1220]">
            <div className="flex items-start gap-2 text-[#475569] dark:text-[#CBD5E1]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7900]" aria-hidden="true" />
              <div>
                <strong>Impact Preview:</strong> <strong>{affectedTenantCount}</strong> non-archived
                tenant(s) currently subscribe to <strong>{packageDisplayName}</strong>. Existing
                tenant subscription billing amounts are preserved when package list pricing changes.
              </div>
            </div>

            {overQuotaImpact.length > 0 ? (
              <div className="mt-2 rounded border border-[#D97706]/40 bg-[#FEF3C7] p-3 text-[#78350F] dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {overQuotaImpact.length} tenant(s) will enter over-quota status (existing data
                    kept intact; new additions blocked):
                  </span>
                </div>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                  {overQuotaImpact.slice(0, 6).map((t) => (
                    <li key={t.tenantId}>
                      <strong>{t.businessName}</strong> ({t.slug}): {t.breaches.join(", ")}
                    </li>
                  ))}
                  {overQuotaImpact.length > 6 ? (
                    <li>...and {overQuotaImpact.length - 6} more tenant(s)</li>
                  ) : null}
                </ul>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] pt-4 dark:border-[#1E3557]">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="cursor-pointer rounded border border-[#E2E8F0] bg-white px-4 py-2 text-[13px] font-medium text-[#102544] hover:bg-[#F1F5F9] disabled:opacity-50 dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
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
                  <span>Save Package Configuration</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
