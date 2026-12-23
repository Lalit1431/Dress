"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, Loader2, X } from "lucide-react";
import type { DashboardLang } from "@/components/dashboard/types";
import { adminTheme } from "@/components/ui/admin-theme";
import { generateCsv, generateXlsxBlob } from "@/lib/spreadsheet";
import type { CustomFieldDefinition } from "@shared/extensions/types";
import {
  ADVANCED_VARIANT_SPREADSHEET_HEADERS,
  getProductSpreadsheetHeaders,
  fetchAllMatchingProducts,
  productsToSpreadsheetRows,
  variantsToSpreadsheetRows,
} from "./product-io";
import type { AdminCategoryItem, AdminProductItem } from "./types";

interface BulkExportModalProps {
  open: boolean;
  lang: DashboardLang;
  tenantSlug: string;
  categories: AdminCategoryItem[];
  selectedProducts: AdminProductItem[];
  filteredFilters: {
    q?: string;
    categoryId?: string;
    status?: "" | "active" | "hidden";
  };
  totalCount: number;
  filteredTotalCount: number;
  customFieldDefinitions?: CustomFieldDefinition[];
  onClose: () => void;
}

type ExportScope = "all" | "filtered" | "selected";
type ExportFormat = "csv" | "xlsx";
type ExportMode = "products" | "variants";

