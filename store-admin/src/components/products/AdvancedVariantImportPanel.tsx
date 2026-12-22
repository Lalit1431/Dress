"use client";

import React, { useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download, Loader2, Upload } from "lucide-react";
import { adminTheme } from "@/components/ui/admin-theme";
import { generateCsv, generateXlsxBlob } from "@/lib/spreadsheet";
import {
  ADVANCED_VARIANT_SPREADSHEET_HEADERS,
  bulkImportVariantBatch,
  getSampleVariantImportRows,
  parseUploadedSpreadsheetFile,
  validateImportedVariantRows,
  type ValidatedVariantImportRow,
} from "./product-io";

interface AdvancedVariantImportPanelProps {
  tenantId: string;
  tenantSlug: string;
  onImported: (message: string) => Promise<void>;
  onClose: () => void;
}

const VARIANT_BATCH_SIZE = 50;

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function AdvancedVariantImportPanel({
  tenantId,
  tenantSlug,
  onImported,
  onClose,
}: AdvancedVariantImportPanelProps) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [headerError, setHeaderError] = useState<string | null>(null);
  const [rows, setRows] = useState<ValidatedVariantImportRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [summary, setSummary] = useState<{
    upserted: number;
    failed: number;
    failures: Array<{ sku: string; error: string }>;
  } | null>(null);
  const completedSkusRef = useRef<Set<string>>(new Set());

  const validRows = useMemo(() => rows.filter((r) => r.valid), [rows]);
  const invalidRows = useMemo(() => rows.filter((r) => !r.valid), [rows]);

  const handleDownloadSampleCsv = () => {
    const csv = generateCsv(ADVANCED_VARIANT_SPREADSHEET_HEADERS, getSampleVariantImportRows());
    downloadBlob(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
      `${tenantSlug || "store"}-variants-template.csv`
    );
  };

  const handleDownloadSampleXlsx = () => {
    const blob = generateXlsxBlob(
      ADVANCED_VARIANT_SPREADSHEET_HEADERS,
      getSampleVariantImportRows(),
      "Variants"
    );
    downloadBlob(blob, `${tenantSlug || "store"}-variants-template.xlsx`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFileName(file.name);
    setHeaderError(null);
    setRows([]);
    setSummary(null);
    completedSkusRef.current.clear();
    setParsing(true);
    try {
      const matrix = await parseUploadedSpreadsheetFile(file);
      const res = validateImportedVariantRows(matrix, tenantId);
      setHeaderError(res.headerError);
      setRows(res.rows);
    } catch (err) {
      setHeaderError(err instanceof Error ? err.message : "Could not read spreadsheet file.");
    } finally {
      setParsing(false);
    }
  };

  const handleRunImport = async () => {
    const pending = validRows.filter((r) => !completedSkusRef.current.has(r.variantSku));
    if (pending.length === 0) return;

    setImporting(true);
    setProgress({ done: 0, total: pending.length });
    let upserted = 0;
    let failed = 0;
    const failures: Array<{ sku: string; error: string }> = [];

    try {
      for (let i = 0; i < pending.length; i += VARIANT_BATCH_SIZE) {
        const chunk = pending.slice(i, i + VARIANT_BATCH_SIZE);
        const res = await bulkImportVariantBatch(chunk);
        if (!res.ok) {
          failed += chunk.length;
          failures.push({ sku: chunk[0].variantSku, error: res.error ?? "Batch request failed." });
        } else {
          upserted += res.upsertedCount;
          failed += res.failedCount;
          for (const item of res.results) {
            if (item.ok) {
              completedSkusRef.current.add(item.variantSku);
            } else {
              failures.push({ sku: item.variantSku, error: item.error ?? "Failed." });
            }
          }
        }
        setProgress({ done: Math.min(pending.length, i + chunk.length), total: pending.length });
      }
      setSummary({ upserted, failed, failures });
      if (upserted > 0) {
        await onImported(`Upserted ${upserted} variant(s)${failed > 0 ? `, ${failed} failed` : ""}.`);
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className={`${adminTheme.subSurface} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div>
          <p className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            1. Download Advanced Variant Template
          </p>
          <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
            Columns: product_sku, variant_sku, colour_name, colour_hex, size, price_inr, original_price_inr, inventory, low_stock_threshold, image_references, status.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleDownloadSampleCsv} className={adminTheme.compactButton}>
            <Download className="h-3.5 w-3.5 text-[#F97316]" /> Sample CSV
          </button>
          <button type="button" onClick={handleDownloadSampleXlsx} className={adminTheme.compactButton}>
            <Download className="h-3.5 w-3.5 text-[#F97316]" /> Sample XLSX
          </button>
        </div>
      </div>

      <label className={adminTheme.dropzone}>
        <Upload className="h-6 w-6 text-[#F97316]" />
        <span className="text-[13px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
          {fileName ? `Selected: ${fileName}` : "Upload .csv or .xlsx variant spreadsheet"}
        </span>
        <input
          type="file"
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          disabled={parsing || importing}
          onChange={handleFileChange}
          className="hidden"
        />
      </label>

      {parsing ? (
        <div className="flex items-center gap-2 text-[13px] text-[#64748B]">
          <Loader2 className="h-4 w-4 animate-spin text-[#F97316]" /> Validating variant rows...
        </div>
      ) : null}

      {headerError ? <div className={adminTheme.alertError}>{headerError}</div> : null}

      {rows.length > 0 ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-3 text-[12px]">
            <span className={`${adminTheme.badgeSuccess} gap-1.5 px-3 py-1`}>
              <CheckCircle2 className="h-4 w-4" /> {validRows.length} valid
            </span>
            <span className={`${adminTheme.badgeDanger} gap-1.5 px-3 py-1`}>
              <AlertCircle className="h-4 w-4" /> {invalidRows.length} invalid
            </span>
          </div>

          <div className="max-h-64 overflow-auto rounded-[10px] border border-[#E2E8F0] dark:border-[#1E293B]">
            <table className="w-full text-left text-[12px]">
              <thead className="sticky top-0 bg-[#0F172A] text-[#F8FAFC]">
                <tr>
                  <th className="px-3 py-2">Row</th>
                  <th className="px-3 py-2">Product SKU</th>
                  <th className="px-3 py-2">Variant SKU</th>
                  <th className="px-3 py-2">Colour</th>
                  <th className="px-3 py-2">Size</th>
                  <th className="px-3 py-2">Stock</th>
                  <th className="px-3 py-2">Validation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                {rows.slice(0, 100).map((r) => (
                  <tr
                    key={r.rowNumber}
                    className={
                      r.valid
                        ? "bg-white dark:bg-[#0F172A]"
                        : "bg-[#FEF2F2] dark:bg-[#7F1D1D]/20"
                    }
                  >
                    <td className="px-3 py-2 font-mono text-[#64748B]">#{r.rowNumber}</td>
                    <td className="px-3 py-2 font-mono">{r.productSku || "—"}</td>
                    <td className="px-3 py-2 font-mono">{r.variantSku || "—"}</td>
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-3 w-3 rounded-full border border-black/15"
                          style={{ backgroundColor: r.colourHex }}
                        />
                        {r.colourName}
                      </span>
                    </td>
                    <td className="px-3 py-2">{r.size}</td>
                    <td className="px-3 py-2">{r.inventory}</td>
                    <td className="px-3 py-2">
                      {r.valid ? (
                        <span className="text-[#16A34A]">Ready</span>
                      ) : (
                        <span className="text-[#DC2626]">{r.errors.join(" ")}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {importing ? (
        <div className="space-y-1 text-[12px] text-[#F97316]">
          <p>
            Importing variants: {progress.done} / {progress.total}
          </p>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
            <div
              className="h-full bg-[#F97316] transition-all"
              style={{
                width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%`,
              }}
            />
          </div>
        </div>
      ) : null}

      {summary ? (
        <div className={summary.failed > 0 ? adminTheme.alertError : adminTheme.alertSuccess}>
          Upserted {summary.upserted} variant(s), {summary.failed} failed.
          {summary.failures.length > 0 ? (
            <ul className="mt-1 list-disc pl-5 text-[12px]">
              {summary.failures.slice(0, 10).map((f, idx) => (
                <li key={`${f.sku}-${idx}`}>
                  {f.sku}: {f.error}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
        <button type="button" onClick={onClose} disabled={importing} className={adminTheme.secondaryButton}>
          Close
        </button>
        <button
          type="button"
          disabled={importing || validRows.length === 0}
          onClick={handleRunImport}
          className={adminTheme.primaryButton}
        >
          {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          <span>{summary && summary.failed > 0 ? "Retry Remaining" : `Import ${validRows.length} Variants`}</span>
        </button>
      </div>
    </div>
  );
}
