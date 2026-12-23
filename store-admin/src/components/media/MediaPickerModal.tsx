"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Image as ImageIcon,
  Loader2,
  Search,
  Upload,
  X,
} from "lucide-react";
import type { MediaFilesListResponse } from "@shared/media/contracts";
import type { MediaFileRecord } from "@shared/media/types";
import { adminApiFetch, resolveApiUrl } from "@/components/clientApi";
import type { DashboardLang } from "@/components/dashboard/types";
import { formatStorageBytes } from "@/components/dashboard/types";
import { adminTheme } from "@/components/ui/admin-theme";

export interface SelectedMediaAsset {
  id: string;
  r2Key: string;
  url: string;
  displayName: string;
}

interface MediaPickerModalProps {
  open: boolean;
  lang: DashboardLang;
  title?: string;
  uploadFolder: "products" | "categories" | "branding" | "website";
  uploadSubFolder?: string;
  ownerId?: string;
  colorId?: string;
  multiple?: boolean;
  onSelect: (items: SelectedMediaAsset[]) => void;
  onClose: () => void;
}

function resolvePublicPreviewSrc(item: MediaFileRecord): string {
  if (item.publicUrl) return resolveApiUrl(item.publicUrl);
  return resolveApiUrl(`/api/media/object?key=${encodeURIComponent(item.r2Key)}`);
}