export function BulkExportModal({
  open,
  lang,
  tenantSlug,
  categories,
  selectedProducts,
  filteredFilters,
  totalCount,
  filteredTotalCount,
  customFieldDefinitions,
  onClose,
}: BulkExportModalProps) {
  const [scope, setScope] = useState<ExportScope>(
    selectedProducts.length > 0 ? "selected" : "all"
  );
  const [format, setFormat] = useState<ExportFormat>("csv");
  const [exportMode, setExportMode] = useState<ExportMode>("products");
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setScope(selectedProducts.length > 0 ? "selected" : "all");
  }, [open, selectedProducts.length]);

  const categoryTitleById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.title])),
    [categories]
  );

  if (!open) return null;

  const handleExport = async () => {
    setError(null);
    setExporting(true);

    try {
      let exportItems: AdminProductItem[] = [];
      if (scope === "selected") {
        exportItems = selectedProducts;
      } else if (scope === "filtered") {
        const res = await fetchAllMatchingProducts(filteredFilters);
        if (!res.ok) {
          setError(res.error ?? "Failed to fetch filtered products.");
          return;
        }
        exportItems = res.items;
      } else {
        const res = await fetchAllMatchingProducts({});
        if (!res.ok) {
          setError(res.error ?? "Failed to fetch all store products.");
          return;
        }
        exportItems = res.items;
      }

      if (exportItems.length === 0) {
        setError("There are no products in the chosen export scope.");
        return;
      }

      const isVariantMode = exportMode === "variants";
      const headers = isVariantMode
        ? ADVANCED_VARIANT_SPREADSHEET_HEADERS
        : getProductSpreadsheetHeaders(customFieldDefinitions);
      const rows = isVariantMode
        ? variantsToSpreadsheetRows(exportItems)
        : productsToSpreadsheetRows(exportItems, categoryTitleById, customFieldDefinitions);
      const stamp = new Date().toISOString().slice(0, 10);
      const baseName = `${tenantSlug || "store"}-${isVariantMode ? "variants" : "products"}-${scope}-${stamp}`;

      const blob =
        format === "xlsx"
          ? generateXlsxBlob(headers, rows, isVariantMode ? "Variants" : "Products")
          : new Blob([generateCsv(headers, rows)], {
              type: "text/csv;charset=utf-8;",
            });

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${baseName}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onClose();
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className={adminTheme.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-export-title"
    >
      <div className={`${adminTheme.modalPanel} max-w-lg`}>
        <div className={adminTheme.modalHeader}>
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-[#F97316]" />
            <h2 id="bulk-export-title" className="text-[16px] font-semibold">
              {lang === "mr" ? "बल्क उत्पादन एक्सपोर्ट" : "Bulk Export Products"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={exporting}
            aria-label="Close"
            className="cursor-pointer rounded-[6px] p-1 text-[#94A3B8] transition hover:bg-[#1E293B] hover:text-[#F8FAFC]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {error ? <div className={adminTheme.alertError}>{error}</div> : null}

          <div className="space-y-2">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              {lang === "mr" ? "एक्सपोर्ट व्याप्ती निवडा" : "Select Export Scope"}
            </p>
            <div className="space-y-2">
              <label className="flex cursor-pointer items-center justify-between rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-[13px] text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC]">
                <span className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name="export-scope"
                    checked={scope === "all"}
                    onChange={() => setScope("all")}
                    className="accent-[#F97316]"
                  />
                  <span>All store products (all pages)</span>
                </span>
                <span className="text-[12px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">{totalCount}</span>
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-[13px] text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC]">
                <span className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name="export-scope"
                    checked={scope === "filtered"}
                    onChange={() => setScope("filtered")}
                    className="accent-[#F97316]"
                  />
                  <span>Current filtered results (all pages)</span>
                </span>
                <span className="text-[12px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">{filteredTotalCount}</span>
              </label>

              <label
                className={`flex items-center justify-between rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-[13px] dark:border-[#1E293B] dark:bg-[#0B1120] ${
                  selectedProducts.length === 0
                    ? "cursor-not-allowed opacity-50"
                    : "cursor-pointer text-[#0F172A] dark:text-[#F8FAFC]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name="export-scope"
                    disabled={selectedProducts.length === 0}
                    checked={scope === "selected"}
                    onChange={() => setScope("selected")}
                    className="accent-[#F97316]"
                  />
                  <span>Selected table rows</span>
                </span>
                <span className="text-[12px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">{selectedProducts.length}</span>
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              {lang === "mr" ? "एक्सपोर्ट मोड" : "Export Mode"}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setExportMode("products")}
                className={`cursor-pointer rounded-[8px] border px-3 py-2.5 text-[12px] font-medium transition ${
                  exportMode === "products"
                    ? "border-[#F97316] bg-[#FFEDD5] text-[#0F172A] dark:bg-[#F97316]/20 dark:text-[#F8FAFC]"
                    : "border-[#E2E8F0] text-[#475569] dark:border-[#1E293B] dark:text-[#CBD5E1]"
                }`}
              >
                Standard Products
              </button>
              <button
                type="button"
                onClick={() => setExportMode("variants")}
                className={`cursor-pointer rounded-[8px] border px-3 py-2.5 text-[12px] font-medium transition ${
                  exportMode === "variants"
                    ? "border-[#F97316] bg-[#FFEDD5] text-[#0F172A] dark:bg-[#F97316]/20 dark:text-[#F8FAFC]"
                    : "border-[#E2E8F0] text-[#475569] dark:border-[#1E293B] dark:text-[#CBD5E1]"
                }`}
              >
                Advanced Variants
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              {lang === "mr" ? "फाइल फॉरमॅट" : "File Format"}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFormat("csv")}
                className={`cursor-pointer rounded-[8px] border px-3 py-2.5 text-[13px] font-medium transition ${
                  format === "csv"
                    ? "border-[#F97316] bg-[#FFEDD5] text-[#0F172A] dark:bg-[#F97316]/20 dark:text-[#F8FAFC]"
                    : "border-[#E2E8F0] text-[#475569] dark:border-[#1E293B] dark:text-[#CBD5E1]"
                }`}
              >
                CSV (.csv)
              </button>
              <button
                type="button"
                onClick={() => setFormat("xlsx")}
                className={`cursor-pointer rounded-[8px] border px-3 py-2.5 text-[13px] font-medium transition ${
                  format === "xlsx"
                    ? "border-[#F97316] bg-[#FFEDD5] text-[#0F172A] dark:bg-[#F97316]/20 dark:text-[#F8FAFC]"
                    : "border-[#E2E8F0] text-[#475569] dark:border-[#1E293B] dark:text-[#CBD5E1]"
                }`}
              >
                Excel (.xlsx)
              </button>
            </div>
          </div>
        </div>

        <div className={adminTheme.modalFooter}>
          <button
            type="button"
            onClick={onClose}
            disabled={exporting}
            className={adminTheme.secondaryButton}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className={adminTheme.primaryButton}
          >
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {exporting ? "Exporting..." : `Export ${format.toUpperCase()}`}
          </button>
        </div>
      </div>
    </div>
  );
}
