"use client";

import React from "react";
import {
  ExternalLink,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Store,
  Sun,
} from "lucide-react";
import { DASHBOARD_COPY, getInitials, type DashboardLang, type StoreAdminTab } from "./types";

export interface StoreOption {
  tenantId: string;
  businessName: string;
  roleId: string;
}

export interface StoreAdminHeaderProps {
  activeTab: StoreAdminTab;
  lang: DashboardLang;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  sidebarCollapsed: boolean;
  onToggleSidebarCollapse: () => void;
  onOpenMobileSidebar: () => void;
  businessName: string;
  planLabel: string;
  websiteUrl: string | null;
  websiteStatusMessage?: string | null;
  userFullName: string;
  roleName: string;
  showStoreSwitcher: boolean;
  currentTenantId: string;
  stores: StoreOption[];
  onSelectStore: (tenantId: string) => void;
  customTabTitle?: string | null;
}

export function StoreAdminHeader({
  activeTab,
  lang,
  onToggleLang,
  onToggleTheme,
  sidebarCollapsed,
  onToggleSidebarCollapse,
  onOpenMobileSidebar,
  businessName,
  planLabel,
  websiteUrl,
  websiteStatusMessage,
  userFullName,
  roleName,
  showStoreSwitcher,
  currentTenantId,
  stores,
  onSelectStore,
  customTabTitle,
}: StoreAdminHeaderProps) {
  const t = DASHBOARD_COPY[lang];
  const userInitials = getInitials(userFullName, "SO");

  const pageTitle =
    customTabTitle ||
    (activeTab === "overview"
      ? t.dashboardOverview
      : activeTab === "products"
        ? t.products
        : activeTab === "categories"
          ? t.categories
          : activeTab === "inventory"
            ? t.inventory
            : activeTab === "media"
              ? t.media
              : activeTab === "customization"
                ? t.customization
                : t.staff);

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#FFFFFF] px-4 dark:border-[#1E293B] dark:bg-[#0F172A] lg:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Open navigation menu"
          className="rounded-[8px] border border-[#E2E8F0] p-2 text-[#0F172A] dark:border-[#1E293B] dark:text-[#F8FAFC] lg:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleSidebarCollapse}
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden cursor-pointer rounded-[8px] border border-[#E2E8F0] p-2 text-[#64748B] hover:text-[#0F172A] dark:border-[#1E293B] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] lg:inline-flex"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-[16px] font-semibold leading-[24px] tracking-[-0.1px] text-[#0F172A] dark:text-[#F8FAFC]">
            {pageTitle}
          </h1>
          <span className="hidden text-[#64748B] dark:text-[#94A3B8] sm:inline">•</span>
          <span className="hidden truncate text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] sm:inline">
            {businessName}
          </span>
          <span className="hidden items-center rounded-full bg-[#FFEDD5] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A] md:inline-flex">
            {planLabel} Plan
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {showStoreSwitcher ? (
          <label className="hidden items-center gap-1.5 sm:flex">
            <Store className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
            <select
              aria-label="Switch store"
              value={currentTenantId}
              onChange={(e) => onSelectStore(e.target.value)}
              className="rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1.5 text-[12px] font-medium text-[#0F172A] focus:border-[#F97316] focus:outline-none dark:border-[#1E293B] dark:bg-[#1E293B] dark:text-[#F8FAFC]"
            >
              {stores.map((s) => (
                <option key={s.tenantId} value={s.tenantId}>
                  {s.businessName} ({s.roleId})
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {websiteUrl ? (
          <a
            href={websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden items-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-1.5 text-[12px] font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B] sm:inline-flex"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
            <span>{t.viewWebsite}</span>
          </a>
        ) : (
          <button
            type="button"
            disabled
            title={websiteStatusMessage || "Website not configured. Contact WebBharari support."}
            className="hidden cursor-not-allowed items-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[12px] font-medium text-[#64748B] opacity-60 dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#94A3B8] sm:inline-flex"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
            <span>{t.viewWebsite}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleLang}
          className="cursor-pointer rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1.5 text-[12px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
        >
          {lang === "en" ? "EN | मराठी" : "मराठी | EN"}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle light or dark mode"
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] hover:bg-[#F1F5F9] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
        >
          <Moon className="h-4 w-4 dark:hidden" aria-hidden="true" />
          <Sun className="hidden h-4 w-4 dark:inline-block" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2 pl-1">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0F172A] text-[12px] font-semibold text-[#FFFFFF] dark:bg-[#1E293B]">
            {userInitials}
          </span>
          <div className="hidden text-left xl:block">
            <p className="text-[12px] font-medium leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {userFullName}
            </p>
            <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              {roleName}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
