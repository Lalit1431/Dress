"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ADMIN_DASHBOARD_I18N, type AdminDashboardLang } from "./adminDashboardI18n";
import { Header, type GlobalSearchMatch } from "./Header";
import { Sidebar } from "./Sidebar";
import type { AdminNavNotification, SuperAdminTab } from "./types";

export function AdminLayout({
  brandName,
  lang,
  theme,
  activeTab,
  user,
  mfaRequired,
  openTicketsCount,
  d1Connected,
  notifications,
  searchQuery,
  searchMatches,
  bannerMsg,
  onDismissBanner,
  onSearchChange,
  onSelectSearchMatch,
  onToggleLang,
  onToggleTheme,
  onSelectTab,
  onLogout,
  children,
}: {
  brandName: string;
  lang: AdminDashboardLang;
  theme: "light" | "dark";
  activeTab: SuperAdminTab;
  user?: { id: string; email: string; fullName: string };
  mfaRequired?: boolean;
  openTicketsCount: number;
  d1Connected: boolean;
  notifications: AdminNavNotification[];
  searchQuery: string;
  searchMatches: GlobalSearchMatch[];
  bannerMsg: string | null;
  onDismissBanner: () => void;
  onSearchChange: (val: string) => void;
  onSelectSearchMatch: (match: GlobalSearchMatch) => void;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onSelectTab: (tab: SuperAdminTab) => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const copy = ADMIN_DASHBOARD_I18N[lang];

  return (
    <div
      className={cn(
        "admin-portal-root flex min-h-screen bg-[#FFFFFF] text-[#102544] antialiased",
        theme === "dark" && "dark bg-[#0B1220] text-[#F8FAFC]"
      )}
    >
      <Sidebar
        brandName={brandName}
        lang={lang}
        activeTab={activeTab}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileOpen}
        openTicketsCount={openTicketsCount}
        d1Connected={d1Connected}
        onSelectTab={onSelectTab}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          activeTab={activeTab}
          lang={lang}
          theme={theme}
          sidebarCollapsed={sidebarCollapsed}
          user={user}
          mfaRequired={mfaRequired}
          notifications={notifications}
          searchQuery={searchQuery}
          searchMatches={searchMatches}
          onSearchChange={onSearchChange}
          onSelectSearchMatch={onSelectSearchMatch}
          onToggleLang={onToggleLang}
          onToggleTheme={onToggleTheme}
          onToggleSidebarCollapse={() => setSidebarCollapsed((c) => !c)}
          onOpenMobileSidebar={() => setMobileOpen((m) => !m)}
          onSelectTab={onSelectTab}
          onLogout={onLogout}
        />

        <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6 p-4 lg:p-6">
          {bannerMsg ? (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-lg border border-[#FF7900]/40 bg-[#FFF0E0] px-4 py-2.5 text-[13px] font-medium text-[#102544] dark:bg-orange-950/50 dark:text-orange-100"
            >
              <span>{bannerMsg}</span>
              <button
                type="button"
                onClick={onDismissBanner}
                aria-label={copy.common.dismiss}
                className="inline-flex cursor-pointer items-center gap-1 text-[12px] underline"
              >
                <X className="h-3.5 w-3.5" />
                <span>{copy.common.dismiss}</span>
              </button>
            </div>
          ) : null}

          {children}
        </main>
      </div>
    </div>
  );
}
