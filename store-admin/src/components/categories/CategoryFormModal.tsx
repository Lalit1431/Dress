"use client";

import React, { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, ImageOff, Loader2, Trash2, Upload, X } from "lucide-react";
import type { StorageResourceUsageContract } from "@shared/contracts/api";
import { adminApiFetch, uploadTenantMedia } from "@/components/clientApi";
import { MediaPickerModal } from "@/components/media/MediaPickerModal";
import { formatStorageBytes, type DashboardLang } from "@/components/dashboard/types";
import { resolveAdminImagePreviewUrl, type AdminCategoryItem } from "@/components/products/types";
import { adminTheme } from "@/components/ui/admin-theme";

interface CategoryFormModalProps {
  open: boolean;
  lang: DashboardLang;
  editingCategory: AdminCategoryItem | null;
  nextSortOrder?: number;
  initialTitle?: string;
  zIndexClass?: string;
  storageUsage?: StorageResourceUsageContract | null;
  onClose: () => void;
  onSaved: (message: string, savedCategory?: AdminCategoryItem) => Promise<void> | void;
}

function extractR2KeyFromMediaUrl(urlOrKey: string): string {
  const trimmed = urlOrKey.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("tenants/")) return trimmed;
  try {
    const parsed = new URL(trimmed, "https://placeholder.local");
    const key = parsed.searchParams.get("key")?.trim() ?? "";
    return key.startsWith("tenants/") ? key : "";
  } catch {
    return "";
  }
}

function isLegacyDemoCategoryPath(url: string): boolean {
  const trimmed = url.trim();
  return trimmed.startsWith("/images/categories/");
}

