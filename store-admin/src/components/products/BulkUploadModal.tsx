"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderPlus,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import { adminApiFetch } from "@/components/clientApi";
import type { DashboardLang } from "@/components/dashboard/types";
import { adminTheme } from "@/components/ui/admin-theme";
import { generateCsv, generateXlsxBlob } from "@/lib/spreadsheet";
import {
  NewCategoriesApprovalModal,
  type CategoryApprovalDecision,
} from "./NewCategoriesApprovalModal";
import { AdvancedVariantImportPanel } from "./AdvancedVariantImportPanel";
import type { CustomFieldDefinition } from "@shared/extensions/types";
import {
  getProductSpreadsheetHeaders,
  bulkImportProductBatch,
  getSampleImportRows,
  normalizeCategoryLookupKey,
  parseUploadedSpreadsheetFile,
  validateBulkProductsWithServer,
  validateImportedSpreadsheetRows,
  type DetectedMissingCategory,
  type ValidatedProductImportRow,
} from "./product-io";
import type { AdminCategoryItem } from "./types";

type BulkUploadStage =
  | "idle"
  | "reading_file"
  | "checking_catalogue"
  | "validating_rows"
  | "awaiting_category_approval"
  | "ready"
  | "importing"
  | "completed"
  | "error";

const IMPORT_BATCH_SIZE = 20;