export function MediaPickerModal({
  open,
  lang,
  title,
  uploadFolder,
  uploadSubFolder,
  ownerId,
  colorId,
  multiple = false,
  onSelect,
  onClose,
}: MediaPickerModalProps) {
  const [items, setItems] = useState<MediaFileRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [folderFilter, setFolderFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const loadFiles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        visibility: "public",
        fileType: "image",
        pageSize: "36",
      });
      if (folderFilter !== "all") qs.set("folder", folderFilter);
      if (search.trim()) qs.set("q", search.trim());
      const res = await adminApiFetch<MediaFilesListResponse & { error?: string }>(
        `/api/store-admin/media/files?${qs.toString()}`
      );
      if (!res.ok) {
        setError(res.data.error ?? "Failed to load media library.");
        return;
      }
      setItems(Array.isArray(res.data.items) ? res.data.items : []);
    } finally {
      setLoading(false);
    }
  }, [folderFilter, search]);

  useEffect(() => {
    if (!open) return;
    setSelectedIds(new Set());
    void loadFiles();
  }, [open, loadFiles]);

  if (!open) return null;

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    setError(null);
    try {
      const grantRes = await adminApiFetch<{
        uploadUrl?: string;
        r2Key?: string;
        publicUrl?: string | null;
        ledgerId?: string;
        error?: string;
      }>("/api/store-admin/media/upload-url", {
        method: "POST",
        body: JSON.stringify({
          folder: uploadFolder,
          subFolder: uploadSubFolder,
          ownerId,
          colorId,
          contentType: file.type,
          sizeBytes: file.size,
          originalFilename: file.name,
          displayName: file.name,
          visibility: "public",
        }),
      });
      if (!grantRes.ok || !grantRes.data.uploadUrl) {
        setError(grantRes.data.error ?? "Could not authorize media upload.");
        return;
      }

      const buf = await file.arrayBuffer();
      const putRes = await adminApiFetch<{
        ok?: boolean;
        file?: MediaFileRecord | null;
        r2Key?: string;
        publicUrl?: string | null;
        error?: string;
      }>(grantRes.data.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: buf,
      });
      if (!putRes.ok) {
        setError(putRes.data.error ?? "Upload failed.");
        return;
      }

      await loadFiles();
      if (putRes.data.file) {
        const uploaded = putRes.data.file;
        setSelectedIds((prev) => {
          const next = new Set(multiple ? prev : []);
          next.add(uploaded.id);
          return next;
        });
      }
    } finally {
      setUploading(false);
    }
  };

  const toggleSelect = (item: MediaFileRecord) => {
    if (!multiple) {
      onSelect([
        {
          id: item.id,
          r2Key: item.r2Key,
          url: item.publicUrl || `/api/public/media?key=${encodeURIComponent(item.r2Key)}`,
          displayName: item.displayName,
        },
      ]);
      onClose();
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  };

  const handleConfirmMultiple = () => {
    const picked = items
      .filter((it) => selectedIds.has(it.id))
      .map((it) => ({
        id: it.id,
        r2Key: it.r2Key,
        url: it.publicUrl || `/api/public/media?key=${encodeURIComponent(it.r2Key)}`,
        displayName: it.displayName,
      }));
    onSelect(picked);
    onClose();
  };

  return (
    <div className={adminTheme.modalBackdrop} role="dialog" aria-modal="true">
      <div className={`${adminTheme.modalPanel} max-w-4xl`}>
        <div className={adminTheme.modalHeader}>
          <div className="flex items-center gap-2.5">
            <ImageIcon className="h-5 w-5 text-[#F97316]" />
            <h3 className="text-[16px] font-semibold">
              {title ?? (lang === "mr" ? "मीडिया लायब्ररीमधून निवडा" : "Select from Media Library")}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer rounded-[6px] p-1 text-[#94A3B8] hover:bg-[#1E293B] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {error ? <div className={adminTheme.alertError}>{error}</div> : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={lang === "mr" ? "फाइल शोधा..." : "Search public images..."}
                  className={`${adminTheme.input} pl-9`}
                />
              </div>
              <select
                value={folderFilter}
                onChange={(e) => setFolderFilter(e.target.value)}
                className={`${adminTheme.input} w-auto min-w-[140px]`}
              >
                <option value="all">{lang === "mr" ? "सर्व फोल्डर्स" : "All Public Folders"}</option>
                <option value="products">Products</option>
                <option value="categories">Categories</option>
                <option value="branding">Branding</option>
                <option value="website">Website</option>
                <option value="library">Media Library</option>
              </select>
            </div>

            <label className={`${adminTheme.primaryButton} cursor-pointer`}>
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              <span>{lang === "mr" ? "नवीन अपलोड करा" : "Upload New"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif,image/x-icon"
                className="hidden"
                disabled={uploading}
                onChange={handleUploadFiles}
              />
            </label>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12 text-[#64748B]">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#F97316]" />
              {lang === "mr" ? "मीडिया लोड होत आहे..." : "Loading media library..."}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-[10px] border border-dashed border-[#CBD5E1] py-12 text-center text-[13px] text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
              {lang === "mr"
                ? "सार्वजनिक इमेजेस आढळल्या नाहीत. नवीन इमेज अपलोड करा."
                : "No public images found. Upload a new image to get started."}
            </div>
          ) : (
            <div className="grid max-h-[380px] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
              {items.map((item) => {
                const isSelected = selectedIds.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleSelect(item)}
                    className={`group relative flex flex-col overflow-hidden rounded-[8px] border text-left transition ${
                      isSelected
                        ? "border-[#F97316] ring-2 ring-[#F97316]/30"
                        : "border-[#E2E8F0] hover:border-[#F97316] dark:border-[#1E293B]"
                    }`}
                  >
                    <div className="relative aspect-square w-full bg-[#F8FAFC] dark:bg-[#0B1120]">
                      <img
                        src={resolvePublicPreviewSrc(item)}
                        alt={item.displayName}
                        className="h-full w-full object-cover"
                      />
                      {isSelected ? (
                        <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#F97316] text-white">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      ) : null}
                    </div>
                    <div className="p-2">
                      <p className="truncate text-[12px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                        {item.displayName}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {item.logicalFolder} · {formatStorageBytes(item.actualBytes)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {multiple ? (
            <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
              <span className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                {selectedIds.size} {lang === "mr" ? "निवडलेल्या" : "selected"}
              </span>
              <div className="flex gap-2">
                <button type="button" onClick={onClose} className={adminTheme.secondaryButton}>
                  {lang === "mr" ? "रद्द करा" : "Cancel"}
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={handleConfirmMultiple}
                  className={adminTheme.primaryButton}
                >
                  {lang === "mr" ? "निवडलेल्या जोडा" : "Use Selected"}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
