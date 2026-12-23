"use client";

import React, { useMemo, useState } from "react";
import {
  Edit3,
  Eye,
  EyeOff,
  FolderTree,
  ImageOff,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { StorageResourceUsageContract } from "@shared/contracts/api";
import { adminApiFetch } from "@/components/clientApi";
import { QuotaBanner } from "@/components/dashboard/QuotaBanner";
import { DASHBOARD_COPY, formatStorageBytes, type DashboardLang } from "@/components/dashboard/types";
import { resolveAdminImagePreviewUrl, type AdminCategoryItem } from "@/components/products/types";
import { adminTheme } from "@/components/ui/admin-theme";
import { CategoryFormModal } from "./CategoryFormModal";

interface CategoriesManagementProps {
  lang: DashboardLang;
  canWrite: boolean;
  categories: AdminCategoryItem[];
  storageUsage?: StorageResourceUsageContract | null;
  onRefresh: () => Promise<void>;
  onStatusNotice: (message: string) => void;
}

function extractCategoryR2Key(urlOrKey: string): string {
  const trimmed = urlOrKey.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("tenants/")) return trimmed;
  try {
    const parsed = new URL(trimmed, "https://placeholder.local");
    return parsed.searchParams.get("key")?.trim() ?? "";
  } catch {
    return "";
  }
}

