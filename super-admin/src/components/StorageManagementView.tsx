"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  HardDrive,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import type {
  SuperAdminStorageListResponse,
  SuperAdminTenantStorageSummary,
} from "@shared/media/contracts";
import { adminApiFetch } from "@/components/shared/store-admin/clientApi";

const cardCls =
  "rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]";
const btnSecondaryCls =
  "inline-flex cursor-pointer items-center gap-2 rounded-[8px] border border-[#E2E8F0] bg-white px-3.5 py-2 text-[13px] font-medium text-[#0F172A] transition hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]";
const compactBtnCls =
  "inline-flex cursor-pointer items-center gap-1 rounded-[6px] border border-[#E2E8F0] bg-white px-2.5 py-1 text-[12px] font-medium text-[#0F172A] transition hover:bg-[#F8FAFC] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]";
const inputCls =
  "w-full rounded-[8px] border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] text-[#0F172A] outline-none focus:border-[#F97316] dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC]";

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${bytes} B`;
}

export function StorageManagementView() {
  const [data, setData] = useState<SuperAdminStorageListResponse | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reconcilingTenantId, setReconcilingTenantId] = useState<string | null>(null);
  const [reconcileNotice, setReconcileNotice] = useState<string | null>(null);

  const loadStorage = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "20",
      });
      if (search.trim()) qs.set("q", search.trim());
      const res = await adminApiFetch<SuperAdminStorageListResponse & { error?: string }>(
        `/api/super-admin/storage?${qs.toString()}`
      );
      if (!res.ok) {
        setError(res.data.error ?? "Failed to load storage overview.");
        return;
      }
      setData(res.data);
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    void loadStorage();
  }, [loadStorage]);

  const handleReconcile = async (tenant: SuperAdminTenantStorageSummary, dryRun: boolean) => {
    setReconcilingTenantId(tenant.tenantId);
    setReconcileNotice(null);
    setError(null);
    try {
      const res = await adminApiFetch<{
        ok?: boolean;
        error?: string;
        report?: {
          r2ObjectCount?: number;
          backfilledKeys?: string[];
          expiredReservationsCleaned?: string[];
        };
      }>("/api/super-admin/media/reconcile", {
        method: "POST",
        body: JSON.stringify({ tenantId: tenant.tenantId, dryRun }),
      });
      if (!res.ok) {
        setError(res.data.error ?? "Storage reconciliation failed.");
        return;
      }
      const rep = res.data.report;
      setReconcileNotice(
        `${tenant.businessName} (${dryRun ? "Dry-Run" : "Reconciled"}): ${
          rep?.r2ObjectCount ?? 0
        } R2 object(s), ${rep?.backfilledKeys?.length ?? 0} backfilled, ${
          rep?.expiredReservationsCleaned?.length ?? 0
        } expired reservation(s).`
      );
      if (!dryRun) {
        await loadStorage();
      }
    } finally {
      setReconcilingTenantId(null);
    }
  };

  return (
    <div className="space-y-6">
      {error ? (
        <div className="rounded-[10px] border border-red-500/40 bg-red-50 px-4 py-3 text-[13px] text-red-800 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      ) : null}
      {reconcileNotice ? (
        <div className="rounded-[10px] border border-emerald-500/40 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
          {reconcileNotice}
        </div>
      ) : null}

      {/* Platform Totals */}
      {data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className={cardCls}>
            <p className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              Total Platform Storage Used
            </p>
            <p className="mt-1 text-[22px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {formatBytes(data.totals.totalUsedBytes)}
            </p>
            <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Public: {formatBytes(data.totals.totalPublicBytes)} · Private:{" "}
              {formatBytes(data.totals.totalPrivateBytes)}
            </p>
          </div>

          <div className={cardCls}>
            <p className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              Active Ledger Files
            </p>
            <p className="mt-1 text-[22px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {data.totals.totalFiles}
            </p>
            <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Across {data.totals.totalTenants} tenant(s)
            </p>
          </div>

          <div className={cardCls}>
            <p className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              Pending Uploads &amp; Reservations
            </p>
            <p className="mt-1 text-[22px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {data.totals.totalPendingUploads}
            </p>
            <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Reserved: {formatBytes(data.totals.totalReservedBytes)}
            </p>
          </div>

          <div className={cardCls}>
            <p className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              Quota Warnings
            </p>
            <p className="mt-1 text-[22px] font-bold text-[#F97316]">
              {data.totals.tenantsNearLimit + data.totals.tenantsOverQuota}
            </p>
            <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Near limit: {data.totals.tenantsNearLimit} · Over quota:{" "}
              {data.totals.tenantsOverQuota}
            </p>
          </div>
        </div>
      ) : null}

      {/* Tenant-wise Storage Table */}
      <div className={`${cardCls} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-5 w-5 text-[#F97316]" />
            <div>
              <h2 className="text-[16px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Tenant Storage Management
              </h2>
              <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                Metadata and quota utilization across public and private R2 buckets
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative min-w-[220px]">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search tenant..."
                className={`${inputCls} pl-9`}
              />
            </div>
            <button
              type="button"
              onClick={() => void loadStorage()}
              className={btnSecondaryCls}
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-[#64748B]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#F97316]" />
            Loading storage metrics...
          </div>
        ) : !data || data.items.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-[#64748B]">No tenants found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2.5 pr-3">Client</th>
                  <th className="py-2.5 pr-3">Plan</th>
                  <th className="py-2.5 pr-3">Files</th>
                  <th className="py-2.5 pr-3">Public / Private</th>
                  <th className="py-2.5 pr-3">Quota Usage</th>
                  <th className="py-2.5 text-right">Reconciliation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                {data.items.map((t) => (
                  <tr key={t.tenantId}>
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {t.businessName}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {t.slug} ({t.tenantId})
                      </div>
                    </td>
                    <td className="py-3 pr-3">{t.packageName}</td>
                    <td className="py-3 pr-3">{t.fileCount}</td>
                    <td className="py-3 pr-3 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                      {formatBytes(t.publicBytes)} / {formatBytes(t.privateBytes)}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2">
                        <span>
                          {formatBytes(t.usedBytes)} / {formatBytes(t.limitBytes)} ({t.percentage}%)
                        </span>
                        {t.nearLimit || t.overQuota || t.limitReached ? (
                          <AlertTriangle className="h-4 w-4 text-[#F97316]" />
                        ) : null}
                      </div>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          disabled={reconcilingTenantId === t.tenantId}
                          onClick={() => void handleReconcile(t, true)}
                          className={compactBtnCls}
                        >
                          Dry-Run
                        </button>
                        <button
                          type="button"
                          disabled={reconcilingTenantId === t.tenantId}
                          onClick={() => void handleReconcile(t, false)}
                          className={compactBtnCls}
                        >
                          Reconcile
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-[12px] dark:border-[#1E293B]">
            <span>
              Page {data.page} of {data.totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className={compactBtnCls}
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                className={compactBtnCls}
              >
                Next
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
