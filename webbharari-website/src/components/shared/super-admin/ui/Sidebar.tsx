"use client";

import React from "react";
import {
  Activity,
  BarChart3,
  Building2,
  CreditCard,
  Database,
  FileText,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutTemplate,
  LifeBuoy,
  Link as LinkIcon,
  Package,
  Repeat,
  Rocket,
  ScrollText,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { PlatformLogo } from "@/components/shared/PlatformLogo";
import { cn } from "@/lib/utils";
import { ADMIN_DASHBOARD_I18N, type AdminDashboardLang } from "./adminDashboardI18n";
import type { SuperAdminTab } from "./types";

export interface NavItemDef {
  id: SuperAdminTab;
  groupKey: keyof (typeof ADMIN_DASHBOARD_I18N)["en"]["groups"];
  icon: React.ComponentType<{ className?: string }>;
}

export const SIDEBAR_NAV_GROUPS: Array<{
  groupKey: keyof (typeof ADMIN_DASHBOARD_I18N)["en"]["groups"];
  items: NavItemDef[];
}> = [
  {
    groupKey: "overview",
    items: [{ id: "overview", groupKey: "overview", icon: LayoutDashboard }],
  },
  {
    groupKey: "business",
    items: [
      { id: "tenants", groupKey: "business", icon: Building2 },
      { id: "websites", groupKey: "business", icon: Globe },
      { id: "domains", groupKey: "business", icon: LinkIcon },
      { id: "change_requests", groupKey: "business", icon: Wrench },
    ],
  },
  {
    groupKey: "platform",
    items: [
      { id: "templates", groupKey: "platform", icon: LayoutTemplate },
      { id: "packages", groupKey: "platform", icon: Package },
      { id: "features", groupKey: "platform", icon: SlidersHorizontal },
      { id: "deployments", groupKey: "platform", icon: Rocket },
      { id: "media", groupKey: "platform", icon: ImageIcon },
    ],
  },
  {
    groupKey: "billing",
    items: [
      { id: "subscriptions", groupKey: "billing", icon: Repeat },
      { id: "payments", groupKey: "billing", icon: CreditCard },
      { id: "invoices", groupKey: "billing", icon: FileText },
    ],
  },
  {
    groupKey: "administration",
    items: [
      { id: "users", groupKey: "administration", icon: Users },
      { id: "roles", groupKey: "administration", icon: ShieldAlert },
      { id: "tickets", groupKey: "administration", icon: LifeBuoy },
    ],
  },
  {
    groupKey: "system",
    items: [
      { id: "analytics", groupKey: "system", icon: BarChart3 },
      { id: "db_explorer", groupKey: "system", icon: Database },
      { id: "audit", groupKey: "system", icon: ScrollText },
      { id: "system_health", groupKey: "system", icon: Activity },
      { id: "settings", groupKey: "system", icon: Settings },
    ],
  },
];

export function Sidebar({
  brandName,
  lang,
  activeTab,
  collapsed,
  mobileOpen,
  openTicketsCount,
  d1Connected,
  onSelectTab,
  onCloseMobile,
}: {
  brandName: string;
  lang: AdminDashboardLang;
  activeTab: SuperAdminTab;
  collapsed: boolean;
  mobileOpen: boolean;
  openTicketsCount: number;
  d1Connected: boolean;
  onSelectTab: (tab: SuperAdminTab) => void;
  onCloseMobile: () => void;
}) {
  const copy = ADMIN_DASHBOARD_I18N[lang];

  return (
    <>
      {mobileOpen ? (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-30 bg-[#102544]/60 backdrop-blur-[1px] lg:hidden"
          aria-hidden="true"
        />
      ) : null}

      <aside
        id="app-sidebar"
        aria-label="Super Admin Sidebar"
        className={cn(
          "fixed top-0 left-0 z-40 flex h-screen flex-col justify-between border-r border-[#1E3557] bg-[#102544] text-[#F8FAFC] transition-all duration-200 lg:sticky",
          "dark:bg-[#080F1B]",
          collapsed ? "w-[72px]" : "w-[260px]",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Brand Header */}
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#1E3557] px-4">
            <div className="flex items-center gap-3 overflow-hidden">
              <PlatformLogo
                variant="icon"
                alt="WebBharari"
                className="h-8 w-8 shrink-0 rounded-[6px] border border-white/15"
              />
              {!collapsed ? (
                <div className="min-w-0">
                  <p className="truncate text-[16px] font-semibold leading-tight tracking-[-0.1px] text-[#F8FAFC]">
                    {!brandName || /atelier commerce/i.test(brandName) ? "WebBharari" : brandName}
                  </p>
                  <p className="text-[11px] font-semibold leading-4 tracking-[0.3px] text-[#94A3B8]">
                    {copy.brandRole}
                  </p>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={onCloseMobile}
              aria-label={copy.header.closeDrawer}
              className="rounded p-1 text-[#94A3B8] hover:text-[#F8FAFC] lg:hidden"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Navigation Groups */}
          <nav
            aria-label="Primary Sidebar Navigation"
            className="flex-1 space-y-4 overflow-y-auto p-3"
          >
            {SIDEBAR_NAV_GROUPS.map((group) => (
              <div key={group.groupKey}>
                {!collapsed ? (
                  <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-[0.35px] text-[#94A3B8]">
                    {copy.groups[group.groupKey]}
                  </p>
                ) : null}
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    const showBadge = item.id === "tickets" && openTicketsCount > 0;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          title={collapsed ? copy.nav[item.id] : undefined}
                          onClick={() => {
                            onSelectTab(item.id);
                            onCloseMobile();
                          }}
                          className={cn(
                            "flex w-full cursor-pointer items-center rounded px-2.5 py-2 text-left text-[14px] font-medium leading-5 transition-colors duration-150",
                            collapsed ? "justify-center" : "justify-between gap-2.5",
                            isActive
                              ? "border-l-2 border-[#FF7900] bg-[#18325C] text-[#F8FAFC]"
                              : "text-[#94A3B8] hover:bg-[#18325C] hover:text-[#F8FAFC]"
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <Icon
                              className={cn(
                                "h-4 w-4 shrink-0",
                                isActive ? "text-[#FF7900]" : "text-current"
                              )}
                              aria-hidden="true"
                            />
                            {!collapsed ? (
                              <span className="truncate">{copy.nav[item.id]}</span>
                            ) : null}
                          </span>
                          {!collapsed && showBadge ? (
                            <span className="rounded-full bg-[#FF7900] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[#0B1220] tabular-nums">
                              {openTicketsCount}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        {/* Footer Platform Status */}
        <div
          className={cn(
            "flex shrink-0 items-center border-t border-[#1E3557] p-3",
            collapsed ? "justify-center" : "justify-between gap-2"
          )}
        >
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "h-2.5 w-2.5 shrink-0 rounded-full",
                d1Connected ? "bg-[#16A34A]" : "bg-[#D97706]"
              )}
              aria-label={copy.overview.systemsOperational}
            />
            {!collapsed ? (
              <span className="text-[12px] font-medium text-[#F8FAFC]">
                {copy.overview.systemsOperational}
              </span>
            ) : null}
          </div>
          {!collapsed ? (
            <span className="font-mono text-[11px] text-[#94A3B8]">D1 Live</span>
          ) : null}
        </div>
      </aside>
    </>
  );
}
