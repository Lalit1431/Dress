"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckSquare, FolderPlus, Loader2, X } from "lucide-react";
import type { DashboardLang } from "@/components/dashboard/types";
import { adminTheme } from "@/components/ui/admin-theme";
import type { DetectedMissingCategory } from "./product-io";
import type { AdminCategoryItem } from "./types";

export interface CategoryApprovalDecision {
  normalizedKey: string;
  displayName: string;
  approved: boolean;
  mappedCategoryId: string; // "" => create new category, otherwise map to existing category ID
}

interface NewCategoriesApprovalModalProps {
  open: boolean;
  lang: DashboardLang;
  missingCategories: DetectedMissingCategory[];
  existingCategories: AdminCategoryItem[];
  processing: boolean;
  onCancelImport: () => void;
  onApproveAndContinue: (decisions: CategoryApprovalDecision[]) => Promise<void>;
}

export function NewCategoriesApprovalModal({
  open,
  lang,
  missingCategories,
  existingCategories,
  processing,
  onCancelImport,
  onApproveAndContinue,
}: NewCategoriesApprovalModalProps) {
  const [decisions, setDecisions] = useState<CategoryApprovalDecision[]>([]);

  useEffect(() => {
    if (!open) return;
    setDecisions(
      missingCategories.map((m) => ({
        normalizedKey: m.normalizedKey,
        displayName: m.displayName,
        approved: true,
        mappedCategoryId: "",
      }))
    );
  }, [open, missingCategories]);

  if (!open) return null;

  const createCandidates = decisions.filter((d) => !d.mappedCategoryId);
  const allApproved =
    createCandidates.length > 0 && createCandidates.every((d) => d.approved);

  const toggleSelectAll = () => {
    const nextVal = !allApproved;
    setDecisions((prev) =>
      prev.map((d) => (d.mappedCategoryId ? d : { ...d, approved: nextVal }))
    );
  };

  const approvedNewCount = decisions.filter((d) => !d.mappedCategoryId && d.approved).length;
  const mappedCount = decisions.filter((d) => Boolean(d.mappedCategoryId)).length;
  const skippedCount = decisions.filter((d) => !d.mappedCategoryId && !d.approved).length;

  return (
    <div
      className={`${adminTheme.modalBackdrop} z-[60]`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="approve-categories-title"
    >
      <div className={`${adminTheme.modalPanel} max-w-3xl`}>
        <div className={adminTheme.modalHeader}>
          <div className="flex items-center gap-2.5">
            <FolderPlus className="h-5 w-5 text-[#F97316]" />
            <h2 id="approve-categories-title" className="text-[16px] font-semibold">
              {lang === "mr" ? "नवीन श्रेण्या आढळल्या" : "New Categories Detected"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancelImport}
            disabled={processing}
            aria-label="Cancel Import"
            className="cursor-pointer rounded-[6px] p-1 text-[#94A3B8] transition hover:bg-[#1E293B] hover:text-[#F8FAFC] disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <div className={`${adminTheme.alertInfo} flex items-start gap-2.5`}>
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F97316]" />
            <div className="text-[13px]">
              <p className="font-semibold">
                {missingCategories.length} missing category name(s) found in your import file.
              </p>
              <p className="mt-0.5 text-[12px] text-[#475569] dark:text-[#CBD5E1]">
                Approve categories to create them automatically, or map them to an existing category. Products belonging to unapproved categories will be skipped safely.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleSelectAll}
              disabled={processing || createCandidates.length === 0}
              className={adminTheme.compactButton}
            >
              <CheckSquare className="h-3.5 w-3.5 text-[#F97316]" />
              <span>{allApproved ? "Deselect All" : "Select All"}</span>
            </button>
            <div className="flex flex-wrap gap-2 text-[12px]">
              <span className={adminTheme.badgeSuccess}>{approvedNewCount} create new</span>
              {mappedCount > 0 ? (
                <span className={adminTheme.badgeAccent}>{mappedCount} mapped</span>
              ) : null}
              {skippedCount > 0 ? (
                <span className={adminTheme.badgeNeutral}>{skippedCount} unapproved (skip)</span>
              ) : null}
            </div>
          </div>

          <div className="overflow-x-auto rounded-[10px] border border-[#E2E8F0] dark:border-[#1E293B]">
            <table className="w-full min-w-[620px] text-left text-[12px]">
              <thead className="bg-[#0F172A] text-[#F8FAFC] dark:bg-[#090D16]">
                <tr>
                  <th className="w-10 px-3 py-2.5">Approve</th>
                  <th className="px-3 py-2.5">Detected Category</th>
                  <th className="px-3 py-2.5">Affected Products</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Action / Map to Existing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                {decisions.map((item, idx) => {
                  const meta = missingCategories[idx];
                  const isMapped = Boolean(item.mappedCategoryId);
                  return (
                    <tr key={item.normalizedKey} className={adminTheme.tableRow}>
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          disabled={processing || isMapped}
                          checked={isMapped ? true : item.approved}
                          aria-label={`Approve ${item.displayName}`}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setDecisions((prev) =>
                              prev.map((d) =>
                                d.normalizedKey === item.normalizedKey
                                  ? { ...d, approved: checked }
                                  : d
                              )
                            );
                          }}
                          className="cursor-pointer accent-[#F97316]"
                        />
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {item.displayName}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-[#475569] dark:text-[#CBD5E1]">
                        {meta?.affectedRowCount ?? 0} product(s)
                      </td>
                      <td className="px-3 py-2.5">
                        {isMapped ? (
                          <span className={adminTheme.badgeAccent}>Mapped to Existing</span>
                        ) : item.approved ? (
                          <span className={adminTheme.badgeSuccess}>New Category</span>
                        ) : (
                          <span className={adminTheme.badgeNeutral}>Skipped</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          disabled={processing}
                          value={item.mappedCategoryId}
                          aria-label={`Mapping for ${item.displayName}`}
                          onChange={(e) => {
                            const mappedId = e.target.value;
                            setDecisions((prev) =>
                              prev.map((d) =>
                                d.normalizedKey === item.normalizedKey
                                  ? {
                                      ...d,
                                      mappedCategoryId: mappedId,
                                      approved: mappedId ? true : d.approved,
                                    }
                                  : d
                              )
                            );
                          }}
                          className="w-full rounded-[6px] border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1.5 text-[12px] text-[#0F172A] focus:border-[#F97316] focus:outline-none dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
                        >
                          <option value="">Create as new category</option>
                          {existingCategories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              Map to: {cat.title}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className={adminTheme.modalFooter}>
          <button
            type="button"
            onClick={onCancelImport}
            disabled={processing}
            className={adminTheme.secondaryButton}
          >
            {lang === "mr" ? "आयात रद्द करा" : "Cancel Import"}
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={() => onApproveAndContinue(decisions)}
            className={adminTheme.primaryButton}
          >
            {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>
              {processing
                ? "Creating Categories & Importing..."
                : lang === "mr"
                  ? "मंजूर करा आणि सुरू ठेवा"
                  : "Approve & Continue"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