export function CategoriesManagement({
  lang,
  canWrite,
  categories,
  storageUsage,
  onRefresh,
  onStatusNotice,
}: CategoriesManagementProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "hidden">("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<AdminCategoryItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...categories]
      .filter((c) => {
        if (statusFilter === "active" && !c.isActive) return false;
        if (statusFilter === "hidden" && c.isActive) return false;
        if (
          q &&
          !c.title.toLowerCase().includes(q) &&
          !c.slug.toLowerCase().includes(q) &&
          !(c.subtitle ?? "").toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [categories, search, statusFilter]);

  const handleToggleStatus = async (cat: AdminCategoryItem) => {
    setBusyId(cat.id);
    try {
      const res = await adminApiFetch<{ error?: string }>(`/api/store-admin/categories/${cat.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !cat.isActive }),
      });
      if (!res.ok) {
        onStatusNotice(res.data.error ?? "Failed to update category status.");
        return;
      }
      onStatusNotice(
        cat.isActive ? `"${cat.title}" hidden from storefront.` : `"${cat.title}" activated.`
      );
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (cat: AdminCategoryItem) => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Delete category "${cat.title}"? This action cannot be undone.`)
    ) {
      return;
    }

    setBusyId(cat.id);
    try {
      const res = await adminApiFetch<{ error?: string }>(`/api/store-admin/categories/${cat.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        onStatusNotice(res.data.error ?? "Failed to delete category.");
        return;
      }

      const oldKey = extractCategoryR2Key(cat.imageUrl ?? "");
      if (oldKey && oldKey.startsWith("tenants/")) {
        await adminApiFetch(`/api/media/object?key=${encodeURIComponent(oldKey)}`, {
          method: "DELETE",
        }).catch(() => undefined);
      }

      onStatusNotice(`Category "${cat.title}" deleted.`);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {storageUsage ? (
        <QuotaBanner
          lang={lang}
          resourceLabel={lang === "mr" ? "स्टोरेज" : "R2 Storage"}
          usedLabel={formatStorageBytes(storageUsage.effectiveUsedBytes)}
          limitLabel={formatStorageBytes(storageUsage.limitBytes)}
          remainingLabel={formatStorageBytes(storageUsage.remainingBytes)}
          nearLimit={storageUsage.nearLimit}
          limitReached={storageUsage.limitReached}
          overQuota={storageUsage.overQuota}
          extraMessage={
            !storageUsage.accountingComplete
              ? "Media storage reconciliation is pending. New image uploads are temporarily paused."
              : undefined
          }
        />
      ) : null}

      {/* Header Bar */}
      <div className={`${adminTheme.cardPadded} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className={adminTheme.pageHeading}>{DASHBOARD_COPY[lang].categories}</h2>
            <span className={adminTheme.badgeNeutral}>
              {categories.length} {lang === "mr" ? "एकूण श्रेण्या" : "categories"}
            </span>
          </div>
          <p className={`${adminTheme.mutedText} mt-1`}>
            {lang === "mr"
              ? "तुमच्या स्टोअरमधील श्रेण्या, फोटो, क्रमवारी आणि दृश्यमानता व्यवस्थापित करा."
              : "Organize product collections, category images, sort order, and storefront visibility."}
          </p>
        </div>

        {canWrite ? (
          <button
            type="button"
            onClick={() => {
              setEditingCategory(null);
              setModalOpen(true);
            }}
            className={adminTheme.accentButton}
          >
            <Plus className="h-4 w-4" />
            <span>{lang === "mr" ? "श्रेणी जोडा" : "Add Category"}</span>
          </button>
        ) : null}
      </div>

      {/* Filters Bar */}
      <div className={`${adminTheme.card} flex flex-wrap items-center justify-between gap-3 px-5 py-3.5`}>
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                lang === "mr" ? "श्रेणीच्या नावाने शोधा..." : "Search categories by title or slug..."
              }
              className={`${adminTheme.input} py-2 pl-9 pr-3`}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "" | "active" | "hidden")}
            className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] text-[#0F172A] focus:border-[#F97316] focus:outline-none dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
          >
            <option value="">{lang === "mr" ? "सर्व स्थिती" : "All Statuses"}</option>
            <option value="active">{lang === "mr" ? "सक्रिय" : "Active"}</option>
            <option value="hidden">{lang === "mr" ? "लपवलेले" : "Hidden"}</option>
          </select>
        </div>

        <span className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
          {filteredCategories.length} of {categories.length} shown
        </span>
      </div>

      {/* Categories Table */}
      <div className={adminTheme.tableWrapper}>
        {filteredCategories.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
            <FolderTree className="h-10 w-10 text-[#CBD5E1] dark:text-[#334155]" />
            <p className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {lang === "mr" ? "कोणत्याही श्रेण्या आढळल्या नाहीत" : "No categories found"}
            </p>
            <p className={adminTheme.mutedText}>
              {categories.length === 0
                ? "Click + Add Category to create your first product category."
                : "Try clearing your search or status filter."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead className={adminTheme.tableHead}>
                <tr>
                  <th className="px-4 py-3">{lang === "mr" ? "फोटो" : "Image"}</th>
                  <th className="px-4 py-3">{lang === "mr" ? "श्रेणी" : "Category"}</th>
                  <th className="px-4 py-3">Slug</th>
                  <th className="px-4 py-3">{lang === "mr" ? "क्रमवारी" : "Sort Order"}</th>
                  <th className="px-4 py-3">{lang === "mr" ? "स्थिती" : "Status"}</th>
                  <th className="px-4 py-3 text-right">{lang === "mr" ? "क्रिया" : "Actions"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                {filteredCategories.map((cat) => {
                  const r2Key = extractCategoryR2Key(cat.imageUrl ?? "");
                  const isLegacyStatic = (cat.imageUrl ?? "").trim().startsWith("/images/categories/");
                  const thumbUrl =
                    cat.imageUrl && !isLegacyStatic
                      ? resolveAdminImagePreviewUrl({ r2Key, url: cat.imageUrl })
                      : "";
                  const isBusy = busyId === cat.id;

                  return (
                    <tr key={cat.id} className={adminTheme.tableRow}>
                      <td className="px-4 py-3">
                        <div className="flex h-11 w-14 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#0B1120]">
                          {thumbUrl && !brokenThumbs[cat.id] ? (
                            <img
                              src={thumbUrl}
                              alt={cat.title}
                              onError={() =>
                                setBrokenThumbs((prev) => ({ ...prev, [cat.id]: true }))
                              }
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <ImageOff className="h-4 w-4 text-[#94A3B8]" />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          {cat.title}
                        </p>
                        {cat.subtitle ? (
                          <p className="mt-0.5 line-clamp-1 max-w-xs text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                            {cat.subtitle}
                          </p>
                        ) : null}
                      </td>
                      <td className={`px-4 py-3 ${adminTheme.monoText} text-[#64748B] dark:text-[#94A3B8]`}>
                        {cat.slug}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-[#475569] dark:text-[#CBD5E1]">
                        {cat.sortOrder ?? 0}
                      </td>
                      <td className="px-4 py-3">
                        <span className={cat.isActive ? adminTheme.badgeSuccess : adminTheme.badgeNeutral}>
                          {cat.isActive
                            ? lang === "mr"
                              ? "सक्रिय"
                              : "Active"
                            : lang === "mr"
                              ? "लपवलेले"
                              : "Hidden"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canWrite ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setEditingCategory(cat);
                                setModalOpen(true);
                              }}
                              className={adminTheme.compactButton}
                            >
                              <Edit3 className="h-3.5 w-3.5 text-[#F97316]" />
                              <span>{lang === "mr" ? "संपादित करा" : "Edit"}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleStatus(cat)}
                              className={adminTheme.compactButton}
                            >
                              {cat.isActive ? (
                                <EyeOff className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                              ) : (
                                <Eye className="h-3.5 w-3.5 text-[#16A34A]" />
                              )}
                              <span>
                                {cat.isActive
                                  ? lang === "mr"
                                    ? "निष्क्रिय करा"
                                    : "Hide"
                                  : lang === "mr"
                                    ? "सक्रिय करा"
                                    : "Activate"}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDelete(cat)}
                              aria-label={`Delete ${cat.title}`}
                              className={adminTheme.dangerCompactButton}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[12px] text-[#94A3B8]">Read-only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CategoryFormModal
        open={modalOpen}
        lang={lang}
        editingCategory={editingCategory}
        nextSortOrder={
          categories.length > 0
            ? Math.max(...categories.map((c) => c.sortOrder ?? 0)) + 1
            : 1
        }
        storageUsage={storageUsage}
        onClose={() => {
          setModalOpen(false);
          setEditingCategory(null);
        }}
        onSaved={async (message) => {
          onStatusNotice(message);
          await onRefresh();
        }}
      />
    </div>
  );
}
