"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Loader2,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type {
  SuperAdminExtensionRegistryItem,
  SuperAdminTenantExtensionItem,
} from "@shared/extensions/contracts";
import type { ExtensionLifecycleStatus } from "@shared/extensions/types";
import { adminApiFetch } from "@/components/shared/store-admin/clientApi";
import { StatusBadge } from "./ui/StatusBadge";

interface TenantSummary {
  id: string;
  businessName: string;
  slug: string;
  packageId: string;
  status: string;
}

interface ExtensionAuditItem {
  id: string;
  actorUserId: string | null;
  tenantId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  metadataJson: string;
  createdAt: string;
}

export function ExtensionsManagementView({
  onBanner,
}: {
  onBanner: (msg: string) => void;
}) {
  const [items, setItems] = useState<SuperAdminExtensionRegistryItem[]>([]);
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [auditItems, setAuditItems] = useState<ExtensionAuditItem[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const [assignTenantId, setAssignTenantId] = useState("");
  const [assignEnabled, setAssignEnabled] = useState(true);
  const [assignNotes, setAssignNotes] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [tenantDetailsMap, setTenantDetailsMap] = useState<
    Record<string, SuperAdminTenantExtensionItem | null>
  >({});

  const loadData = useCallback(async () => {
    setLoading(true);
    const [extRes, tenRes] = await Promise.all([
      adminApiFetch<{ items?: SuperAdminExtensionRegistryItem[]; error?: string }>(
        "/api/super-admin/extensions"
      ),
      adminApiFetch<{ items?: TenantSummary[]; error?: string }>("/api/super-admin/tenants"),
    ]);

    if (extRes.ok && Array.isArray(extRes.data.items)) {
      setItems(extRes.data.items);
      if (!selectedKey && extRes.data.items.length > 0) {
        setSelectedKey(extRes.data.items[0].manifest.key);
      }
    } else if (!extRes.ok) {
      onBanner(extRes.data.error ?? "Failed to load extensions registry.");
    }

    if (tenRes.ok && Array.isArray(tenRes.data.items)) {
      setTenants(tenRes.data.items);
      if (!assignTenantId && tenRes.data.items.length > 0) {
        setAssignTenantId(tenRes.data.items[0].id);
      }
    }
    setLoading(false);
  }, [assignTenantId, onBanner, selectedKey]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const loadAudit = useCallback(async (key: string) => {
    setAuditLoading(true);
    const res = await adminApiFetch<{ items?: ExtensionAuditItem[] }>(
      `/api/super-admin/extensions/${encodeURIComponent(key)}/audit`
    );
    if (res.ok && Array.isArray(res.data.items)) {
      setAuditItems(res.data.items);
    } else {
      setAuditItems([]);
    }
    setAuditLoading(false);
  }, []);

  useEffect(() => {
    if (selectedKey) {
      void loadAudit(selectedKey);
    }
  }, [selectedKey, loadAudit]);

  useEffect(() => {
    if (!assignTenantId || !selectedKey) return;
    void (async () => {
      const res = await adminApiFetch<{ items?: SuperAdminTenantExtensionItem[] }>(
        `/api/super-admin/tenants/${encodeURIComponent(assignTenantId)}/extensions`
      );
      if (res.ok && Array.isArray(res.data.items)) {
        const match = res.data.items.find((x) => x.key === selectedKey) ?? null;
        setTenantDetailsMap((prev) => ({
          ...prev,
          [`${assignTenantId}:${selectedKey}`]: match,
        }));
      }
    })();
  }, [assignTenantId, selectedKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== "all" && item.manifest.category !== categoryFilter) {
        return false;
      }
      if (statusFilter !== "all" && item.globalStatus !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = `${item.manifest.name} ${item.manifest.key} ${item.manifest.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, search, categoryFilter, statusFilter]);

  const selectedExtension = useMemo(
    () => items.find((i) => i.manifest.key === selectedKey) ?? filtered[0] ?? null,
    [items, filtered, selectedKey]
  );

  const handleToggleGlobalStatus = async (
    item: SuperAdminExtensionRegistryItem,
    nextStatus: ExtensionLifecycleStatus
  ) => {
    const verb = nextStatus === "disabled" ? "disable globally" : `set status to ${nextStatus}`;
    if (
      !window.confirm(
        `Confirm: ${verb} for "${item.manifest.name}" (${item.manifest.key})? Existing tenant data is always preserved.`
      )
    ) {
      return;
    }

    const res = await adminApiFetch<{ ok?: boolean; error?: string }>(
      `/api/super-admin/extensions/${encodeURIComponent(item.manifest.key)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ globalStatus: nextStatus }),
      }
    );
    if (!res.ok) {
      onBanner(res.data.error ?? "Failed to update extension status.");
      return;
    }
    onBanner(`Extension "${item.manifest.name}" updated to ${nextStatus}.`);
    await Promise.all([loadData(), loadAudit(item.manifest.key)]);
  };

  const handleAssignToTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExtension || !assignTenantId) return;
    setAssigning(true);
    const res = await adminApiFetch<{ ok?: boolean; error?: string }>(
      `/api/super-admin/tenants/${encodeURIComponent(assignTenantId)}/extensions/${encodeURIComponent(selectedExtension.manifest.key)}`,
      {
        method: "PUT",
        body: JSON.stringify({
          isEnabled: assignEnabled,
          notes: assignNotes.trim(),
        }),
      }
    );
    setAssigning(false);
    if (!res.ok) {
      onBanner(res.data.error ?? "Failed to assign extension.");
      return;
    }
    onBanner(
      `Updated "${selectedExtension.manifest.name}" assignment (${assignEnabled ? "Enabled" : "Disabled"}).`
    );
    setAssignNotes("");
    await Promise.all([loadData(), loadAudit(selectedExtension.manifest.key)]);
  };

  const selectedTenantStatus =
    assignTenantId && selectedExtension
      ? tenantDetailsMap[`${assignTenantId}:${selectedExtension.manifest.key}`] ?? null
      : null;

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm dark:border-[#1E3557] dark:bg-[#102544]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Puzzle className="h-5 w-5 text-[#FF7900]" />
              <h2 className="text-[18px] font-bold text-[#102544] dark:text-[#F8FAFC]">
                Extension Registry &amp; Modular Capabilities
              </h2>
            </div>
            <p className="mt-1 text-[13px] text-[#64748B] dark:text-[#94A3B8]">
              Trusted compile-time modules assigned per tenant without modifying package limits or running arbitrary code.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-[12px] font-medium text-[#102544] hover:bg-[#F1F5F9] dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search extensions..."
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-9 pr-3 text-[13px] text-[#102544] focus:border-[#FF7900] focus:outline-none dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] text-[#102544] focus:border-[#FF7900] focus:outline-none dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]"
          >
            <option value="all">All Categories</option>
            <option value="catalogue">Catalogue</option>
            <option value="operations">Operations</option>
            <option value="marketing">Marketing</option>
            <option value="compliance">Compliance</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] text-[#102544] focus:border-[#FF7900] focus:outline-none dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]"
          >
            <option value="all">All Global Statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
            <option value="deprecated">Deprecated</option>
          </select>
        </div>
      </section>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-[#64748B]">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading extension registry...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Registry List */}
          <div className="space-y-3 lg:col-span-7">
            {filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center text-[13px] text-[#64748B] dark:border-[#1E3557] dark:bg-[#102544]">
                No registered extensions match the selected filters.
              </div>
            ) : (
              filtered.map((item) => {
                const isSelected = selectedExtension?.manifest.key === item.manifest.key;
                return (
                  <div
                    key={item.manifest.key}
                    onClick={() => setSelectedKey(item.manifest.key)}
                    className={`cursor-pointer rounded-xl border p-5 transition-colors ${
                      isSelected
                        ? "border-[#FF7900] bg-white shadow-sm dark:bg-[#102544]"
                        : "border-[#E2E8F0] bg-white hover:border-[#94A3B8] dark:border-[#1E3557] dark:bg-[#102544]"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[15px] font-bold text-[#102544] dark:text-[#F8FAFC]">
                            {item.manifest.name}
                          </h3>
                          <span className="rounded bg-[#F1F5F9] px-2 py-0.5 font-mono text-[11px] text-[#475569] dark:bg-[#0B1220] dark:text-[#CBD5E1]">
                            {item.manifest.key} · v{item.manifest.version}
                          </span>
                          <StatusBadge label={item.globalStatus} />
                        </div>
                        <p className="mt-1.5 text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                          {item.manifest.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {item.globalStatus === "disabled" ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleGlobalStatus(item, "active");
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#16A34A] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#15803D]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Enable Globally
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleGlobalStatus(item, "disabled");
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DC2626] px-3 py-1.5 text-[12px] font-semibold text-[#DC2626] hover:bg-[#FEE2E2]/50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Disable Globally
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#E2E8F0] pt-3 text-[12px] sm:grid-cols-4 dark:border-[#1E3557]">
                      <div>
                        <span className="text-[#64748B]">Category:</span>{" "}
                        <span className="font-semibold capitalize">{item.manifest.category}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B]">Assigned Tenants:</span>{" "}
                        <span className="font-semibold">{item.assignedTenantCount}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B]">Enabled Tenants:</span>{" "}
                        <span className="font-semibold">{item.enabledTenantCount}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B]">Prerequisites:</span>{" "}
                        <span className="font-mono text-[11px]">
                          {item.manifest.requiredFeatures.join(", ") || "None"}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Details, Assignment & Audit Panel */}
          <div className="space-y-5 lg:col-span-5">
            {selectedExtension ? (
              <>
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm dark:border-[#1E3557] dark:bg-[#102544]">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#FF7900]" />
                    <h3 className="text-[15px] font-bold text-[#102544] dark:text-[#F8FAFC]">
                      Assign Extension to Client
                    </h3>
                  </div>

                  <form onSubmit={handleAssignToTenant} className="mt-4 space-y-3">
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                        Select Client
                      </label>
                      <select
                        value={assignTenantId}
                        onChange={(e) => setAssignTenantId(e.target.value)}
                        className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] text-[#102544] dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]"
                      >
                        {tenants.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.businessName} ({t.slug} · {t.packageId})
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedTenantStatus ? (
                      <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[12px] dark:border-[#1E3557] dark:bg-[#0B1220]">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">Current Client Status:</span>
                          <StatusBadge
                            label={
                              selectedTenantStatus.effectiveEnabled
                                ? "Effective: Enabled"
                                : selectedTenantStatus.assigned
                                  ? selectedTenantStatus.reasonCode ?? "Disabled"
                                  : "Not Assigned"
                            }
                          />
                        </div>
                        {!selectedTenantStatus.configValid &&
                        selectedTenantStatus.configErrors.length > 0 ? (
                          <p className="mt-1 flex items-center gap-1 text-[#DC2626]">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            {selectedTenantStatus.configErrors.join(" ")}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    <label className="flex items-center gap-2 text-[13px] font-medium">
                      <input
                        type="checkbox"
                        checked={assignEnabled}
                        onChange={(e) => setAssignEnabled(e.target.checked)}
                        className="h-4 w-4 accent-[#FF7900]"
                      />
                      Enable immediately for this client
                    </label>

                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                        Internal Assignment Notes (optional)
                      </label>
                      <textarea
                        rows={2}
                        value={assignNotes}
                        onChange={(e) => setAssignNotes(e.target.value)}
                        placeholder="Reason or onboarding ticket reference..."
                        className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] text-[#102544] dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={assigning || !assignTenantId}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#102544] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#1E3557] disabled:opacity-50 dark:bg-[#FF7900] dark:text-[#102544]"
                    >
                      <Plus className="h-4 w-4" />
                      {assigning ? "Saving Assignment..." : "Save Client Assignment"}
                    </button>
                  </form>
                </section>

                <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm dark:border-[#1E3557] dark:bg-[#102544]">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-[#FF7900]" />
                    <h3 className="text-[15px] font-bold text-[#102544] dark:text-[#F8FAFC]">
                      Extension Audit History
                    </h3>
                  </div>

                  {auditLoading ? (
                    <p className="mt-3 text-[12px] text-[#64748B]">Loading audit trail...</p>
                  ) : auditItems.length === 0 ? (
                    <p className="mt-3 text-[12px] text-[#64748B]">
                      No extension audit events recorded yet.
                    </p>
                  ) : (
                    <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto text-[12px]">
                      {auditItems.map((log) => (
                        <li
                          key={log.id}
                          className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-[#1E3557] dark:bg-[#0B1220]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-[#102544] dark:text-[#F8FAFC]">
                              {log.action}
                            </span>
                            <span className="text-[11px] text-[#64748B]">
                              {new Date(log.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="mt-1 font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            {log.tenantId ? `tenant=${log.tenantId} · ` : ""}
                            {log.metadataJson}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
