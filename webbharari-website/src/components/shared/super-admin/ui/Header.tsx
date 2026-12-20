"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ADMIN_DASHBOARD_I18N, type AdminDashboardLang } from "./adminDashboardI18n";
import { SIDEBAR_NAV_GROUPS } from "./Sidebar";
import type { AdminNavNotification, SuperAdminTab } from "./types";

export interface GlobalSearchMatch {
  id: string;
  label: string;
  subtitle: string;
  targetTab: SuperAdminTab;
  tenantId?: string;
}

export function Header({
  activeTab,
  lang,
  theme,
  sidebarCollapsed,
  user,
  mfaRequired,
  notifications,
  searchQuery,
  searchMatches,
  onSearchChange,
  onSelectSearchMatch,
  onToggleLang,
  onToggleTheme,
  onToggleSidebarCollapse,
  onOpenMobileSidebar,
  onSelectTab,
  onLogout,
}: {
  activeTab: SuperAdminTab;
  lang: AdminDashboardLang;
  theme: "light" | "dark";
  sidebarCollapsed: boolean;
  user?: { id: string; email: string; fullName: string };
  mfaRequired?: boolean;
  notifications: AdminNavNotification[];
  searchQuery: string;
  searchMatches: GlobalSearchMatch[];
  onSearchChange: (val: string) => void;
  onSelectSearchMatch: (match: GlobalSearchMatch) => void;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onToggleSidebarCollapse: () => void;
  onOpenMobileSidebar: () => void;
  onSelectTab: (tab: SuperAdminTab) => void;
  onLogout: () => void;
}) {
  const copy = ADMIN_DASHBOARD_I18N[lang];
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeGroupKey =
    SIDEBAR_NAV_GROUPS.find((g) => g.items.some((i) => i.id === activeTab))?.groupKey ??
    "overview";

  const initials = (user?.fullName || user?.email || "SA")
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
        setSearchFocused(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 dark:border-[#1E3557] dark:bg-[#102544] lg:px-6">
      {/* Left: Drawer & Collapse + Breadcrumb */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label={copy.header.openDrawer}
          className="rounded border border-[#E2E8F0] p-2 text-[#102544] hover:bg-[#F1F5F9] dark:border-[#1E3557] dark:text-[#F8FAFC] dark:hover:bg-[#1E3557] lg:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleSidebarCollapse}
          aria-label={sidebarCollapsed ? copy.header.expandSidebar : copy.header.collapseSidebar}
          className="hidden cursor-pointer rounded border border-[#E2E8F0] p-2 text-[#64748B] transition-colors hover:text-[#102544] dark:border-[#1E3557] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] lg:inline-flex"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <nav aria-label="Breadcrumb" className="hidden items-center gap-2 sm:flex">
          <span className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
            {copy.groups[activeGroupKey]}
          </span>
          <ChevronRight className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
          <span
            id="breadcrumb-current"
            className="text-[12px] font-semibold text-[#102544] dark:text-[#F8FAFC]"
          >
            {copy.nav[activeTab]}
          </span>
        </nav>
      </div>

      {/* Right: Search, Language, Theme, Notifications, Profile */}
      <div className="flex items-center gap-2">
        {/* Global Search */}
        <div className="relative hidden w-64 md:flex lg:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => {
              setTimeout(() => setSearchFocused(false), 160);
            }}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={copy.header.searchPlaceholder}
            aria-label="Global search"
            className="w-full rounded border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pr-12 pl-9 text-[13px] text-[#102544] placeholder:text-[#64748B] focus:border-[#FF7900] focus:outline-none dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
          />
          <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#64748B] dark:border-[#1E3557] dark:bg-[#102544] dark:text-[#94A3B8]">
            ⌘K
          </kbd>

          {searchFocused && searchQuery.trim() ? (
            <div className="absolute top-full right-0 left-0 z-30 mt-1.5 max-h-72 overflow-y-auto rounded-lg border border-[#E2E8F0] bg-white p-1.5 shadow-lg dark:border-[#1E3557] dark:bg-[#102544]">
              {searchMatches.length === 0 ? (
                <p className="px-3 py-2 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                  {copy.common.emptyTitle}
                </p>
              ) : (
                searchMatches.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelectSearchMatch(m);
                      setSearchFocused(false);
                    }}
                    className="flex w-full cursor-pointer flex-col rounded px-3 py-2 text-left hover:bg-[#F1F5F9] dark:hover:bg-[#1E3557]"
                  >
                    <span className="text-[13px] font-medium text-[#102544] dark:text-[#F8FAFC]">
                      {m.label}
                    </span>
                    <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {m.subtitle}
                    </span>
                  </button>
                ))
              )}
            </div>
          ) : null}
        </div>

        {/* Language Toggle */}
        <button
          type="button"
          onClick={onToggleLang}
          className="cursor-pointer rounded border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#102544] transition-colors hover:bg-[#F1F5F9] dark:border-[#1E3557] dark:bg-[#102544] dark:text-[#F8FAFC] dark:hover:bg-[#1E3557]"
        >
          {lang === "en" ? "EN | मराठी" : "मराठी | EN"}
        </button>

        {/* Theme Switcher */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Switch theme"
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[#E2E8F0] bg-white text-[#102544] transition-colors hover:bg-[#F1F5F9] dark:border-[#1E3557] dark:bg-[#102544] dark:text-[#F8FAFC] dark:hover:bg-[#1E3557]"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {/* Notifications Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label={`${copy.header.notifications} (${notifications.length})`}
            className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[#E2E8F0] bg-white text-[#102544] transition-colors hover:bg-[#F1F5F9] dark:border-[#1E3557] dark:bg-[#102544] dark:text-[#F8FAFC] dark:hover:bg-[#1E3557]"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {notifications.length > 0 ? (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF7900] px-1 text-[10px] font-bold text-[#102544] tabular-nums">
                {notifications.length}
              </span>
            ) : null}
          </button>

          {notifOpen ? (
            <div className="absolute right-0 z-30 mt-2 w-80 rounded-lg border border-[#E2E8F0] bg-white p-3 shadow-lg dark:border-[#1E3557] dark:bg-[#102544]">
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
                {copy.header.notifications}
              </p>
              {notifications.length === 0 ? (
                <p className="py-4 text-center text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                  {copy.header.noNotifications}
                </p>
              ) : (
                <ul className="divide-y divide-[#E2E8F0] dark:divide-[#1E3557]">
                  {notifications.map((n) => (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTab(n.targetTab);
                          setNotifOpen(false);
                        }}
                        className="flex w-full cursor-pointer items-start gap-2.5 py-2.5 text-left hover:opacity-80"
                      >
                        <span
                          className={cn(
                            "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                            n.tone === "error"
                              ? "bg-[#DC2626]"
                              : n.tone === "warning"
                                ? "bg-[#D97706]"
                                : n.tone === "success"
                                  ? "bg-[#16A34A]"
                                  : "bg-[#FF7900]"
                          )}
                        />
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-[#102544] dark:text-[#F8FAFC]">
                            {n.title}
                          </p>
                          <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                            {n.subtitle}
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>

        <div className="mx-1 hidden h-6 w-px bg-[#E2E8F0] dark:bg-[#1E3557] sm:block" />

        {/* Profile Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            className="flex cursor-pointer items-center gap-2 rounded py-1 pr-2 pl-1 transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[#1E3557]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#102544] text-[12px] font-semibold text-white dark:bg-[#FF7900] dark:text-[#102544]">
              {initials}
            </span>
            <div className="hidden text-left xl:block">
              <p className="text-[12px] font-semibold leading-tight text-[#102544] dark:text-[#F8FAFC]">
                {user?.fullName || "Super Admin"}
              </p>
              <p className="text-[11px] leading-tight text-[#64748B] dark:text-[#94A3B8]">
                {mfaRequired === false ? copy.header.mfaTesting : copy.header.mfaActive}
              </p>
            </div>
            <ChevronDown
              className="hidden h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8] sm:inline-block"
              aria-hidden="true"
            />
          </button>

          {profileOpen ? (
            <div className="absolute right-0 z-30 mt-2 w-64 rounded-lg border border-[#E2E8F0] bg-white p-3 shadow-lg dark:border-[#1E3557] dark:bg-[#102544]">
              <div className="border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E3557]">
                <p className="text-[13px] font-semibold text-[#102544] dark:text-[#F8FAFC]">
                  {user?.fullName || "Super Admin"}
                </p>
                <p className="truncate text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                  {user?.email}
                </p>
                <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#16A34A]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{mfaRequired === false ? copy.header.mfaTesting : copy.header.mfaActive}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onLogout();
                }}
                className="mt-2 flex w-full cursor-pointer items-center gap-2 rounded px-2.5 py-2 text-left text-[13px] font-medium text-[#DC2626] hover:bg-[#FEE2E2]/60 dark:hover:bg-rose-950/40"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{copy.header.signOut}</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