interface BulkUploadModalProps {
  open: boolean;
  lang: DashboardLang;
  tenantId: string;
  tenantSlug: string;
  maxProducts: number;
  categories: AdminCategoryItem[];
  canCreateCategory: boolean;
  customFieldDefinitions?: CustomFieldDefinition[];
  onCategoriesRefresh: () => Promise<AdminCategoryItem[] | void>;
  onClose: () => void;
  onImported: (message: string) => Promise<void>;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function BulkUploadModal({
  open,
  lang,
  tenantId,
  tenantSlug,
  maxProducts,
  categories,
  canCreateCategory,
  customFieldDefinitions,
  onCategoriesRefresh,
  onClose,
  onImported,
}: BulkUploadModalProps) {
  const [importMode, setImportMode] = useState<"products" | "variants">("products");
  const [fileName, setFileName] = useState<string | null>(null);
  const [stage, setStage] = useState<BulkUploadStage>("idle");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [headerError, setHeaderError] = useState<string | null>(null);
  const [processedRowCount, setProcessedRowCount] = useState<number>(0);
  const [rows, setRows] = useState<ValidatedProductImportRow[]>([]);
  const [serverCategories, setServerCategories] = useState<AdminCategoryItem[] | null>(null);
  const [effectiveMaxProducts, setEffectiveMaxProducts] = useState<number>(maxProducts);
  const [missingCategories, setMissingCategories] = useState<DetectedMissingCategory[]>([]);
  const [approvalModalOpen, setApprovalModalOpen] = useState(false);
  const [processingCategories, setProcessingCategories] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const [importSummary, setImportSummary] = useState<{
    categoriesCreated: string[];
    categoriesMapped: number;
    created: number;
    skippedUnapproved: number;
    failed: number;
    cancelled: boolean;
    failures: Array<{ rowNumber: number; sku: string; error: string }>;
  } | null>(null);

  const lastFileRef = useRef<File | null>(null);
  const parsedMatrixRef = useRef<string[][] | null>(null);
  const catalogMetaRef = useRef<{
    existingSkus: Set<string>;
    existingSlugs: Set<string>;
    existingTotal: number;
  } | null>(null);
  const validationSeqRef = useRef<number>(0);
  const activeValidationAbortRef = useRef<AbortController | null>(null);
  const activeImportAbortRef = useRef<AbortController | null>(null);

  // Track already-imported SKUs across any retry within this session to prevent duplicate POST creation
  const importedSkusRef = useRef<Set<string>>(new Set());

  const activeCategories = serverCategories ?? categories;

  useEffect(() => {
    if (!open) {
      activeValidationAbortRef.current?.abort();
      activeValidationAbortRef.current = null;
      activeImportAbortRef.current?.abort();
      activeImportAbortRef.current = null;
      validationSeqRef.current += 1;
    }
  }, [open]);

  const { validRows, approvalPendingRows, invalidRows } = useMemo(() => {
    const valid = rows.filter((r) => r.valid && r.payload);
    const pendingApproval = rows.filter((r) => !r.valid && Boolean(r.needsCategoryApproval));
    const invalid = rows.filter((r) => !r.valid && !r.needsCategoryApproval);
    return { validRows: valid, approvalPendingRows: pendingApproval, invalidRows: invalid };
  }, [rows]);

  const importableCount = validRows.length + approvalPendingRows.length;
  const remainingRetryCount = useMemo(
    () =>
      validRows.filter((r) => r.payload && !importedSkusRef.current.has(r.payload.code)).length,
    [validRows, importSummary]
  );

  if (!open) return null;

  const resetState = () => {
    activeValidationAbortRef.current?.abort();
    activeValidationAbortRef.current = null;
    activeImportAbortRef.current?.abort();
    activeImportAbortRef.current = null;
    validationSeqRef.current += 1;

    setFileName(null);
    setStage("idle");
    setLoadingPreview(false);
    setHeaderError(null);
    setProcessedRowCount(0);
    setRows([]);
    setServerCategories(null);
    setEffectiveMaxProducts(maxProducts);
    setMissingCategories([]);
    setApprovalModalOpen(false);
    setProcessingCategories(false);
    setConfirmed(false);
    setImporting(false);
    setImportProgress({ done: 0, total: 0 });
    setImportSummary(null);
    lastFileRef.current = null;
    parsedMatrixRef.current = null;
    catalogMetaRef.current = null;
    importedSkusRef.current.clear();
  };

  const handleClose = () => {
    if (importing || processingCategories) return;
    resetState();
    onClose();
  };

  const handleDownloadSampleCsv = () => {
    const headers = getProductSpreadsheetHeaders(customFieldDefinitions);
    const csv = generateCsv(headers, getSampleImportRows(categories, customFieldDefinitions));
    triggerDownload(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
      `${tenantSlug || "store"}-products-sample.csv`
    );
  };

  const handleDownloadSampleXlsx = () => {
    const headers = getProductSpreadsheetHeaders(customFieldDefinitions);
    const blob = generateXlsxBlob(headers, getSampleImportRows(categories, customFieldDefinitions), "Products");
    triggerDownload(blob, `${tenantSlug || "store"}-products-sample.xlsx`);
  };

  const handleDownloadErrorsCsv = () => {
    const headers = ["row_number", "product_name", "sku", "category", "errors"];
    const errorRows = invalidRows.map((r) => [
      r.rowNumber,
      r.rawName,
      r.rawSku,
      r.rawCategory,
      r.errors.join("; "),
    ]);
    const csv = generateCsv(headers, errorRows);
    triggerDownload(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
      `${tenantSlug || "store"}-import-errors.csv`
    );
  };

  const runValidationForFile = async (file: File) => {
    activeValidationAbortRef.current?.abort();
    const controller = new AbortController();
    activeValidationAbortRef.current = controller;
    const seq = ++validationSeqRef.current;

    lastFileRef.current = file;
    setLoadingPreview(true);
    setStage("reading_file");
    setFileName(file.name);
    setHeaderError(null);
    setProcessedRowCount(0);
    setRows([]);
    setMissingCategories([]);
    setApprovalModalOpen(false);
    setConfirmed(false);
    setImportSummary(null);
    parsedMatrixRef.current = null;
    catalogMetaRef.current = null;
    importedSkusRef.current.clear();

    try {
      const matrix = await parseUploadedSpreadsheetFile(file, { signal: controller.signal });
      if (seq !== validationSeqRef.current || controller.signal.aborted) return;

      const parsedCount = Math.max(0, matrix.length - 1);
      setProcessedRowCount(parsedCount);
      setStage("checking_catalogue");

      const serverCheck = await validateBulkProductsWithServer(matrix, {
        signal: controller.signal,
        timeoutMs: 25_000,
      });
      if (seq !== validationSeqRef.current || controller.signal.aborted || serverCheck.aborted) {
        return;
      }

      if (!serverCheck.ok) {
        setStage("error");
        setHeaderError(
          serverCheck.error ?? "Failed to validate product catalogue and package quota."
        );
        return;
      }

      setStage("validating_rows");
      const freshCategories =
        serverCheck.categories.length > 0 ? serverCheck.categories : categories;
      const quotaLimit = serverCheck.maxProducts ?? maxProducts;

      setServerCategories(freshCategories);
      setEffectiveMaxProducts(quotaLimit);
      parsedMatrixRef.current = matrix;
      catalogMetaRef.current = {
        existingSkus: serverCheck.existingSkus,
        existingSlugs: serverCheck.existingSlugs,
        existingTotal: serverCheck.existingProductCount,
      };

      const validation = validateImportedSpreadsheetRows({
        matrix,
        categories: freshCategories,
        existingSkus: serverCheck.existingSkus,
        existingSlugs: serverCheck.existingSlugs,
        existingProductCount: serverCheck.existingProductCount,
        maxProducts: quotaLimit,
        tenantId,
        lang,
        customFieldDefinitions,
      });

      if (seq !== validationSeqRef.current || controller.signal.aborted) return;

      setHeaderError(validation.headerError);
      setRows(validation.rows);
      setProcessedRowCount(validation.rows.length);
      setMissingCategories(validation.missingCategories);

      if (validation.headerError) {
        setStage("error");
      } else if (validation.missingCategories.length > 0) {
        setStage("awaiting_category_approval");
      } else {
        setStage("ready");
      }
    } catch (err) {
      if (seq !== validationSeqRef.current) return;
      if (err instanceof Error && err.name === "AbortError") {
        setStage("error");
        setHeaderError(
          lang === "mr"
            ? "फाइल तपासणी रद्द केली."
            : "File validation was cancelled. Choose a file or click Retry."
        );
        return;
      }
      setStage("error");
      setHeaderError(err instanceof Error ? err.message : "Could not parse spreadsheet file.");
    } finally {
      if (seq === validationSeqRef.current) {
        setLoadingPreview(false);
        if (activeValidationAbortRef.current === controller) {
          activeValidationAbortRef.current = null;
        }
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await runValidationForFile(file);
  };

  const handleCancelValidation = () => {
    activeValidationAbortRef.current?.abort();
    activeValidationAbortRef.current = null;
    validationSeqRef.current += 1;
    setLoadingPreview(false);
    setStage("error");
    setHeaderError(
      lang === "mr"
        ? "फाइल तपासणी रद्द केली."
        : "Validation cancelled. You can retry validation or select another file."
    );
  };

  const handleCancelImport = () => {
    activeImportAbortRef.current?.abort();
  };

  const runProductImport = async (
    targetRows: ValidatedProductImportRow[],
    categoryMeta?: {
      categoriesCreated: string[];
      categoriesMapped: number;
      unapprovedSkipped: number;
      preFailures: Array<{ rowNumber: number; sku: string; error: string }>;
    }
  ) => {
    const queue = targetRows.filter(
      (r) => r.valid && r.payload && !importedSkusRef.current.has(r.payload.code)
    );

    const categoriesCreated = categoryMeta?.categoriesCreated ?? [];
    const categoriesMapped = categoryMeta?.categoriesMapped ?? 0;
    const unapprovedSkipped = categoryMeta?.unapprovedSkipped ?? 0;
    const failures: Array<{ rowNumber: number; sku: string; error: string }> = [
      ...(categoryMeta?.preFailures ?? []),
    ];

    if (queue.length === 0) {
      setStage("completed");
      setImportSummary({
        categoriesCreated,
        categoriesMapped,
        created: 0,
        skippedUnapproved: unapprovedSkipped,
        failed: failures.length,
        cancelled: false,
        failures,
      });
      if (categoriesCreated.length > 0) {
        await onImported(
          lang === "mr"
            ? `${categoriesCreated.length} नवीन श्रेण्या तयार केल्या (0 उत्पादने आयात केली).`
            : `Created ${categoriesCreated.length} category(ies); 0 products imported.`
        );
      }
      return;
    }

    const importController = new AbortController();
    activeImportAbortRef.current = importController;
    setStage("importing");
    setImporting(true);
    setImportSummary(null);
    setImportProgress({ done: 0, total: queue.length });

    let created = 0;
    let cancelled = false;
    let processed = 0;

    try {
      for (let start = 0; start < queue.length; start += IMPORT_BATCH_SIZE) {
        if (importController.signal.aborted) {
          cancelled = true;
          break;
        }

        const batchRows = queue.slice(start, start + IMPORT_BATCH_SIZE);
        const batchPayloads = batchRows.map((r) => r.payload!);

        const batchRes = await bulkImportProductBatch(batchPayloads, {
          signal: importController.signal,
          timeoutMs: 30_000,
        });

        if (batchRes.aborted) {
          cancelled = true;
          break;
        }

        if (!batchRes.ok) {
          for (const row of batchRows) {
            failures.push({
              rowNumber: row.rowNumber,
              sku: row.payload!.code,
              error: batchRes.error ?? `HTTP ${batchRes.status} error`,
            });
          }
        } else {
          for (let j = 0; j < batchRows.length; j++) {
            const row = batchRows[j];
            const itemRes = batchRes.results[j];
            if (itemRes?.ok) {
              created += 1;
              importedSkusRef.current.add(row.payload!.code);
            } else {
              failures.push({
                rowNumber: row.rowNumber,
                sku: row.payload!.code,
                error: itemRes?.error ?? "Failed to import product.",
              });
            }
          }
        }

        processed += batchRows.length;
        setImportProgress({ done: processed, total: queue.length });
      }
    } finally {
      activeImportAbortRef.current = null;
      setImporting(false);
    }

    setStage("completed");
    setImportSummary({
      categoriesCreated,
      categoriesMapped,
      created,
      skippedUnapproved: unapprovedSkipped,
      failed: failures.length,
      cancelled,
      failures,
    });

    if (created > 0 || categoriesCreated.length > 0) {
      await onImported(
        lang === "mr"
          ? `${created} उत्पादने यशस्वीरित्या आयात केली (${failures.length} अयशस्वी).`
          : `Imported ${created} product(s)${categoriesCreated.length > 0 ? ` and created ${categoriesCreated.length} category(ies)` : ""}${failures.length > 0 ? ` with ${failures.length} failure(s)` : ""}.`
      );
    }
  };

  const handleStartImport = async () => {
    if (!confirmed || importing || processingCategories) return;

    if (missingCategories.length > 0) {
      setApprovalModalOpen(true);
      return;
    }

    await runProductImport(rows);
  };

  const handleApproveAndContinue = async (decisions: CategoryApprovalDecision[]) => {
    if (processingCategories || importing) return;
    if (!parsedMatrixRef.current || !catalogMetaRef.current) return;

    setProcessingCategories(true);

    const categoriesCreated: string[] = [];
    let categoriesMapped = 0;
    const categoryMappings: Record<string, string> = {};
    const rejectedCategoryErrors: Record<string, string> = {};
    const pendingDuplicateKeys: Array<{ normalizedKey: string; displayName: string }> = [];
    const createdByKey = new Map<string, string>();

    try {
      for (const decision of decisions) {
        if (decision.mappedCategoryId) {
          categoryMappings[decision.normalizedKey] = decision.mappedCategoryId;
          categoriesMapped += 1;
          continue;
        }

        if (!decision.approved) {
          rejectedCategoryErrors[decision.normalizedKey] =
            lang === "mr"
              ? `श्रेणी "${decision.displayName}" मंजूर न केल्यामुळे उत्पादन वगळले.`
              : `Skipped: new category "${decision.displayName}" was not approved.`;
          continue;
        }

        if (createdByKey.has(decision.normalizedKey)) {
          categoryMappings[decision.normalizedKey] = createdByKey.get(decision.normalizedKey)!;
          continue;
        }

        if (!canCreateCategory) {
          rejectedCategoryErrors[decision.normalizedKey] =
            lang === "mr"
              ? `नवीन श्रेणी "${decision.displayName}" तयार करण्याची परवानगी नाही.`
              : `Missing permission to create new category "${decision.displayName}".`;
          continue;
        }

        const createRes = await adminApiFetch<{
          ok?: boolean;
          error?: string;
          code?: string;
          category?: AdminCategoryItem;
        }>("/api/store-admin/categories", {
          method: "POST",
          body: JSON.stringify({
            title: decision.displayName,
            subtitle: "",
            isActive: true,
            sortOrder: 0,
          }),
          timeoutMs: 20_000,
        });

        if (createRes.ok && createRes.data.category?.id) {
          const createdId = createRes.data.category.id;
          createdByKey.set(decision.normalizedKey, createdId);
          categoryMappings[decision.normalizedKey] = createdId;
          categoriesCreated.push(decision.displayName);
        } else if (createRes.status === 409 && createRes.data.category?.id) {
          // Concurrent or duplicate creation: reuse canonical category ID safely
          const existingId = createRes.data.category.id;
          createdByKey.set(decision.normalizedKey, existingId);
          categoryMappings[decision.normalizedKey] = existingId;
        } else if (createRes.status === 409) {
          pendingDuplicateKeys.push({
            normalizedKey: decision.normalizedKey,
            displayName: decision.displayName,
          });
        } else {
          rejectedCategoryErrors[decision.normalizedKey] =
            lang === "mr"
              ? `श्रेणी "${decision.displayName}" तयार करता आली नाही: ${createRes.data.error ?? `HTTP ${createRes.status}`}`
              : `Failed to create category "${decision.displayName}": ${createRes.data.error ?? `HTTP ${createRes.status}`}`;
        }
      }

      // Refresh authoritative category list from backend
      let latestCategories: AdminCategoryItem[] = activeCategories;
      const refreshed = await onCategoriesRefresh();
      if (Array.isArray(refreshed) && refreshed.length > 0) {
        latestCategories = refreshed;
      } else {
        const listRes = await adminApiFetch<{ items?: AdminCategoryItem[] }>(
          "/api/store-admin/categories",
          { timeoutMs: 20_000 }
        );
        if (listRes.ok && Array.isArray(listRes.data.items)) {
          latestCategories = listRes.data.items;
        }
      }
      setServerCategories(latestCategories);

      // Resolve any 409 duplicate without embedded category payload against latest DB list
      for (const dup of pendingDuplicateKeys) {
        const matched = latestCategories.find(
          (cat) => normalizeCategoryLookupKey(cat.title) === dup.normalizedKey
        );
        if (matched) {
          categoryMappings[dup.normalizedKey] = matched.id;
        } else {
          rejectedCategoryErrors[dup.normalizedKey] =
            lang === "mr"
              ? `श्रेणी "${dup.displayName}" आधीपासून अस्तित्वात आहे पण लोड करता आली नाही.`
              : `Category "${dup.displayName}" conflicted as duplicate and could not be resolved.`;
        }
      }

      const revalidated = validateImportedSpreadsheetRows({
        matrix: parsedMatrixRef.current,
        categories: latestCategories,
        existingSkus: catalogMetaRef.current.existingSkus,
        existingSlugs: catalogMetaRef.current.existingSlugs,
        existingProductCount: catalogMetaRef.current.existingTotal,
        maxProducts: effectiveMaxProducts,
        tenantId,
        lang,
        categoryMappings,
        rejectMissingCategories: true,
        rejectedCategoryErrors,
        customFieldDefinitions,
      });

      setHeaderError(revalidated.headerError);
      setRows(revalidated.rows);
      setMissingCategories([]);
      setApprovalModalOpen(false);
      setProcessingCategories(false);

      const unapprovedOrRejectedRows = revalidated.rows.filter(
        (r) => !r.valid && r.missingCategoryKey && rejectedCategoryErrors[r.missingCategoryKey]
      );

      await runProductImport(revalidated.rows, {
        categoriesCreated,
        categoriesMapped,
        unapprovedSkipped: unapprovedOrRejectedRows.length,
        preFailures: [],
      });
    } finally {
      setProcessingCategories(false);
    }
  };

  return (
    <div
      className={adminTheme.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-upload-title"
    >
      <div className={`${adminTheme.modalPanel} max-w-4xl`}>
        {/* Header */}
        <div className={adminTheme.modalHeader}>
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-[#F97316]" />
            <h2 id="bulk-upload-title" className="text-[16px] font-semibold">
              {lang === "mr" ? "बल्क उत्पादन अपलोड" : "Bulk Upload Products"}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={importing}
            aria-label="Close"
            className="cursor-pointer rounded-[6px] p-1 text-[#94A3B8] transition hover:bg-[#1E293B] hover:text-[#F8FAFC] disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Import Mode Switcher */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setImportMode("products")}
              disabled={importing}
              className={`cursor-pointer rounded-[8px] border px-3 py-2.5 text-[13px] font-medium transition ${
                importMode === "products"
                  ? "border-[#F97316] bg-[#FFEDD5] text-[#0F172A] dark:bg-[#F97316]/20 dark:text-[#F8FAFC]"
                  : "border-[#E2E8F0] text-[#475569] dark:border-[#1E293B] dark:text-[#CBD5E1]"
              }`}
            >
              Standard Product Catalogue
            </button>
            <button
              type="button"
              onClick={() => setImportMode("variants")}
              disabled={importing}
              className={`cursor-pointer rounded-[8px] border px-3 py-2.5 text-[13px] font-medium transition ${
                importMode === "variants"
                  ? "border-[#F97316] bg-[#FFEDD5] text-[#0F172A] dark:bg-[#F97316]/20 dark:text-[#F8FAFC]"
                  : "border-[#E2E8F0] text-[#475569] dark:border-[#1E293B] dark:text-[#CBD5E1]"
              }`}
            >
              Advanced Variant Catalogue
            </button>
          </div>

          {importMode === "variants" ? (
            <AdvancedVariantImportPanel
              tenantId={tenantId}
              tenantSlug={tenantSlug}
              onImported={onImported}
              onClose={handleClose}
            />
          ) : (
            <>
          {/* Step 1: Sample Templates */}
          <div className={`${adminTheme.subSurface} flex flex-wrap items-center justify-between gap-3 p-4`}>
            <div>
              <p className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {lang === "mr" ? "१. नमुना टेम्पलेट डाउनलोड करा" : "1. Download Sample Template"}
              </p>
              <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                Required columns: product_name, sku, category, price_inr. Multiple sizes, colours, or R2 images use &quot;|&quot;.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className={adminTheme.compactButton}
              >
                <Download className="h-3.5 w-3.5 text-[#F97316]" /> Sample CSV
              </button>
              <button
                type="button"
                onClick={handleDownloadSampleXlsx}
                className={adminTheme.compactButton}
              >
                <Download className="h-3.5 w-3.5 text-[#F97316]" /> Sample XLSX
              </button>
            </div>
          </div>

          {/* Step 2: File Picker */}
          <label className={adminTheme.dropzone}>
            <Upload className="h-6 w-6 text-[#F97316]" />
            <span className="text-[13px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
              {fileName
                ? `Selected: ${fileName}`
                : lang === "mr"
                  ? "CSV किंवा XLSX स्प्रेडशीट निवडा"
                  : "Upload .csv or .xlsx product spreadsheet"}
            </span>
            <input
              type="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={loadingPreview || importing}
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          {loadingPreview ? (
            <div className={`${adminTheme.subSurface} flex flex-wrap items-center justify-between gap-3 p-4`}>
              <div className="flex items-center gap-3 text-[13px] text-[#0F172A] dark:text-[#F8FAFC]">
                <Loader2 className="h-4 w-4 animate-spin text-[#F97316]" />
                <div>
                  <p className="font-medium">
                    {stage === "reading_file"
                      ? lang === "mr"
                        ? "स्प्रेडशीट फाइल वाचत आहे..."
                        : "Reading spreadsheet file..."
                      : stage === "checking_catalogue"
                        ? lang === "mr"
                          ? `${processedRowCount} ओळींसाठी विद्यमान उत्पादने, श्रेण्या आणि पॅकेज मर्यादा तपासत आहे...`
                          : `Checking existing products, categories and package quota for ${processedRowCount} row(s)...`
                        : lang === "mr"
                          ? `${processedRowCount} ओळी तपासत आहे...`
                          : `Validating ${processedRowCount} row(s)...`}
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {stage === "reading_file"
                      ? "Step 1 of 3 • Parsing workbook"
                      : stage === "checking_catalogue"
                        ? "Step 2 of 3 • Batched catalogue & quota check"
                        : "Step 3 of 3 • Matching categories & SKUs"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancelValidation}
                className={adminTheme.compactButton}
              >
                Cancel
              </button>
            </div>
          ) : null}

          {headerError ? (
            <div className={`${adminTheme.alertError} flex flex-wrap items-center justify-between gap-3`}>
              <span>{headerError}</span>
              {lastFileRef.current && !loadingPreview && !importing ? (
                <button
                  type="button"
                  onClick={() => lastFileRef.current && void runValidationForFile(lastFileRef.current)}
                  className={adminTheme.compactButton}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Retry Validation
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Validation Summary & Preview */}
          {rows.length > 0 ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-[13px]">
                  <span className={`${adminTheme.badgeSuccess} gap-1.5 px-3 py-1 text-[12px]`}>
                    <CheckCircle2 className="h-4 w-4" />
                    {validRows.length} {lang === "mr" ? "तयार" : "ready"}
                  </span>
                  {approvalPendingRows.length > 0 ? (
                    <span className={`${adminTheme.badgeWarning} gap-1.5 px-3 py-1 text-[12px]`}>
                      <FolderPlus className="h-4 w-4" />
                      {missingCategories.length}{" "}
                      {lang === "mr"
                        ? `नवीन श्रेण्या (${approvalPendingRows.length} ओळी मंजुरीसाठी)`
                        : `new categories (${approvalPendingRows.length} row(s) awaiting approval)`}
                    </span>
                  ) : null}
                  <span className={`${adminTheme.badgeDanger} gap-1.5 px-3 py-1 text-[12px]`}>
                    <AlertCircle className="h-4 w-4" />
                    {invalidRows.length} {lang === "mr" ? "अवैध" : "invalid"}
                  </span>
                </div>

                {invalidRows.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleDownloadErrorsCsv}
                    className={adminTheme.dangerCompactButton}
                  >
                    <Download className="h-3.5 w-3.5" /> Download Validation Errors CSV
                  </button>
                ) : null}
              </div>

              <div className="max-h-64 overflow-auto rounded-[10px] border border-[#E2E8F0] dark:border-[#1E293B]">
                <table className="w-full text-left text-[12px]">
                  <thead className="sticky top-0 bg-[#0F172A] text-[#F8FAFC] dark:bg-[#090D16]">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Product Name</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">Price</th>
                      <th className="px-3 py-2">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                    {rows.slice(0, 100).map((row) => (
                      <tr
                        key={row.rowNumber}
                        className={
                          row.valid
                            ? "bg-[#FFFFFF] dark:bg-[#0F172A]"
                            : row.needsCategoryApproval
                              ? "bg-[#FFFBEB] dark:bg-[#78350F]/20"
                              : "bg-[#FEF2F2] dark:bg-[#7F1D1D]/20"
                        }
                      >
                        <td className="px-3 py-2 font-mono text-[#64748B]">#{row.rowNumber}</td>
                        <td className="px-3 py-2 font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                          {row.rawName || "—"}
                        </td>
                        <td className="px-3 py-2 font-mono">{row.rawSku || "—"}</td>
                        <td className="px-3 py-2">{row.rawCategory || "—"}</td>
                        <td className="px-3 py-2">{row.rawPrice || "—"}</td>
                        <td className="px-3 py-2">
                          {row.valid ? (
                            <span className="text-[#16A34A] dark:text-[#4ADE80]">
                              {lang === "mr" ? "तयार" : "Ready"}
                            </span>
                          ) : row.needsCategoryApproval ? (
                            <span className="font-medium text-[#D97706] dark:text-[#FCD34D]">
                              {lang === "mr"
                                ? "नवीन श्रेणी (मंजुरी आवश्यक)"
                                : "New category (approval required)"}
                            </span>
                          ) : (
                            <span className="text-[#DC2626] dark:text-[#FCA5A5]">
                              {row.errors.join(" ")}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length > 100 ? (
                <p className="text-[11px] text-[#64748B]">
                  Preview shows first 100 rows ({rows.length} total parsed).
                </p>
              ) : null}

              {importableCount > 0 && !importSummary ? (
                <label className="flex cursor-pointer items-center gap-2.5 rounded-[8px] border border-[#F97316]/30 bg-[#FFEDD5]/50 px-3.5 py-2.5 text-[13px] text-[#0F172A] dark:bg-[#F97316]/10 dark:text-[#F8FAFC]">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    disabled={importing || processingCategories}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="accent-[#F97316]"
                  />
                  <span>
                    {missingCategories.length > 0 ? (
                      <>
                        Confirm reviewing{" "}
                        <strong>{missingCategories.length}</strong> new category(ies) and importing up to{" "}
                        <strong>{importableCount}</strong> product(s). Categories will only be created after your explicit approval.
                      </>
                    ) : (
                      <>
                        Confirm importing <strong>{validRows.length}</strong> valid product(s). Invalid or duplicate SKU rows will be skipped and existing products will not be overwritten.
                      </>
                    )}
                  </span>
                </label>
              ) : null}
            </div>
          ) : null}

          {importing ? (
            <div className={`${adminTheme.subSurface} space-y-2 p-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-[#F97316]">
                  Importing products: {importProgress.done} of {importProgress.total} (
                  {importProgress.total > 0
                    ? Math.round((importProgress.done / importProgress.total) * 100)
                    : 0}
                  %)...
                </p>
                <button
                  type="button"
                  onClick={handleCancelImport}
                  className={adminTheme.compactButton}
                >
                  Cancel Remaining Batches
                </button>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#334155]">
                <div
                  className="h-full bg-[#F97316] transition-all"
                  style={{
                    width: `${
                      importProgress.total > 0
                        ? Math.round((importProgress.done / importProgress.total) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          ) : null}

          {importSummary ? (
            <div className={`${adminTheme.subSurface} space-y-2 p-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {importSummary.cancelled ? "Import Stopped: " : "Import Completed: "}
                  {importSummary.created} product(s) created
                  {importSummary.categoriesCreated.length > 0
                    ? `, ${importSummary.categoriesCreated.length} new category(ies) created`
                    : ""}
                  {importSummary.categoriesMapped > 0
                    ? `, ${importSummary.categoriesMapped} category(ies) mapped`
                    : ""}
                  {importSummary.skippedUnapproved > 0
                    ? `, ${importSummary.skippedUnapproved} product(s) skipped (unapproved category)`
                    : ""}
                  , {importSummary.failed} failed.
                </p>
                {remainingRetryCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => void runProductImport(rows)}
                    className={adminTheme.compactButton}
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-[#F97316]" /> Retry {remainingRetryCount} Remaining
                  </button>
                ) : null}
              </div>
              {importSummary.categoriesCreated.length > 0 ? (
                <p className="text-[12px] text-[#16A34A] dark:text-[#4ADE80]">
                  Created categories: {importSummary.categoriesCreated.join(", ")}
                </p>
              ) : null}
              {importSummary.failures.length > 0 ? (
                <ul className="max-h-32 list-disc space-y-1 overflow-auto pl-5 text-[12px] text-[#DC2626] dark:text-[#FCA5A5]">
                  {importSummary.failures.map((f) => (
                    <li key={`${f.rowNumber}-${f.sku}`}>
                      Row #{f.rowNumber} ({f.sku}): {f.error}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
            </>
          )}
        </div>

        {/* Footer (Standard Product Catalogue mode only) */}
        {importMode === "products" ? (
        <div className={adminTheme.modalFooter}>
          <button
            type="button"
            onClick={handleClose}
            disabled={importing || processingCategories}
            className={adminTheme.secondaryButton}
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleStartImport}
            disabled={
              !confirmed ||
              importableCount === 0 ||
              importing ||
              processingCategories ||
              Boolean(
                importSummary &&
                  importSummary.failed === 0 &&
                  !importSummary.cancelled &&
                  missingCategories.length === 0
              )
            }
            className={adminTheme.primaryButton}
          >
            {importing || processingCategories ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {processingCategories
              ? "Creating approved categories..."
              : importing
                ? `Importing (${importProgress.done}/${importProgress.total})...`
                : missingCategories.length > 0
                  ? `Review ${missingCategories.length} New Category(ies) & Import`
                  : `Import ${validRows.length} Valid Product(s)`}
          </button>
        </div>
        ) : null}
      </div>

      <NewCategoriesApprovalModal
        open={approvalModalOpen}
        lang={lang}
        missingCategories={missingCategories}
        existingCategories={activeCategories}
        processing={processingCategories}
        onCancelImport={() => setApprovalModalOpen(false)}
        onApproveAndContinue={handleApproveAndContinue}
      />
    </div>
  );
}
