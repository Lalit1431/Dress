"use client";

import React from "react";
import { Boxes, FolderPlus, Globe, Plus } from "lucide-react";
import { DASHBOARD_COPY, type DashboardLang, type StoreAdminTab } from "./types";

export interface QuickActionsProps {
  lang: DashboardLang;
  onSelectTab: (tab: StoreAdminTab) => void;
  canAddProduct: boolean;
  canAddCategory: boolean;
  canManageInventory: boolean;
  websiteUrl: string | null;
}

export function QuickActions({
  lang,
  onSelectTab,
  canAddProduct,
  canAddCategory,
  canManageInventory,
  websiteUrl,
}: QuickActionsProps) {
  const t = DASHBOARD_COPY[lang];

  return (
    <section aria-label="Quick Actions" className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={!canAddProduct}
        onClick={() => onSelectTab("products")}
        className="inline-flex cursor-pointer items-center gap-2 rounded-[8px] bg-[#F97316] px-4 py-2 text-[12px] font-medium text-[#0F172A] transition-colors hover:bg-[#EA580C] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        <span>{t.addProduct}</span>
      </button>

      <button
        type="button"
        disabled={!canAddCategory}
        onClick={() => onSelectTab("categories")}
        className="inline-flex cursor-pointer items-center gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2 text-[12px] font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
      >
        <FolderPlus className="h-4 w-4 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
        <span>{t.addCategory}</span>
      </button>

      <button
        type="button"
        disabled={!canManageInventory}
        onClick={() => onSelectTab("inventory")}
        className="inline-flex cursor-pointer items-center gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2 text-[12px] font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
      >
        <Boxes className="h-4 w-4 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
        <span>{t.manageInventory}</span>
      </button>

      {websiteUrl ? (
        <a
          href={websiteUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2 text-[12px] font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
        >
          <Globe className="h-4 w-4 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
          <span>{t.viewWebsite}</span>
        </a>
      ) : null}
    </section>
  );
}
