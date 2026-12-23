"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Folder,
  Grid,
  HardDrive,
  Info,
  List,
  Loader2,
  Lock,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  X,
} from "lucide-react";
import type {
  MediaCleanupResponse,
  MediaFileDetailResponse,
  MediaFilesListResponse,
  MediaFoldersResponse,
} from "@shared/media/contracts";
import type { MediaEntityReferenceRecord, MediaFileRecord } from "@shared/media/types";
import { adminApiFetch, resolveApiUrl } from "@/components/clientApi";
import { formatStorageBytes, type DashboardLang } from "@/components/dashboard/types";
import { adminTheme } from "@/components/ui/admin-theme";

interface MediaManagerViewProps {
  lang: DashboardLang;
  tenantSlug: string;
  onStatusNotice: (message: string) => void;
  onRefreshContext?: () => Promise<void>;
}

export function MediaManagerView({
  lang,
  onStatusNotice,
  onRefreshContext,
}: MediaManagerViewProps) {
  const [foldersData, setFoldersData] = useState<MediaFoldersResponse | null>(null);
  const [filesData, setFilesData] = useState<MediaFilesListResponse | null>(null);
  const [activeFolder, setActiveFolder] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [search, setSearch] = useState("");
  const [fileType, setFileType] = useState<string>("all");
  const [visibility, setVisibility] = useState<string>("all");
  const [sort, setSort] = useState<string>("newest");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [detailModal, setDetailModal] = useState<{
    item: MediaFileRecord;
    references: MediaEntityReferenceRecord[];
  } | null>(null);
  const [renameTarget, setRenameTarget] = useState<MediaFileRecord | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<MediaFileRecord | null>(null);
  const [deleteDeps, setDeleteDeps] = useState<MediaEntityReferenceRecord[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [previewItem, setPreviewItem] = useState<MediaFileRecord | null>(null);
  const [cleanupPreview, setCleanupPreview] = useState<MediaCleanupResponse | null>(null);

  const loadFolders = useCallback(async () => {
    const res = await adminApiFetch<MediaFoldersResponse & { error?: string }>(
      "/api/store-admin/media/folders"
    );
    if (res.ok) {
      setFoldersData(res.data);
    }
  }, []);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "24",
        sort,
      });
      if (activeFolder !== "all") qs.set("folder", activeFolder);
      if (search.trim()) qs.set("q", search.trim());
      if (fileType !== "all") qs.set("fileType", fileType);
      if (visibility !== "all") qs.set("visibility", visibility);

      const res = await adminApiFetch<MediaFilesListResponse & { error?: string }>(
        `/api/store-admin/media/files?${qs.toString()}`
      );
      if (!res.ok) {
        setError(res.data.error ?? "Failed to load media files.");
        return;
      }
      setFilesData(res.data);
    } finally {
      setLoading(false);
    }
  }, [activeFolder, fileType, page, search, sort, visibility]);

  useEffect(() => {
    void loadFolders();
  }, [loadFolders]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  const currentFolderDef = foldersData?.folders.find((f) => f.key === activeFolder) ?? null;
  const uploadTargetFolder =
    activeFolder !== "all" ? activeFolder : "library";

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    setError(null);
    try {
      const grantRes = await adminApiFetch<{
        uploadUrl?: string;
        error?: string;
      }>("/api/store-admin/media/upload-url", {
        method: "POST",
        body: JSON.stringify({
          folder: uploadTargetFolder,
          contentType: file.type || "application/octet-stream",
          sizeBytes: file.size,
          originalFilename: file.name,
          displayName: file.name,
        }),
      });
      if (!grantRes.ok || !grantRes.data.uploadUrl) {
        setError(grantRes.data.error ?? "Upload authorization failed.");
        return;
      }

      const buf = await file.arrayBuffer();
      const putRes = await adminApiFetch<{ ok?: boolean; error?: string }>(
        grantRes.data.uploadUrl,
        {
          method: "PUT",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: buf,
        }
      );
      if (!putRes.ok) {
        setError(putRes.data.error ?? "Upload failed.");
        return;
      }

      onStatusNotice(
        lang === "mr" ? "फाइल यशस्वीरित्या अपलोड झाली." : "File uploaded successfully."
      );
      await Promise.all([loadFolders(), loadFiles(), onRefreshContext?.()]);
    } finally {
      setUploading(false);
    }
  };

  const openDetail = async (item: MediaFileRecord) => {
    const res = await adminApiFetch<MediaFileDetailResponse & { error?: string }>(
      `/api/store-admin/media/files/${encodeURIComponent(item.id)}`
    );
    if (res.ok) {
      setDetailModal(res.data);
    } else {
      setError(res.data.error ?? "Could not load file details.");
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameValue.trim()) return;
    const res = await adminApiFetch<{ ok?: boolean; error?: string }>(
      `/api/store-admin/media/files/${encodeURIComponent(renameTarget.id)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ displayName: renameValue.trim() }),
      }
    );
    if (!res.ok) {
      setError(res.data.error ?? "Failed to rename file.");
      return;
    }
    setRenameTarget(null);
    onStatusNotice(lang === "mr" ? "फाइलचे नाव बदलले." : "File display name updated.");
    await loadFiles();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteDeps([]);
    try {
      const res = await adminApiFetch<{
        ok?: boolean;
        error?: string;
        references?: MediaEntityReferenceRecord[];
      }>(`/api/store-admin/media/files/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        if (Array.isArray(res.data.references) && res.data.references.length > 0) {
          setDeleteDeps(res.data.references);
        } else {
          setError(res.data.error ?? "Delete failed.");
          setDeleteTarget(null);
        }
        return;
      }
      setDeleteTarget(null);
      onStatusNotice(lang === "mr" ? "फाइल सुरक्षितपणे हटवली." : "File deleted successfully.");
      await Promise.all([loadFolders(), loadFiles(), onRefreshContext?.()]);
    } finally {
      setDeleting(false);
    }
  };

  const handleCleanup = async (dryRun: boolean) => {
    const res = await adminApiFetch<MediaCleanupResponse & { error?: string }>(
      "/api/store-admin/media/cleanup",
      {
        method: "POST",
        body: JSON.stringify({ dryRun, olderThanHours: 24 }),
      }
    );
    if (!res.ok) {
      setError(res.data.error ?? "Cleanup check failed.");
      return;
    }
    setCleanupPreview(res.data);
    if (!dryRun) {
      onStatusNotice(
        `Cleaned ${res.data.temporaryFilesDeleted} temporary file(s) and reclaimed ${formatStorageBytes(
          res.data.reclaimedBytes
        )}.`
      );
      await Promise.all([loadFolders(), loadFiles(), onRefreshContext?.()]);
    }
  };

  const handleCopyPublicUrl = async (item: MediaFileRecord) => {
    if (!item.publicUrl) return;
    const full = resolveApiUrl(item.publicUrl);
    await navigator.clipboard?.writeText(full).catch(() => undefined);
    onStatusNotice(lang === "mr" ? "पब्लिक URL कॉपी केला." : "Authorized public URL copied.");
  };

  const storage = filesData?.storage ?? foldersData?.storage;

  return (
    <div className="space-y-6">
      {/* Storage Overview Card */}
      {storage ? (
        <div className={adminTheme.cardPadded}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-[#FFF7ED] text-[#F97316] dark:bg-[#F97316]/15">
                <HardDrive className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-[16px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {lang === "mr" ? "स्टोरेज आणि मीडिया व्यवस्थापक" : "Storage & Media Overview"}
                </h2>
                <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                  {formatStorageBytes(storage.effectiveUsedBytes)} /{" "}
                  {formatStorageBytes(storage.limitBytes)} ({storage.percentage}%) ·{" "}
                  {storage.fileCount ?? 0} {lang === "mr" ? "फाइल्स" : "files"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[12px] dark:border-[#1E293B] dark:bg-[#0B1120]">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Public: </span>
                <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                  {formatStorageBytes(storage.publicBytes ?? storage.usedBytes)}
                </strong>
              </div>
              <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[12px] dark:border-[#1E293B] dark:bg-[#0B1120]">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Private: </span>
                <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                  {formatStorageBytes(storage.privateBytes ?? 0)}
                </strong>
              </div>
              <button
                type="button"
                onClick={() => void handleCleanup(true)}
                className={adminTheme.secondaryButton}
              >
                <Sparkles className="h-4 w-4 text-[#F97316]" />
                <span>{lang === "mr" ? "तात्पुरत्या फाइल्स तपासा" : "Cleanup Check"}</span>
              </button>
            </div>
          </div>

          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
            <div
              className={`h-full transition-all ${
                storage.overQuota || storage.limitReached
                  ? "bg-red-500"
                  : storage.nearLimit
                    ? "bg-[#F97316]"
                    : "bg-[#0F172A] dark:bg-[#F97316]"
              }`}
              style={{ width: `${Math.min(100, storage.percentage)}%` }}
            />
          </div>

          {storage.nearLimit || storage.limitReached || storage.overQuota ? (
            <div className="mt-3 flex items-center gap-2 rounded-[8px] border border-[#F97316]/40 bg-[#FFF7ED] px-3 py-2 text-[12px] text-[#9A3412] dark:bg-[#F97316]/10 dark:text-[#FDBA74]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {storage.overQuota || storage.limitReached
                  ? lang === "mr"
                    ? "तुमची स्टोरेज मर्यादा पूर्ण झाली आहे. नवीन फाइल अपलोड करण्यासाठी जुन्या अनलिंक्ड फाइल्स हटवा किंवा प्लॅन अपग्रेड करा."
                    : "Storage quota reached. Remove unreferenced files or upgrade your plan."
                  : lang === "mr"
                    ? "तुम्ही 80% पेक्षा जास्त स्टोरेज वापरले आहे."
                    : "You have used over 80% of your plan storage quota."}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {cleanupPreview ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-[13px] dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div>
            <strong>Temporary Cleanup ({cleanupPreview.dryRun ? "Dry-Run" : "Executed"}):</strong>{" "}
            {cleanupPreview.temporaryFilesFound} temporary file(s) eligible (
            {formatStorageBytes(cleanupPreview.reclaimedBytes)}).
          </div>
          <div className="flex gap-2">
            {cleanupPreview.dryRun && cleanupPreview.temporaryFilesFound > 0 ? (
              <button
                type="button"
                onClick={() => void handleCleanup(false)}
                className={adminTheme.primaryButton}
              >
                Clean Temporary Files
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setCleanupPreview(null)}
              className={adminTheme.secondaryButton}
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {error ? <div className={adminTheme.alertError}>{error}</div> : null}

      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        {/* Folder Navigation */}
        <aside className={`${adminTheme.card} h-fit p-3`}>
          <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            {lang === "mr" ? "फोल्डर्स" : "Folders"}
          </p>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setActiveFolder("all");
                setPage(1);
              }}
              className={`flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-[13px] font-medium transition ${
                activeFolder === "all"
                  ? "bg-[#0F172A] text-white dark:bg-[#F97316]"
                  : "text-[#334155] hover:bg-[#F1F5F9] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
              }`}
            >
              <span className="flex items-center gap-2">
                <Folder className="h-4 w-4" />
                {lang === "mr" ? "सर्व फाइल्स" : "All Files"}
              </span>
              <span className="text-[11px] opacity-80">{storage?.fileCount ?? 0}</span>
            </button>

            {foldersData?.folders.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  setActiveFolder(f.key);
                  setPage(1);
                }}
                className={`flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-[13px] font-medium transition ${
                  activeFolder === f.key
                    ? "bg-[#0F172A] text-white dark:bg-[#F97316]"
                    : "text-[#334155] hover:bg-[#F1F5F9] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2 truncate">
                  {f.bucketId === "private" ? (
                    <Lock className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  )}
                  <span className="truncate">{lang === "mr" ? f.labelMr : f.label}</span>
                </span>
                <span className="ml-2 shrink-0 text-[11px] opacity-80">{f.fileCount}</span>
              </button>
            ))}
          </div>
        </aside>

        {/* File Browser */}
        <div className={`${adminTheme.cardPadded} space-y-4`}>
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#64748B] dark:text-[#94A3B8]">
              <span>Media &amp; Files</span>
              <span>/</span>
              <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                {currentFolderDef
                  ? lang === "mr"
                    ? currentFolderDef.labelMr
                    : currentFolderDef.label
                  : lang === "mr"
                    ? "सर्व फाइल्स"
                    : "All Files"}
              </strong>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-[8px] border border-[#E2E8F0] p-0.5 dark:border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  className={`rounded-[6px] p-1.5 ${
                    viewMode === "grid"
                      ? "bg-[#0F172A] text-white dark:bg-[#F97316]"
                      : "text-[#64748B]"
                  }`}
                  aria-label="Grid view"
                >
                  <Grid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={`rounded-[6px] p-1.5 ${
                    viewMode === "list"
                      ? "bg-[#0F172A] text-white dark:bg-[#F97316]"
                      : "text-[#64748B]"
                  }`}
                  aria-label="List view"
                >
                  <List className="h-4 w-4" />
                </button>
              </div>

              <label className={`${adminTheme.primaryButton} cursor-pointer`}>
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                <span>{lang === "mr" ? "फाइल अपलोड" : "Upload File"}</span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.avif,.ico,.pdf,.csv,.xlsx"
                  className="hidden"
                  disabled={uploading}
                  onChange={handleUpload}
                />
              </label>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={lang === "mr" ? "फाइल नाव किंवा की शोधा..." : "Search files..."}
                className={`${adminTheme.input} pl-9`}
              />
            </div>

            <select
              value={fileType}
              onChange={(e) => {
                setFileType(e.target.value);
                setPage(1);
              }}
              className={adminTheme.input}
            >
              <option value="all">{lang === "mr" ? "सर्व प्रकार" : "All Types"}</option>
              <option value="image">Images</option>
              <option value="document">PDF Documents</option>
              <option value="spreadsheet">CSV / XLSX</option>
            </select>

            <div className="flex gap-2">
              <select
                value={visibility}
                onChange={(e) => {
                  setVisibility(e.target.value);
                  setPage(1);
                }}
                className={adminTheme.input}
              >
                <option value="all">{lang === "mr" ? "सर्व दृश्यता" : "All Visibility"}</option>
                <option value="public">Public</option>
                <option value="private">Private</option>
              </select>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className={adminTheme.input}
              >
                <option value="newest">Newest</option>
                <option value="size_desc">Largest</option>
                <option value="name_asc">Name A-Z</option>
              </select>
            </div>
          </div>

          {/* Content */}
          {loading ? (
            <div className="flex items-center justify-center py-14 text-[#64748B]">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#F97316]" />
              {lang === "mr" ? "लोड होत आहे..." : "Loading files..."}
            </div>
          ) : !filesData || filesData.items.length === 0 ? (
            <div className="rounded-[10px] border border-dashed border-[#CBD5E1] py-14 text-center text-[13px] text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
              {lang === "mr"
                ? "या फोल्डरमध्ये कोणतीही फाइल आढळली नाही."
                : "No files found in this view."}
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filesData.items.map((item) => {
                const isImage = item.contentType.startsWith("image/");
                const isSheet =
                  item.contentType.includes("csv") || item.contentType.includes("spreadsheetml");
                return (
                  <div
                    key={item.id}
                    className="flex flex-col overflow-hidden rounded-[10px] border border-[#E2E8F0] bg-white dark:border-[#1E293B] dark:bg-[#0B1120]"
                  >
                    <div className="relative flex aspect-[4/3] items-center justify-center bg-[#F8FAFC] dark:bg-[#111827]">
                      {isImage ? (
                        <img
                          src={resolveApiUrl(`${item.downloadUrl}?inline=1`)}
                          alt={item.displayName}
                          className="h-full w-full object-cover"
                        />
                      ) : isSheet ? (
                        <FileSpreadsheet className="h-10 w-10 text-emerald-600" />
                      ) : (
                        <FileText className="h-10 w-10 text-[#F97316]" />
                      )}
                      <span
                        className={`absolute top-2 left-2 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          item.visibility === "private"
                            ? "bg-[#0F172A] text-white"
                            : "bg-emerald-600 text-white"
                        }`}
                      >
                        {item.visibility}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-3">
                      <div>
                        <p className="truncate text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          {item.displayName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {item.logicalFolder} · {formatStorageBytes(item.actualBytes)}
                        </p>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-[#E2E8F0] pt-2.5 dark:border-[#1E293B]">
                        {isImage ? (
                          <button
                            type="button"
                            onClick={() => setPreviewItem(item)}
                            title="Preview"
                            className={adminTheme.compactButton}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        <a
                          href={resolveApiUrl(item.downloadUrl)}
                          target="_blank"
                          rel="noreferrer"
                          title="Download"
                          className={adminTheme.compactButton}
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                        {item.publicUrl ? (
                          <button
                            type="button"
                            onClick={() => void handleCopyPublicUrl(item)}
                            title="Copy public URL"
                            className={adminTheme.compactButton}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            setRenameTarget(item);
                            setRenameValue(item.displayName);
                          }}
                          title="Rename"
                          className={adminTheme.compactButton}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void openDetail(item)}
                          title="Details"
                          className={adminTheme.compactButton}
                        >
                          <Info className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteDeps([]);
                            setDeleteTarget(item);
                          }}
                          title="Delete"
                          className={`${adminTheme.compactButton} text-red-600`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2.5 pr-3">File</th>
                    <th className="py-2.5 pr-3">Folder</th>
                    <th className="py-2.5 pr-3">Visibility</th>
                    <th className="py-2.5 pr-3">Size</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {filesData.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-3 font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                        {item.displayName}
                      </td>
                      <td className="py-2.5 pr-3 text-[#64748B] dark:text-[#94A3B8]">
                        {item.logicalFolder}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-medium dark:bg-[#1E293B]">
                          {item.visibility}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-[#64748B] dark:text-[#94A3B8]">
                        {formatStorageBytes(item.actualBytes)}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex gap-1.5">
                          <a
                            href={resolveApiUrl(item.downloadUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className={adminTheme.compactButton}
                          >
                            Download
                          </a>
                          <button
                            type="button"
                            onClick={() => void openDetail(item)}
                            className={adminTheme.compactButton}
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteDeps([]);
                              setDeleteTarget(item);
                            }}
                            className={`${adminTheme.compactButton} text-red-600`}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {filesData && filesData.totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-[12px] dark:border-[#1E293B]">
              <span className="text-[#64748B] dark:text-[#94A3B8]">
                Page {filesData.page} of {filesData.totalPages} ({filesData.total} files)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className={adminTheme.compactButton}
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= filesData.totalPages}
                  onClick={() => setPage((p) => Math.min(filesData.totalPages, p + 1))}
                  className={adminTheme.compactButton}
                >
                  Next
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Preview Modal */}
      {previewItem ? (
        <div className={adminTheme.modalBackdrop} role="dialog" aria-modal="true">
          <div className={`${adminTheme.modalPanel} max-w-2xl`}>
            <div className={adminTheme.modalHeader}>
              <h3 className="truncate text-[15px] font-semibold">{previewItem.displayName}</h3>
              <button type="button" onClick={() => setPreviewItem(null)} className="p-1 text-[#94A3B8]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex items-center justify-center bg-[#0B1120] p-4">
              <img
                src={resolveApiUrl(`${previewItem.downloadUrl}?inline=1`)}
                alt={previewItem.displayName}
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* Detail Modal */}
      {detailModal ? (
        <div className={adminTheme.modalBackdrop} role="dialog" aria-modal="true">
          <div className={`${adminTheme.modalPanel} max-w-lg`}>
            <div className={adminTheme.modalHeader}>
              <h3 className="text-[15px] font-semibold">File Metadata &amp; References</h3>
              <button type="button" onClick={() => setDetailModal(null)} className="p-1 text-[#94A3B8]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-[13px]">
              <div><strong>Display Name:</strong> {detailModal.item.displayName}</div>
              <div><strong>Original Filename:</strong> {detailModal.item.originalFilename}</div>
              <div><strong>Folder:</strong> {detailModal.item.logicalFolder} ({detailModal.item.visibility})</div>
              <div><strong>Size:</strong> {formatStorageBytes(detailModal.item.actualBytes)} ({detailModal.item.contentType})</div>
              <div className="break-all"><strong>Object Key:</strong> <code>{detailModal.item.r2Key}</code></div>
              {detailModal.item.checksumSha256 ? (
                <div className="break-all"><strong>SHA-256:</strong> <code>{detailModal.item.checksumSha256}</code></div>
              ) : null}
              <div className="border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]">
                <strong>Active References ({detailModal.references.length}):</strong>
                {detailModal.references.length === 0 ? (
                  <p className="mt-1 text-[#64748B]">No active references. Safe to delete.</p>
                ) : (
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-[#64748B]">
                    {detailModal.references.map((ref) => (
                      <li key={ref.id}>
                        {ref.context} ({ref.entityType}: {ref.entityId})
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Rename Modal */}
      {renameTarget ? (
        <div className={adminTheme.modalBackdrop} role="dialog" aria-modal="true">
          <div className={`${adminTheme.modalPanel} max-w-md`}>
            <div className={adminTheme.modalHeader}>
              <h3 className="text-[15px] font-semibold">Rename Display Name</h3>
              <button type="button" onClick={() => setRenameTarget(null)} className="p-1 text-[#94A3B8]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleRenameSubmit} className="space-y-4 p-5">
              <input
                type="text"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                required
                className={adminTheme.input}
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRenameTarget(null)} className={adminTheme.secondaryButton}>
                  Cancel
                </button>
                <button type="submit" className={adminTheme.primaryButton}>
                  Save Name
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Delete Confirmation / Dependency Block Modal */}
      {deleteTarget ? (
        <div className={adminTheme.modalBackdrop} role="dialog" aria-modal="true">
          <div className={`${adminTheme.modalPanel} max-w-md`}>
            <div className={adminTheme.modalHeader}>
              <h3 className="text-[15px] font-semibold">Confirm File Deletion</h3>
              <button type="button" onClick={() => setDeleteTarget(null)} className="p-1 text-[#94A3B8]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-5 text-[13px]">
              {deleteDeps.length > 0 ? (
                <div className={adminTheme.alertError}>
                  <p className="font-semibold">
                    Cannot delete because this file is still referenced:
                  </p>
                  <ul className="mt-1 list-disc pl-5">
                    {deleteDeps.map((d) => (
                      <li key={d.id}>{d.context}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p>
                  Permanently delete <strong>{deleteTarget.displayName}</strong>? This frees{" "}
                  {formatStorageBytes(deleteTarget.actualBytes)} of storage.
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setDeleteTarget(null)} className={adminTheme.secondaryButton}>
                  Close
                </button>
                {deleteDeps.length === 0 ? (
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleConfirmDelete()}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-[8px] bg-red-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    Delete File
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
