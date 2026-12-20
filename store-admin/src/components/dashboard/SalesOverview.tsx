"use client";

import React from "react";
import { BarChart3, Lock } from "lucide-react";
import { DASHBOARD_COPY, type BusinessMode, type DashboardLang } from "./types";

export interface SalesOverviewProps {
  lang: DashboardLang;
  businessMode: BusinessMode;
  salesAnalyticsEnabled: boolean;
  orderManagementEnabled: boolean;
  orderCount: number;
}

export function SalesOverview({
  lang,
  businessMode,
  salesAnalyticsEnabled,
  orderManagementEnabled,
  orderCount,
}: SalesOverviewProps) {
  const t = DASHBOARD_COPY[lang];
  const isEcommerce = businessMode === "ecommerce";

  return (
    <section className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
      {/* Revenue & Sales Trend */}
      <article className="flex flex-col justify-between gap-4 rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] p-4 dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-8">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[16px] font-semibold leading-[24px] tracking-[-0.1px] text-[#0F172A] dark:text-[#F8FAFC]">
              {t.revenueTrend}
            </h3>
            <p className="text-[13px] leading-[18px] text-[#64748B] dark:text-[#94A3B8]">
              Gross sales volume (INR)
            </p>
          </div>
          <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-medium text-[#64748B] dark:bg-[#1E293B] dark:text-[#94A3B8]">
            {isEcommerce && salesAnalyticsEnabled ? "Analytics API pending" : "Unavailable"}
          </span>
        </header>

        <div className="flex h-44 flex-col items-center justify-center gap-2 rounded-[8px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center dark:border-[#1E293B] dark:bg-[#0B1120]">
          {!isEcommerce || !salesAnalyticsEnabled ? (
            <>
              <Lock className="h-5 w-5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
              <p className="text-[14px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                Online checkout &amp; revenue tracking disabled
              </p>
              <p className="max-w-md text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                Active business mode ({businessMode.replace("_", " ")}) or current package does not
                include sales analytics.
              </p>
            </>
          ) : (
            <>
              <BarChart3 className="h-5 w-5 text-[#F97316]" aria-hidden="true" />
              <p className="text-[14px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                Revenue trend data unavailable
              </p>
              <p className="max-w-md text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                Store revenue time-series API is not connected yet. No simulated chart figures are
                displayed.
              </p>
            </>
          )}
        </div>
      </article>

      {/* Order Status Distribution */}
      <article className="flex flex-col justify-between gap-4 rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] p-4 dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-4">
        <header>
          <h3 className="text-[16px] font-semibold leading-[24px] tracking-[-0.1px] text-[#0F172A] dark:text-[#F8FAFC]">
            {t.orderDistribution}
          </h3>
          <p className="text-[13px] leading-[18px] text-[#64748B] dark:text-[#94A3B8]">
            {orderManagementEnabled
              ? `${orderCount} total orders recorded`
              : "Disabled in current mode"}
          </p>
        </header>

        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-[8px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center dark:border-[#1E293B] dark:bg-[#0B1120]">
          {!orderManagementEnabled ? (
            <>
              <Lock className="h-5 w-5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
              <p className="text-[13px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                Order management restricted
              </p>
            </>
          ) : orderCount === 0 ? (
            <>
              <p className="text-[14px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                0 orders recorded
              </p>
              <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                Status breakdown will populate once customers place orders.
              </p>
            </>
          ) : (
            <>
              <p className="text-[14px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                Status breakdown unavailable
              </p>
              <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                {orderCount} orders exist; order-status breakdown API is pending integration.
              </p>
            </>
          )}
        </div>
      </article>
    </section>
  );
}