export function CategoryFormModal({
  open,
  lang,
  editingCategory,
  nextSortOrder = 1,
  initialTitle,
  zIndexClass = "z-50",
  storageUsage,
  onClose,
  onSaved,
}: CategoryFormModalProps) {
  const isEditing = Boolean(editingCategory);

  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [isActive, setIsActive] = useState(true);
  const [imageUrl, setImageUrl] = useState("");
  const [originalPersistedKey, setOriginalPersistedKey] = useState("");
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [brokenPreview, setBrokenPreview] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);

  const tempUploadedKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setUploadPct(null);
    setBrokenPreview(false);
    tempUploadedKeysRef.current.clear();

    if (editingCategory) {
      setTitle(editingCategory.title);
      setSubtitle(editingCategory.subtitle ?? "");
      setSortOrder(String(editingCategory.sortOrder ?? 0));
      setIsActive(editingCategory.isActive);
      const rawImg = editingCategory.imageUrl ?? "";
      const cleanImg = isLegacyDemoCategoryPath(rawImg) ? "" : rawImg;
      setImageUrl(cleanImg);
      setOriginalPersistedKey(extractR2KeyFromMediaUrl(cleanImg));
    } else {
      setTitle(initialTitle?.trim() ?? "");
      setSubtitle("");
      setSortOrder(String(Math.max(1, nextSortOrder)));
      setIsActive(true);
      setImageUrl("");
      setOriginalPersistedKey("");
    }
  }, [open, editingCategory, initialTitle, nextSortOrder]);

  if (!open) return null;

  const deleteTempKeyIfUnused = async (key: string) => {
    if (!key || !key.startsWith("tenants/")) return;
    await adminApiFetch(`/api/media/object?key=${encodeURIComponent(key)}`, {
      method: "DELETE",
    }).catch(() => undefined);
  };

  const handleClose = async () => {
    if (submitting || uploadPct !== null) return;
    const tempKeys = Array.from(tempUploadedKeysRef.current);
    tempUploadedKeysRef.current.clear();
    await Promise.all(tempKeys.map((k) => deleteTempKeyIfUnused(k)));
    onClose();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setFormError(null);
    setBrokenPreview(false);
    setUploadPct(5);

    const prevKey = extractR2KeyFromMediaUrl(imageUrl);
    const uploaded = await uploadTenantMedia("categories", file, (pct) => {
      setUploadPct(pct);
    });
    setUploadPct(null);

    if (!uploaded.ok || !uploaded.r2Key || !uploaded.publicUrl) {
      setFormError(uploaded.error ?? "Category image upload failed.");
      return;
    }

    tempUploadedKeysRef.current.add(uploaded.r2Key);
    if (prevKey && tempUploadedKeysRef.current.has(prevKey)) {
      tempUploadedKeysRef.current.delete(prevKey);
      void deleteTempKeyIfUnused(prevKey);
    }

    setImageUrl(uploaded.publicUrl);
  };

  const handleRemoveCurrentImage = async () => {
    const currentKey = extractR2KeyFromMediaUrl(imageUrl);
    setImageUrl("");
    setBrokenPreview(false);
    if (currentKey && tempUploadedKeysRef.current.has(currentKey)) {
      tempUploadedKeysRef.current.delete(currentKey);
      await deleteTempKeyIfUnused(currentKey);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = title.trim();
    const parsedSort = Number(sortOrder.trim() || "0");
    if (trimmedTitle.length < 2) {
      setFormError(
        lang === "mr"
          ? "श्रेणीचे नाव किमान २ अक्षरांचे असावे."
          : "Category title must be at least 2 characters."
      );
      return;
    }
    if (!Number.isInteger(parsedSort) || parsedSort < 0) {
      setFormError(
        lang === "mr"
          ? "क्रमवारी संख्या ० किंवा त्यापेक्षा मोठी पूर्ण संख्या असावी."
          : "Sort order must be a whole number (0 or greater)."
      );
      return;
    }

    const payload = {
      title: trimmedTitle,
      subtitle: subtitle.trim(),
      imageUrl: imageUrl.trim(),
      sortOrder: parsedSort,
      isActive,
    };

    setSubmitting(true);
    try {
      const res =
        isEditing && editingCategory
          ? await adminApiFetch<{ error?: string; category?: AdminCategoryItem }>(
              `/api/store-admin/categories/${editingCategory.id}`,
              {
                method: "PATCH",
                body: JSON.stringify(payload),
              }
            )
          : await adminApiFetch<{ error?: string; category?: AdminCategoryItem }>(
              "/api/store-admin/categories",
              {
                method: "POST",
                body: JSON.stringify(payload),
              }
            );

      if (!res.ok) {
        setFormError(res.data.error ?? "Failed to save category.");
        return;
      }

      // Saved successfully: keep active R2 key, clean up replaced original key if unreferenced elsewhere
      const savedKey = extractR2KeyFromMediaUrl(imageUrl);
      tempUploadedKeysRef.current.clear();
      if (isEditing && originalPersistedKey && originalPersistedKey !== savedKey) {
        await deleteTempKeyIfUnused(originalPersistedKey);
      }

      await onSaved(
        isEditing
          ? lang === "mr"
            ? `"${trimmedTitle}" श्रेणी अपडेट केली.`
            : `Category "${trimmedTitle}" updated.`
          : lang === "mr"
            ? `"${trimmedTitle}" श्रेणी तयार केली.`
            : `Category "${trimmedTitle}" created.`,
        res.data.category
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const currentKey = extractR2KeyFromMediaUrl(imageUrl);
  const previewSrc = imageUrl
    ? resolveAdminImagePreviewUrl({ r2Key: currentKey, url: imageUrl })
    : "";

  return (
    <div
      className={`${adminTheme.modalBackdrop} ${zIndexClass}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-modal-title"
    >
      <div className={`${adminTheme.modalPanel} max-w-xl`}>
        <div className={adminTheme.modalHeader}>
          <h2 id="category-modal-title" className="text-[16px] font-semibold">
            {isEditing
              ? lang === "mr"
                ? "श्रेणी संपादित करा"
                : "Edit Category"
              : lang === "mr"
                ? "नवीन श्रेणी जोडा"
                : "Add New Category"}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting || uploadPct !== null}
            aria-label="Close"
            className="cursor-pointer rounded-[6px] p-1 text-[#94A3B8] transition hover:bg-[#1E293B] hover:text-[#F8FAFC]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-6">
          {formError ? <div className={adminTheme.alertError}>{formError}</div> : null}

          <div className="grid gap-4 sm:grid-cols-12">
            <div className="sm:col-span-8">
              <label className={adminTheme.label}>
                {lang === "mr" ? "श्रेणीचे नाव" : "Category Title"}{" "}
                <span className="text-[#DC2626]">*</span>
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Bridal Collection"
                className={adminTheme.input}
              />
            </div>

            <div className="sm:col-span-4">
              <label className={adminTheme.label}>
                {lang === "mr" ? "क्रमवारी" : "Sort Order"}
              </label>
              <input
                type="number"
                min={0}
                step="1"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className={adminTheme.input}
              />
            </div>

            <div className="sm:col-span-12">
              <label className={adminTheme.label}>
                {lang === "mr" ? "उपशीर्षक / वर्णन" : "Subtitle / Description"}
              </label>
              <input
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Short editorial description shown on storefront category cards"
                className={adminTheme.input}
              />
            </div>
          </div>

          {/* Image Upload & Preview */}
          <section className="space-y-3">
            <h3 className={adminTheme.groupHeading}>
              {lang === "mr" ? "श्रेणी फोटो" : "Category Image"}
            </h3>

            {previewSrc ? (
              <div className={`${adminTheme.subSurface} flex flex-wrap items-center gap-4 p-3`}>
                <div className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#1E293B] dark:bg-[#0F172A]">
                  {!brokenPreview ? (
                    <img
                      src={previewSrc}
                      alt={title || "Category preview"}
                      onError={() => setBrokenPreview(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImageOff className="h-6 w-6 text-[#94A3B8]" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="truncate font-[family-name:var(--font-admin-mono)] text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {currentKey || imageUrl}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <label
                      className={`${adminTheme.compactButton} ${
                        storageUsage && (storageUsage.limitReached || !storageUsage.accountingComplete)
                          ? "pointer-events-none opacity-50"
                          : ""
                      }`}
                    >
                      <Upload className="h-3.5 w-3.5 text-[#F97316]" />
                      <span>{lang === "mr" ? "फोटो बदला" : "Replace Image"}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        disabled={
                          uploadPct !== null ||
                          submitting ||
                          Boolean(
                            storageUsage &&
                              (storageUsage.limitReached || !storageUsage.accountingComplete)
                          )
                        }
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={uploadPct !== null || submitting}
                      onClick={() => setMediaPickerOpen(true)}
                      className={adminTheme.compactButton}
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-[#F97316]" />
                      <span>{lang === "mr" ? "लायब्ररी" : "Media Library"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={uploadPct !== null || submitting}
                      onClick={handleRemoveCurrentImage}
                      className={adminTheme.dangerCompactButton}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{lang === "mr" ? "काढून टाका" : "Remove Image"}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : storageUsage && (storageUsage.limitReached || !storageUsage.accountingComplete) ? (
              <div className={adminTheme.alertError}>
                {!storageUsage.accountingComplete
                  ? "Media accounting reconciliation is pending. New image uploads are paused."
                  : `Storage limit reached (${formatStorageBytes(storageUsage.effectiveUsedBytes)} / ${formatStorageBytes(storageUsage.limitBytes)}). Remove unused media or upgrade your plan.`}
              </div>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <label className={`${adminTheme.dropzone} flex-1`}>
                <Upload className="h-5 w-5 text-[#F97316]" />
                <span className="text-[13px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                  {lang === "mr"
                    ? "श्रेणी फोटो अपलोड करा (JPEG, PNG, WebP, AVIF)"
                    : "Upload Category Image (JPEG, PNG, WebP, AVIF)"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  disabled={uploadPct !== null || submitting}
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                disabled={uploadPct !== null || submitting}
                onClick={() => setMediaPickerOpen(true)}
                className={`${adminTheme.secondaryButton} shrink-0 justify-center`}
              >
                <ImageIcon className="h-4 w-4 text-[#F97316]" />
                <span>{lang === "mr" ? "मीडिया लायब्ररीमधून निवडा" : "Media Library"}</span>
              </button>
            </div>
            )}

            {uploadPct !== null ? (
              <div className="space-y-1">
                <p className="text-[12px] font-medium text-[#F97316]">
                  {lang === "mr"
                    ? `फोटो अपलोड होत आहे... ${uploadPct}%`
                    : `Uploading category image... ${uploadPct}%`}
                </p>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                  <div
                    className="h-full bg-[#F97316] transition-all"
                    style={{ width: `${uploadPct}%` }}
                  />
                </div>
              </div>
            ) : null}
          </section>

          {/* Status */}
          <label
            className={`${adminTheme.subSurface} flex cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-[13px] text-[#0F172A] dark:text-[#F8FAFC]`}
          >
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="accent-[#F97316]"
            />
            <span>
              {lang === "mr"
                ? "सक्रिय (वेबसाइटवर दिसेल)"
                : "Active (visible on storefront)"}
            </span>
          </label>

          <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting || uploadPct !== null}
              className={adminTheme.secondaryButton}
            >
              {lang === "mr" ? "रद्द करा" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={submitting || uploadPct !== null}
              className={adminTheme.primaryButton}
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>
                {submitting
                  ? lang === "mr"
                    ? "जतन होत आहे..."
                    : "Saving..."
                  : isEditing
                    ? lang === "mr"
                      ? "बदल जतन करा"
                      : "Save Changes"
                    : lang === "mr"
                      ? "श्रेणी तयार करा"
                      : "Create Category"}
              </span>
            </button>
          </div>
        </form>
      </div>
      <MediaPickerModal
        open={mediaPickerOpen}
        lang={lang}
        uploadFolder="categories"
        ownerId={editingCategory?.id}
        onSelect={(picked) => {
          const first = picked[0];
          if (first) {
            setBrokenPreview(false);
            setImageUrl(first.url);
          }
        }}
        onClose={() => setMediaPickerOpen(false)}
      />
    </div>
  );
}
