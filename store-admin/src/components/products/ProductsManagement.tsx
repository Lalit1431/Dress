"use client";

import React, { useMemo, useState } from "react";
import {
  Download,
  Edit3,
  Eye,
  EyeOff,
  ImageOff,
  Package,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import type { CountResourceUsageContract, StorageResourceUsageContract } from "@shared/contracts/api";
import type { CustomFieldDefinition } from "@shared/extensions/types";
import { adminApiFetch } from "@/components/clientApi";
import { QuotaBanner } from "@/components/dashboard/QuotaBanner";
import type { DashboardLang } from "@/components/dashboard/types";
import { adminTheme } from "@/components/ui/admin-theme";
import { formatINR } from "@/lib/utils";
import { BulkExportModal } from "./BulkExportModal";
import { BulkUploadModal } from "./BulkUploadModal";
import { ProductFormModal } from "./ProductFormModal";
import {
  PRODUCTS_COPY,
  resolveAdminImagePreviewUrl,
  type AdminCategoryItem,
  type AdminProductItem,
} from "./types";

interface ProductsManagementProps {
  lang: DashboardLang;
  tenantId: string;
  tenantSlug: string;
  canWrite: boolean;
  canCreateCategory: boolean;
  maxProducts: number | null;
  totalStoreProducts: number;
  productUsage: CountResourceUsageContract | null;
  storageUsage: StorageResourceUsageContract | null;
  products: AdminProductItem[];
  categories: AdminCategoryItem[];
  total: number;
  page: number;
  totalPages: number;
  search: string;
  categoryFilter: string;
  statusFilter: "" | "active" | "hidden";
  onSearchChange: (value: string) => void;
  onCategoryFilterChange: (value: string) => void;
  onStatusFilterChange: (value: "" | "active" | "hidden") => void;
  onPageChange: (page: number) => void;
  onCategoriesRefresh: () => Promise<AdminCategoryItem[] | void>;
  onRefresh: () => Promise<void>;
  onStatusNotice: (message: string) => void;
  customFieldDefinitions?: CustomFieldDefinition[];
}

export function ProductsManagement({
  lang,
  tenantId,
  tenantSlug,
  canWrite,
  canCreateCategory,
  maxProducts,
  totalStoreProducts,
  productUsage,
  storageUsage,
  products,
  categories,
  total,
  page,
  totalPages,
  search,
  categoryFilter,
  statusFilter,
  onSearchChange,
  onCategoryFilterChange,
  onStatusFilterChange,
  onPageChange,
  onCategoriesRefresh,
  onRefresh,
  onStatusNotice,
  customFieldDefinitions = [],
}: ProductsManagementProps) {
  const copy = PRODUCTS_COPY[lang];

  const [selectedMap, setSelectedMap] = useState<Map<string, AdminProductItem>>(new Map());
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProductItem | null>(null);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [bulkExportOpen, setBulkExportOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.title])),
    [categories]
  );

  const visibleIds = products.map((p) => p.id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedMap.has(id));

  const toggleSelectAllVisible = () => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (allVisibleSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        products.forEach((p) => next.set(p.id, p));
      }
      return next;
    });
  };

  const toggleSelectRow = (product: AdminProductItem) => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(product.id)) {
        next.delete(product.id);
      } else {
        next.set(product.id, product);
      }
      return next;
    });
  };

  const handleToggleStatus = async (product: AdminProductItem) => {
    setBusyId(product.id);
    try {
      const res = await adminApiFetch<{ error?: string }>(`/api/store-admin/products/${product.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !product.isActive }),
      });
      if (!res.ok) {
        onStatusNotice(res.data.error ?? "Failed to update product visibility.");
        return;
      }
      onStatusNotice(
        product.isActive
          ? `"${product.name}" deactivated.`
          : `"${product.name}" activated.`
      );
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteProduct = async (product: AdminProductItem) => {
    if (typeof window !== "undefined") {
      const ok = window.confirm(
        `Delete "${product.name}" (${product.code})? This cannot be undone.`
      );
      if (!ok) return;
    }
    setBusyId(product.id);
    try {
      const res = await adminApiFetch<{ error?: string }>(`/api/store-admin/products/${product.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        onStatusNotice(res.data.error ?? "Failed to delete product.");
        return;
      }
      setSelectedMap((prev) => {
        if (!prev.has(product.id)) return prev;
        const next = new Map(prev);
        next.delete(product.id);
        return next;
      });
      onStatusNotice(`"${product.name}" deleted.`);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const effectiveUsed = productUsage?.used ?? totalStoreProducts;
  const effectiveMax = productUsage?.limit ?? maxProducts;
  const quotaRatio =
    effectiveMax !== null && effectiveMax > 0 ? Math.min(1, effectiveUsed / effectiveMax) : 0;
  const productLimitReached = Boolean(productUsage?.limitReached);

  return (
    <div className="space-y-4">
      {productUsage ? (
        <QuotaBanner
          lang={lang}
          resourceLabel={lang === "mr" ? "उत्पादने" : "Products"}
          usedLabel={String(productUsage.used)}
          limitLabel={productUsage.limit === null ? "∞" : String(productUsage.limit)}
          remainingLabel={
            productUsage.remaining === null ? "Unlimited" : `${productUsage.remaining} slots`
          }
          nearLimit={productUsage.nearLimit}
          limitReached={productUsage.limitReached}
          overQuota={productUsage.overQuota}
        />
      ) : null}

      {/* Header Bar */}
      <div className={`${adminTheme.cardPadded} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className={adminTheme.pageHeading}>
              {copy.pageTitle}
            </h2>
            <span
              className={quotaRatio >= 1 ? adminTheme.badgeDanger : adminTheme.badgeNeutral}
            >
              {effectiveMax === null
                ? `${effectiveUsed} / Unlimited`
                : copy.quotaLabel(effectiveUsed, effectiveMax)}
            </span>
          </div>
          <p className={`${adminTheme.mutedText} mt-1`}>
            {copy.pageSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setBulkExportOpen(true)}
            className={adminTheme.secondaryButton}
          >
            <Download className="h-4 w-4 text-[#64748B] dark:text-[#94A3B8]" />
            {copy.bulkExport}
          </button>

          {canWrite ? (
            <>
              <button
                type="button"
                disabled={productLimitReached}
                title={
                  productLimitReached
                    ? "Product limit reached. Delete unused products or upgrade your plan."
                    : undefined
                }
                onClick={() => setBulkUploadOpen(true)}
                className={`${adminTheme.secondaryButton} disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <Upload className="h-4 w-4 text-[#F97316]" />
                {copy.bulkUpload}
              </button>

              <button
                type="button"
                disabled={productLimitReached}
                title={
                  productLimitReached
                    ? "Product limit reached. Delete unused products or upgrade your plan."
                    : undefined
                }
                onClick={() => {
                  setEditingProduct(null);
                  setFormOpen(true);
                }}
                className={`${adminTheme.accentButton} disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <Plus className="h-4 w-4" />
                {copy.addProduct}
              </button>
            </>
          ) : null}
        </div>
      </div>

      {/* Filters & Selection Bar */}
      <div className={`${adminTheme.card} flex flex-wrap items-center justify-between gap-3 px-5 py-3.5`}>
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
            <input
              value={search}
              onChange={(e) => {
                onSearchChange(e.target.value);
                onPageChange(1);
              }}
              placeholder={copy.searchPlaceholder}
              className={`${adminTheme.input} py-2 pl-9 pr-3`}
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              onCategoryFilterChange(e.target.value);
              onPageChange(1);
            }}
            className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] text-[#0F172A] focus:border-[#F97316] focus:outline-none dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
          >
            <option value="">{copy.allCategories}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              onStatusFilterChange(e.target.value as "" | "active" | "hidden");
              onPageChange(1);
            }}
            className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] text-[#0F172A] focus:border-[#F97316] focus:outline-none dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
          >
            <option value="">{copy.allStatuses}</option>
            <option value="active">{copy.activeStatus}</option>
            <option value="hidden">{copy.hiddenStatus}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
          {selectedMap.size > 0 ? (
            <span className={`${adminTheme.badgeAccent} gap-2 px-3 py-1 text-[12px]`}>
              {copy.selectedCount(selectedMap.size)}
              <button
                type="button"
                onClick={() => setSelectedMap(new Map())}
                className="cursor-pointer underline hover:text-[#EA580C]"
              >
                {copy.clearSelection}
              </button>
            </span>
          ) : null}
          <span>{copy.showingCount(products.length, total, page, totalPages)}</span>
        </div>
      </div>

      {/* Product Table */}
      <div className={adminTheme.tableWrapper}>
        {products.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
            <Package className="h-10 w-10 text-[#CBD5E1] dark:text-[#475569]" />
            <p className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {copy.emptyTitle}
            </p>
            <p className={adminTheme.mutedText}>
              {copy.emptySub}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[13px]">
              <thead className={adminTheme.tableHead}>
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all products on page"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      className="cursor-pointer accent-[#F97316]"
                    />
                  </th>
                  <th className="px-4 py-3">{copy.columns.image}</th>
                  <th className="px-4 py-3">{copy.columns.name}</th>
                  <th className="px-4 py-3">{copy.columns.sku}</th>
                  <th className="px-4 py-3">{copy.columns.category}</th>
                  <th className="px-4 py-3">{copy.columns.price}</th>
                  <th className="px-4 py-3">{copy.columns.stock}</th>
                  <th className="px-4 py-3">{copy.columns.status}</th>
                  <th className="px-4 py-3 text-right">{copy.columns.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                {products.map((product) => {
                  const firstImg = product.images?.[0];
                  const thumbUrl = firstImg ? resolveAdminImagePreviewUrl(firstImg) : "";
                  const isBusy = busyId === product.id;

                  return (
                    <tr
                      key={product.id}
                      className={adminTheme.tableRow}
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${product.name}`}
                          checked={selectedMap.has(product.id)}
                          onChange={() => toggleSelectRow(product)}
                          className="cursor-pointer accent-[#F97316]"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#0B1120]">
                          {thumbUrl && !brokenThumbs[product.id] ? (
                            <img
                              src={thumbUrl}
                              alt={product.name}
                              onError={() =>
                                setBrokenThumbs((prev) => ({ ...prev, [product.id]: true }))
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
                          {product.name}
                        </p>
                        {product.isNewArrival || product.isBestSeller || product.isTrending ? (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {product.isNewArrival ? (
                              <span className="rounded bg-[#FFEDD5] px-1.5 py-0.5 text-[10px] font-medium text-[#EA580C]">
                                New
                              </span>
                            ) : null}
                            {product.isBestSeller ? (
                              <span className="rounded bg-[#DCFCE7] px-1.5 py-0.5 text-[10px] font-medium text-[#16A34A]">
                                Best Seller
                              </span>
                            ) : null}
                            {product.isTrending ? (
                              <span className="rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[10px] font-medium text-[#334155] dark:bg-[#334155] dark:text-[#CBD5E1]">
                                Trending
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-[#475569] dark:text-[#CBD5E1]">
                        {product.code}
                      </td>
                      <td className="px-4 py-3 text-[#475569] dark:text-[#CBD5E1]">
                        {categoryMap.get(product.categoryId) ?? "—"}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                        <span>{formatINR(product.priceInr)}</span>
                        {product.originalPriceInr && product.originalPriceInr > product.priceInr ? (
                          <span className="ml-1.5 text-[11px] text-[#94A3B8] line-through">
                            {formatINR(product.originalPriceInr)}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            product.totalStock <= 0
                              ? "bg-[#FEE2E2] text-[#DC2626] dark:bg-[#7F1D1D]/50 dark:text-[#FCA5A5]"
                              : product.totalStock <= 5
                                ? "bg-[#FEF3C7] text-[#D97706] dark:bg-[#78350F]/50 dark:text-[#FDE68A]"
                                : "bg-[#DCFCE7] text-[#16A34A] dark:bg-[#14532D]/50 dark:text-[#86EFAC]"
                          }`}
                        >
                          {product.totalStock <= 0
                            ? copy.outOfStock
                            : `${product.totalStock} ${copy.inStock}`}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            product.isActive
                              ? "bg-[#DCFCE7] text-[#16A34A] dark:bg-[#14532D]/50 dark:text-[#86EFAC]"
                              : "bg-[#F1F5F9] text-[#64748B] dark:bg-[#0F172A] dark:text-[#94A3B8]"
                          }`}
                        >
                          {product.isActive ? copy.activeStatus : copy.hiddenStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {canWrite ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setEditingProduct(product);
                                setFormOpen(true);
                              }}
                              title={copy.edit}
                              className={adminTheme.compactButton}
                            >
                              <Edit3 className="h-3.5 w-3.5 text-[#F97316]" />
                              {copy.edit}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleStatus(product)}
                              title={product.isActive ? copy.deactivate : copy.activate}
                              className={adminTheme.compactButton}
                            >
                              {product.isActive ? (
                                <EyeOff className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                              ) : (
                                <Eye className="h-3.5 w-3.5 text-[#16A34A]" />
                              )}
                              {product.isActive ? copy.deactivate : copy.activate}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteProduct(product)}
                              title={copy.delete}
                              aria-label={`${copy.delete} ${product.name}`}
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

        {/* Pagination Footer */}
        {totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-[#E2E8F0] px-5 py-3 dark:border-[#1E293B]">
            <span className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
              {copy.showingCount(products.length, total, page, totalPages)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => onPageChange(Math.max(1, page - 1))}
                className={adminTheme.compactButton}
              >
                {copy.previous}
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => onPageChange(Math.min(totalPages, page + 1))}
                className={adminTheme.compactButton}
              >
                {copy.next}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Modals */}
      <ProductFormModal
        open={formOpen}
        lang={lang}
        categories={categories}
        canCreateCategory={canCreateCategory}
        storageUsage={storageUsage}
        editingProduct={editingProduct}
        customFieldDefinitions={customFieldDefinitions}
        onCategoriesRefresh={onCategoriesRefresh}
        onClose={() => {
          setFormOpen(false);
          setEditingProduct(null);
        }}
        onSaved={async (message) => {
          onStatusNotice(message);
          await onRefresh();
        }}
      />

      <BulkUploadModal
        open={bulkUploadOpen}
        lang={lang}
        tenantId={tenantId}
        tenantSlug={tenantSlug}
        maxProducts={effectiveMax ?? Number.MAX_SAFE_INTEGER}
        categories={categories}
        canCreateCategory={canCreateCategory}
        customFieldDefinitions={customFieldDefinitions}
        onCategoriesRefresh={onCategoriesRefresh}
        onClose={() => setBulkUploadOpen(false)}
        onImported={async (message) => {
          onStatusNotice(message);
          await onRefresh();
        }}
      />

      <BulkExportModal
        open={bulkExportOpen}
        lang={lang}
        tenantSlug={tenantSlug}
        categories={categories}
        selectedProducts={Array.from(selectedMap.values())}
        filteredFilters={{
          q: search,
          categoryId: categoryFilter,
          status: statusFilter,
        }}
        totalCount={totalStoreProducts}
        filteredTotalCount={total}
        customFieldDefinitions={customFieldDefinitions}
        onClose={() => setBulkExportOpen(false)}
      />
    </div>
  );
}
