"use client";

import React from "react";
import { AlertTriangle, Mail } from "lucide-react";
import type { TenantResourceUsageContract } from "@shared/contracts/api";
import {
  DASHBOARD_COPY,
  UPGRADE_CONTACT_EMAIL,
  formatStorageBytes,
  getPackageLabel,
  type DashboardLang,
} from "./types";

export interface PackageUsageProps {
  lang: DashboardLang;
  packageId: string;
  tenantStatus: string;
  domainLabel: string;
  usage: TenantResourceUsageContract | null;
  usageLoading?: boolean;
  usageError?: string | null;
}

function getProgressTone(overQuota: boolean, limitReached: boolean, nearLimit: boolean): string {
  if (overQuota || limitReached) return "bg-[#DC2626]";
  if (nearLimit) return "bg-[#D97706]";
  return "bg-[#F97316]";
}

export function PackageUsage({
  lang,
  packageId,
  tenantStatus,
  domainLabel,
  usage,
  usageLoading = false,
  usageError = null,
}: PackageUsageProps) {
  const t = DASHBOARD_COPY[lang];
  const pkgLabel = getPackageLabel(packageId, usage?.packageName);

  return (
    <article className="flex flex-col justify-between gap-4 rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] p-4 dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-3">
      <header className="flex items-center justify-between gap-2">
        <h3 className="text-[16px] font-semibold leading-[24px] tracking-[-0.1px] text-[#0F172A] dark:text-[#F8FAFC]">
          {t.packageAndDomain}
        </h3>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-semibold capitalize text-[#0F172A]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
          {tenantStatus}
        </span>
      </header>

      {usageError ? (
        <div className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-[12px] text-[#991B1B] dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
          {usageError}
        </div>
      ) : usageLoading && !usage ? (
        <div className="space-y-2 py-4 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
          {lang === "mr" ? "वापर मर्यादा लोड होत आहेत..." : "Loading authoritative package usage..."}
        </div>
      ) : !usage ? (
        <div className="py-4 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
          {lang === "mr" ? "वापर डेटा उपलब्ध नाही." : "Package usage unavailable."}
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          {/* Products Quota */}
          <div>
            <div className="mb-1 flex justify-between text-[11px] font-medium">
              <span className="text-[#64748B] dark:text-[#94A3B8]">Products</span>
              <span className="tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {usage.products.used} / {usage.products.limit ?? "∞"}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-[#1E293B]">
              <div
                className={`h-full rounded-full transition-all ${getProgressTone(
                  usage.products.overQuota,
                  usage.products.limitReached,
                  usage.products.nearLimit
                )}`}
                style={{ width: `${Math.min(100, usage.products.percentage)}%` }}
              />
            </div>
            <p className="mt-0.5 flex justify-between text-[10px] text-[#64748B] dark:text-[#94A3B8]">
              <span>
                {usage.products.remaining === null
                  ? "Unlimited"
                  : `${usage.products.remaining} remaining`}
              </span>
              <span className="tabular-nums">{usage.products.percentage}%</span>
            </p>
          </div>

          {/* Storage Quota */}
          <div>
            <div className="mb-1 flex justify-between text-[11px] font-medium">
              <span className="text-[#64748B] dark:text-[#94A3B8]">R2 Storage</span>
              <span className="tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {formatStorageBytes(usage.storage.effectiveUsedBytes)} /{" "}
                {formatStorageBytes(usage.storage.limitBytes)}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-[#1E293B]">
              <div
                className={`h-full rounded-full transition-all ${getProgressTone(
                  usage.storage.overQuota,
                  usage.storage.limitReached,
                  usage.storage.nearLimit
                )}`}
                style={{ width: `${Math.min(100, usage.storage.percentage)}%` }}
              />
            </div>
            <p className="mt-0.5 flex justify-between text-[10px] text-[#64748B] dark:text-[#94A3B8]">
              <span>{formatStorageBytes(usage.storage.remainingBytes)} remaining</span>
              <span className="tabular-nums">{usage.storage.percentage}%</span>
            </p>
            {!usage.storage.accountingComplete ? (
              <p className="mt-1 text-[10px] font-medium text-[#D97706] dark:text-amber-300">
                Media reconciliation pending ({usage.storage.unaccountedKeysCount} item(s))
              </p>
            ) : null}
          </div>

          {/* Staff Accounts Quota */}
          <div>
            <div className="mb-1 flex justify-between text-[11px] font-medium">
              <span className="text-[#64748B] dark:text-[#94A3B8]">Staff Accounts</span>
              <span className="tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {usage.staff.used} / {usage.staff.limit ?? "∞"}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-[#1E293B]">
              <div
                className={`h-full rounded-full transition-all ${getProgressTone(
                  usage.staff.overQuota,
                  usage.staff.limitReached,
                  usage.staff.nearLimit
                )}`}
                style={{ width: `${Math.min(100, usage.staff.percentage)}%` }}
              />
            </div>
            <p className="mt-0.5 flex justify-between text-[10px] text-[#64748B] dark:text-[#94A3B8]">
              <span>
                {usage.staff.remaining === null
                  ? "Unlimited"
                  : `${usage.staff.remaining} remaining (incl. owner)`}
              </span>
              <span className="tabular-nums">{usage.staff.percentage}%</span>
            </p>
          </div>

          {usage.anyOverQuota || usage.anyLimitReached || usage.anyNearLimit ? (
            <div
              className={`rounded-[8px] border p-2.5 text-[11px] ${
                usage.anyOverQuota || usage.anyLimitReached
                  ? "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
                  : "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
              }`}
            >
              <div className="flex items-start gap-1.5 font-semibold">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {usage.anyOverQuota
                    ? "Over plan quota — upgrades recommended."
                    : usage.anyLimitReached
                      ? "Plan limit reached."
                      : "Approaching plan limit (>=80%)."}
                </span>
              </div>
              <a
                href={`mailto:${UPGRADE_CONTACT_EMAIL}?subject=${encodeURIComponent(`WebBharari Plan Upgrade (${pkgLabel})`)}`}
                className="mt-1.5 inline-flex items-center gap-1 font-semibold underline"
              >
                <Mail className="h-3 w-3" aria-hidden="true" />
                <span>Contact WebBharari to upgrade</span>
              </a>
            </div>
          ) : null}
        </div>
      )}

      <div className="flex flex-col gap-1.5 border-t border-[#E2E8F0] pt-3 text-[12px] dark:border-[#1E293B]">
        <div className="flex justify-between gap-2">
          <span className="text-[#64748B] dark:text-[#94A3B8]">Subscription</span>
          <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC]">{pkgLabel}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-[#64748B] dark:text-[#94A3B8]">Domain</span>
          <span className="truncate font-[family-name:var(--font-admin-mono)] text-[11px] text-[#0F172A] dark:text-[#F8FAFC]">
            {domainLabel}
          </span>
        </div>
      </div>
    </article>
  );
}
