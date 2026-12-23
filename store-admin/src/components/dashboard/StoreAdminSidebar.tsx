"use client";

import React from "react";
import {
  Boxes,
  CreditCard,
  FolderOpen,
  FolderTree,
  Globe,
  LayoutDashboard,
  Lock,
  LogOut,
  Package,
  ShoppingCart,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PlatformLogo } from "../PlatformLogo";
import { DASHBOARD_COPY, getInitials, type DashboardLang, type StoreAdminTab } from "./types";

export interface StoreAdminSidebarProps {
  activeTab: StoreAdminTab;
  onSelectTab: (tab: StoreAdminTab) => void;
  onLogout: () => void;
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  lang: DashboardLang;
  businessName: string;
  domainLabel: string;
  lowStockCount: number;
  orderCount: number;
  allowedTabs: Record<string, boolean>;
  ordersEnabled: boolean;
  extensionNavItems?: Array<{
    tabKey: StoreAdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

export function StoreAdminSidebar({
  activeTab,
  onSelectTab,
  onLogout,
  collapsed,
  mobileOpen,
  onCloseMobile,
  lang,
  businessName,
  domainLabel,
  lowStockCount,
  orderCount,
  allowedTabs,
  ordersEnabled,
  extensionNavItems = [],
}: StoreAdminSidebarProps) {
  const t = DASHBOARD_COPY[lang];
  const initials = getInitials(businessName, "WB");

  const navButtonClass = (isActive: boolean, allowed = true) =>
    cn(
      "flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-left text-[13px] font-medium leading-[18px] transition-colors duration-150",
      isActive
        ? "border-l-2 border-[#F97316] bg-[#1E293B] text-[#F8FAFC]"
        : "text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]",
      !allowed ? "cursor-not-allowed opacity-50" : "cursor-pointer"
    );

  const handleNav = (tab: StoreAdminTab) => {
    if (!allowedTabs[tab]) return;
    onSelectTab(tab);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen ? (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-30 bg-[#0F172A]/50 lg:hidden"
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={cn(
          "fixed left-0 top-0 z-40 flex h-[100dvh] flex-col justify-between border-r border-[#1E293B] bg-[#0F172A] text-[#F8FAFC] transition-all duration-200 dark:bg-[#090D16] lg:sticky",
          collapsed ? "w-[72px]" : "w-[260px]",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          {/* WebBharari Branding */}
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#1E293B] px-4">
            <div className="flex items-center gap-3 overflow-hidden">
              <PlatformLogo variant="icon" alt="WebBharari" className="h-8 w-8 rounded-[6px]" />
              {!collapsed ? (
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold leading-tight tracking-[-0.1px] text-[#F8FAFC]">
                    WebBharari
                  </p>
                  <p className="text-[11px] font-semibold leading-[16px] tracking-[0.3px] text-[#94A3B8]">
                    Store Admin
                  </p>
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation drawer"
              className="rounded-[6px] p-1 text-[#94A3B8] hover:text-[#F8FAFC] lg:hidden"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Client Business Name & Domain */}
          <div className="shrink-0 border-b border-[#1E293B] p-3">
            <div className="flex items-center gap-3 rounded-[8px] border border-[#1E293B] bg-[#1E293B]/70 p-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-[#FFEDD5] text-[12px] font-semibold text-[#0F172A]">
                {initials}
              </span>
              {!collapsed ? (
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium leading-[18px] text-[#F8FAFC]">
                    {businessName}
                  </p>
                  <p className="truncate font-[family-name:var(--font-admin-mono)] text-[11px] leading-[16px] text-[#94A3B8]">
                    {domainLabel}
                  </p>
                </div>
              ) : null}
            </div>
          </div>

          {/* Grouped Navigation */}
          <nav
            aria-label="Store Admin Navigation"
            className="flex flex-1 flex-col gap-4 overflow-y-auto p-3"
          >
            <div>
              {!collapsed ? (
                <p className="mb-1 px-2 text-[11px] font-semibold uppercase leading-[16px] tracking-[0.3px] text-[#94A3B8]">
                  {t.overviewGroup}
                </p>
              ) : null}
              <button
                type="button"
                onClick={() => handleNav("overview")}
                className={navButtonClass(activeTab === "overview", true)}
              >
                <span className="flex items-center gap-3">
                  <LayoutDashboard
                    className={cn(
                      "h-4 w-4 shrink-0",
                      activeTab === "overview" ? "text-[#F97316]" : ""
                    )}
                    aria-hidden="true"
                  />
                  {!collapsed ? <span>{t.dashboardOverview}</span> : null}
                </span>
              </button>
            </div>

            <div>
              {!collapsed ? (
                <p className="mb-1 px-2 text-[11px] font-semibold uppercase leading-[16px] tracking-[0.3px] text-[#94A3B8]">
                  {t.catalogGroup}
                </p>
              ) : null}
              <ul className="flex flex-col gap-1">
                <li>
                  <button
                    type="button"
                    disabled={!allowedTabs.categories}
                    onClick={() => handleNav("categories")}
                    className={navButtonClass(activeTab === "categories", allowedTabs.categories)}
                  >
                    <span className="flex items-center gap-3">
                      <FolderTree className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!collapsed ? <span>{t.categories}</span> : null}
                    </span>
                    {!collapsed && !allowedTabs.categories ? (
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : null}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    disabled={!allowedTabs.products}
                    onClick={() => handleNav("products")}
                    className={navButtonClass(activeTab === "products", allowedTabs.products)}
                  >
                    <span className="flex items-center gap-3">
                      <Package className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!collapsed ? <span>{t.products}</span> : null}
                    </span>
                    {!collapsed && !allowedTabs.products ? (
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : null}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    disabled={!allowedTabs.inventory}
                    onClick={() => handleNav("inventory")}
                    className={navButtonClass(activeTab === "inventory", allowedTabs.inventory)}
                  >
                    <span className="flex items-center gap-3">
                      <Boxes className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!collapsed ? <span>{t.inventory}</span> : null}
                    </span>
                    {!collapsed && allowedTabs.inventory && lowStockCount > 0 ? (
                      <span className="rounded-full bg-[#FEF3C7] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#0F172A]">
                        {lowStockCount}
                      </span>
                    ) : !collapsed && !allowedTabs.inventory ? (
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : null}
                  </button>
                </li>
              </ul>
            </div>

            <div>
              {!collapsed ? (
                <p className="mb-1 px-2 text-[11px] font-semibold uppercase leading-[16px] tracking-[0.3px] text-[#94A3B8]">
                  {t.salesGroup}
                </p>
              ) : null}
              <ul className="flex flex-col gap-1">
                <li>
                  <button
                    type="button"
                    disabled={!allowedTabs.orders}
                    onClick={() => handleNav("orders")}
                    className={navButtonClass(activeTab === "orders", allowedTabs.orders)}
                  >
                    <span className="flex items-center gap-3">
                      <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!collapsed ? <span>{t.orders}</span> : null}
                    </span>
                    {!collapsed ? (
                      allowedTabs.orders && ordersEnabled ? (
                        <span className="rounded-full bg-[#F97316] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#0F172A]">
                          {orderCount}
                        </span>
                      ) : !allowedTabs.orders ? (
                        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : null
                    ) : null}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    disabled={!allowedTabs.payments}
                    onClick={() => handleNav("payments")}
                    className={navButtonClass(activeTab === "payments", allowedTabs.payments)}
                  >
                    <span className="flex items-center gap-3">
                      <CreditCard className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!collapsed ? <span>{t.payments}</span> : null}
                    </span>
                    {!collapsed && !allowedTabs.payments ? (
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : null}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    disabled={!allowedTabs["payment-settings"]}
                    onClick={() => handleNav("payment-settings")}
                    className={navButtonClass(
                      activeTab === "payment-settings",
                      allowedTabs["payment-settings"]
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <CreditCard className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!collapsed ? <span>{t.paymentSettings}</span> : null}
                    </span>
                    {!collapsed && !allowedTabs["payment-settings"] ? (
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : null}
                  </button>
                </li>
              </ul>
            </div>

            <div>
              {!collapsed ? (
                <p className="mb-1 px-2 text-[11px] font-semibold uppercase leading-[16px] tracking-[0.3px] text-[#94A3B8]">
                  {t.storefrontGroup}
                </p>
              ) : null}
              <button
                type="button"
                disabled={!allowedTabs.customization}
                onClick={() => handleNav("customization")}
                className={navButtonClass(
                  activeTab === "customization",
                  allowedTabs.customization
                )}
              >
                <span className="flex items-center gap-3">
                  <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!collapsed ? <span>{t.customization}</span> : null}
                </span>
                {!collapsed && !allowedTabs.customization ? (
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : null}
              </button>
              <button
                type="button"
                disabled={!allowedTabs.media}
                onClick={() => handleNav("media")}
                className={navButtonClass(activeTab === "media", allowedTabs.media)}
              >
                <span className="flex items-center gap-3">
                  <FolderOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!collapsed ? <span>{t.media}</span> : null}
                </span>
                {!collapsed && !allowedTabs.media ? (
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : null}
              </button>
            </div>

            {extensionNavItems.length > 0 ? (
              <div>
                {!collapsed ? (
                  <p className="mb-1 px-2 text-[11px] font-semibold uppercase leading-[16px] tracking-[0.3px] text-[#94A3B8]">
                    {lang === "mr" ? "एक्स्टेंशन्स" : "Extensions"}
                  </p>
                ) : null}
                <ul className="flex flex-col gap-1">
                  {extensionNavItems.map((ext) => {
                    const ExtIcon = ext.icon;
                    return (
                      <li key={ext.tabKey}>
                        <button
                          type="button"
                          onClick={() => handleNav(ext.tabKey)}
                          className={navButtonClass(activeTab === ext.tabKey, true)}
                        >
                          <span className="flex items-center gap-3">
                            <ExtIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            {!collapsed ? <span>{ext.label}</span> : null}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            <div>
              {!collapsed ? (
                <p className="mb-1 px-2 text-[11px] font-semibold uppercase leading-[16px] tracking-[0.3px] text-[#94A3B8]">
                  {t.accountGroup}
                </p>
              ) : null}
              <ul className="flex flex-col gap-1">
                <li>
                  <button
                    type="button"
                    disabled={!allowedTabs.customers}
                    onClick={() => handleNav("customers")}
                    className={navButtonClass(activeTab === "customers", allowedTabs.customers)}
                  >
                    <span className="flex items-center gap-3">
                      <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!collapsed ? <span>{t.customers}</span> : null}
                    </span>
                    {!collapsed && !allowedTabs.customers ? (
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : null}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    disabled={!allowedTabs.staff}
                    onClick={() => handleNav("staff")}
                    className={navButtonClass(activeTab === "staff", allowedTabs.staff)}
                  >
                    <span className="flex items-center gap-3">
                      <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!collapsed ? <span>{t.staff}</span> : null}
                    </span>
                    {!collapsed && !allowedTabs.staff ? (
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : null}
                  </button>
                </li>
              </ul>
            </div>
          </nav>
        </div>

        {/* Sign Out Footer */}
        <div className="shrink-0 border-t border-[#1E293B] p-3">
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full cursor-pointer items-center gap-3 rounded-[8px] px-3 py-2 text-[13px] font-medium text-[#94A3B8] transition-colors duration-150 hover:bg-[#1E293B] hover:text-[#F8FAFC]"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!collapsed ? <span>{t.signOut}</span> : null}
          </button>
        </div>
      </aside>
    </>
  );
}
