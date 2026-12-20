"use client";

import React from "react";
import { Inbox, Lock } from "lucide-react";
import { DASHBOARD_COPY, type DashboardLang } from "./types";

export interface RecentOrdersProps {
  lang: DashboardLang;
  orderManagementEnabled: boolean;
  orderCount: number;
}

export function RecentOrders({
  lang,
  orderManagementEnabled,
  orderCount,
}: RecentOrdersProps) {
  const t = DASHBOARD_COPY[lang];

  return (
    <article className="flex flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-6">
      <header className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3 dark:border-[#1E293B]">
        <h3 className="text-[16px] font-semibold leading-[24px] tracking-[-0.1px] text-[#0F172A] dark:text-[#F8FAFC]">
          {t.recentOrders}
        </h3>
        <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[#64748B] dark:bg-[#1E293B] dark:text-[#94A3B8]">
          {orderManagementEnabled ? `${orderCount} total` : "Locked"}
        </span>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        {!orderManagementEnabled ? (
          <>
            <Lock className="h-6 w-6 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
            <p className="text-[14px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
              Online ordering not enabled
            </p>
            <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
              Recent orders are available in Full E-Commerce mode with order management enabled.
            </p>
          </>
        ) : orderCount === 0 ? (
          <>
            <Inbox className="h-6 w-6 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
            <p className="text-[14px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
              No orders recorded yet
            </p>
            <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
              Customer orders will appear here once checkout is active.
            </p>
          </>
        ) : (
          <>
            <Inbox className="h-6 w-6 text-[#F97316]" aria-hidden="true" />
            <p className="text-[14px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
              Orders list API pending
            </p>
            <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
              {orderCount} orders are recorded in the store database. Recent orders endpoint is not
              connected yet.
            </p>
          </>
        )}
      </div>
    </article>
  );
}
