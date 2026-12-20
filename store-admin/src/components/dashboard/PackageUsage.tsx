"use client";

import React from "react";
import { DASHBOARD_COPY, getPackageDisplayMeta, type DashboardLang } from "./types";

export interface PackageUsageProps {
  lang: DashboardLang;
  packageId: string;
  tenantStatus: string;
  domainLabel: string;
  productCount: number;
  staffCount: number | null;
}

export function PackageUsage({
  lang,
  packageId,
  tenantStatus,
  domainLabel,
  productCount,
  staffCount,
}: PackageUsageProps) {
  const t = DASHBOARD_COPY[lang];
  const meta = getPackageDisplayMeta(packageId);

  const productPct = Math.min(100, Math.round((productCount / meta.productLimit) * 100));
  const staffPct =
    staffCount === null ? 0 : Math.min(100, Math.round((staffCount / meta.staffLimit) * 100));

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

      <div className="flex flex-col gap-3">
        <div>
          <div className="mb-1 flex justify-between text-[11px] font-medium">
            <span className="text-[#64748B] dark:text-[#94A3B8]">Products</span>
            <span className="tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
              {productCount} / {meta.productLimit}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#F1F5F9] dark:bg-[#1E293B]">
            <div
              className="h-full rounded-full bg-[#F97316]"
              style={{ width: `${productPct}%` }}
            />
          </div>
        </div>

        <div>
          <div className="mb-1 flex justify-between text-[11px] font-medium">
            <span className="text-[#64748B] dark:text-[#94A3B8]">Storage Limit</span>
            <span className="tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
              — / {meta.storageLimitLabel}
            </span>
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Storage metering API pending
          </p>
        </div>

        <div>
          <div className="mb-1 flex justify-between text-[11px] font-medium">
            <span className="text-[#64748B] dark:text-[#94A3B8]">Staff</span>
            <span className="tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
              {staffCount === null ? "—" : staffCount} / {meta.staffLimit}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#F1F5F9] dark:bg-[#1E293B]">
            <div
              className="h-full rounded-full bg-[#16A34A]"
              style={{ width: `${staffPct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1.5 border-t border-[#E2E8F0] pt-3 text-[12px] dark:border-[#1E293B]">
        <div className="flex justify-between gap-2">
          <span className="text-[#64748B] dark:text-[#94A3B8]">Subscription</span>
          <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC]">{meta.label}</span>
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
