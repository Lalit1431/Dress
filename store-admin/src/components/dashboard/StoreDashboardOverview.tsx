"use client";

import React from "react";
import { AlertTriangle, IndianRupee, Package, ShoppingCart } from "lucide-react";
import { DashboardMetricCard } from "./DashboardMetricCard";
import { LowStockAlerts, type LowStockAlertItem } from "./LowStockAlerts";
import { PackageUsage } from "./PackageUsage";
import { QuickActions } from "./QuickActions";
import { RecentOrders } from "./RecentOrders";
import { SalesOverview } from "./SalesOverview";
import {
  DASHBOARD_COPY,
  type BusinessMode,
  type DashboardLang,
  type StoreAdminTab,
} from "./types";

export interface StoreDashboardOverviewProps {
  lang: DashboardLang;
  businessName: string;
  packageId: string;
  businessMode: BusinessMode;
  tenantStatus: string;
  domainLabel: string;
  websiteUrl: string | null;
  summary: {
    productCount: number;
    activeProductCount: number;
    categoryCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    orderCount: number;
  };
  inventoryItems: LowStockAlertItem[];
  staffCount: number | null;
  canAddProduct: boolean;
  canAddCategory: boolean;
  canManageInventory: boolean;
  salesAnalyticsEnabled: boolean;
  orderManagementEnabled: boolean;
  onSelectTab: (tab: StoreAdminTab) => void;
}

export function StoreDashboardOverview({
  lang,
  businessName,
  packageId,
  businessMode,
  tenantStatus,
  domainLabel,
  websiteUrl,
  summary,
  inventoryItems,
  staffCount,
  canAddProduct,
  canAddCategory,
  canManageInventory,
  salesAnalyticsEnabled,
  orderManagementEnabled,
  onSelectTab,
}: StoreDashboardOverviewProps) {
  const t = DASHBOARD_COPY[lang];
  const draftCount = Math.max(0, summary.productCount - summary.activeProductCount);
  const todayLabel = new Intl.DateTimeFormat(lang === "mr" ? "mr-IN" : "en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="flex flex-col gap-4">
      {/* Welcome Section */}
      <section className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-[24px] font-semibold leading-[32px] tracking-[-0.4px] text-[#0F172A] dark:text-[#F8FAFC]">
            {t.welcomePrefix} {businessName}
          </h2>
          <p className="text-[13px] leading-[18px] text-[#64748B] dark:text-[#94A3B8]">
            {todayLabel} • {t.welcomeSub}
          </p>
        </div>
        <span className="inline-flex w-fit items-center rounded-full border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]">
          {businessMode.replace("_", " ")}
        </span>
      </section>

      {/* Quick Actions */}
      <QuickActions
        lang={lang}
        onSelectTab={onSelectTab}
        canAddProduct={canAddProduct}
        canAddCategory={canAddCategory}
        canManageInventory={canManageInventory}
        websiteUrl={websiteUrl}
      />

      {/* 4 KPI Cards */}
      <section
        aria-label="Store Key Metrics"
        className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <DashboardMetricCard
          title={t.totalProducts}
          value={summary.productCount}
          badge={`${summary.categoryCount} categories`}
          badgeTone="success"
          subtitle={`${summary.activeProductCount} published • ${draftCount} draft`}
          icon={Package}
        />

        <DashboardMetricCard
          title={t.totalOrders}
          value={orderManagementEnabled ? summary.orderCount : "—"}
          badge={orderManagementEnabled ? "Live" : "Disabled"}
          badgeTone={orderManagementEnabled ? "success" : "neutral"}
          subtitle={
            orderManagementEnabled
              ? "Recorded store orders"
              : "Disabled in current business mode"
          }
          icon={ShoppingCart}
        />

        <DashboardMetricCard
          title={t.totalRevenue}
          value="—"
          badge={salesAnalyticsEnabled ? "API pending" : "Disabled"}
          badgeTone="neutral"
          subtitle={
            salesAnalyticsEnabled
              ? "Revenue summary API not connected yet"
              : "Disabled in current mode or plan"
          }
          icon={IndianRupee}
        />

        <DashboardMetricCard
          title={t.lowStockProducts}
          value={summary.lowStockCount}
          badge={summary.lowStockCount > 0 ? "Needs restock" : "Healthy"}
          badgeTone={summary.lowStockCount > 0 ? "warning" : "success"}
          subtitle={`${summary.outOfStockCount} out of stock`}
          icon={AlertTriangle}
        />
      </section>

      {/* Charts / Analytics Row */}
      <SalesOverview
        lang={lang}
        businessMode={businessMode}
        salesAnalyticsEnabled={salesAnalyticsEnabled}
        orderManagementEnabled={orderManagementEnabled}
        orderCount={summary.orderCount}
      />

      {/* Bottom Row: Recent Orders + Low-Stock Alerts + Package & Domain */}
      <section className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
        <RecentOrders
          lang={lang}
          orderManagementEnabled={orderManagementEnabled}
          orderCount={summary.orderCount}
        />
        <LowStockAlerts
          lang={lang}
          items={inventoryItems}
          lowStockCount={summary.lowStockCount}
          inventoryAllowed={canManageInventory}
          onSelectTab={onSelectTab}
        />
        <PackageUsage
          lang={lang}
          packageId={packageId}
          tenantStatus={tenantStatus}
          domainLabel={domainLabel}
          productCount={summary.productCount}
          staffCount={staffCount}
        />
      </section>
    </div>
  );
}
