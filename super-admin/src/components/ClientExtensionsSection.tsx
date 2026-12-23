"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Puzzle, Save, Trash2, XCircle } from "lucide-react";
import type { SuperAdminTenantExtensionItem } from "@shared/extensions/contracts";
import { adminApiFetch } from "@/lib/clientApi";
import { StatusBadge } from "@/components/ui/StatusBadge";

export function ClientExtensionsSection({
  tenantId,
  tenantName,
  packageLabel,
  onBanner,
}: {
  tenantId: string;
  tenantName: string;
  packageLabel: string;
  onBanner: (msg: string) => void;
}) {
  const [items, setItems] = useState<SuperAdminTenantExtensionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [configDraft, setConfigDraft] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const loadExtensions = useCallback(async () => {
    setLoading(true);
    const res = await adminApiFetch<{ items?: SuperAdminTenantExtensionItem[]; error?: string }>(
      `/api/super-admin/tenants/${encodeURIComponent(tenantId)}/extensions`
    );
    if (res.ok && Array.isArray(res.data.items)) {
      setItems(res.data.items);
      const nextNotes: Record<string, string> = {};
      const nextCfg: Record<string, string> = {};
      for (const item of res.data.items) {
        nextNotes[item.key] = item.notes ?? "";
        nextCfg[item.key] = JSON.stringify(item.config ?? {}, null, 2);
      }
      setNotesDraft(nextNotes);
      setConfigDraft(nextCfg);
    } else if (!res.ok) {
      onBanner(res.data.error ?? "Failed to load client extensions.");
    }
    setLoading(false);
  }, [tenantId, onBanner]);

  useEffect(() => {
    void loadExtensions();
  }, [loadExtensions]);

  const handleSave = async (
    item: SuperAdminTenantExtensionItem,
    nextEnabled: boolean
  ) => {
    let parsedConfig: Record<string, unknown>;
    try {
      parsedConfig = JSON.parse(configDraft[item.key] ?? "{}") as Record<string, unknown>;
    } catch {
      onBanner(`Invalid JSON configuration for ${item.manifest.name}.`);
      return;
    }

    setSavingKey(item.key);
    const res = await adminApiFetch<{ ok?: boolean; error?: string }>(
      `/api/super-admin/tenants/${encodeURIComponent(tenantId)}/extensions/${encodeURIComponent(item.key)}`,
      {
        method: "PUT",
        body: JSON.stringify({
          isEnabled: nextEnabled,
          notes: notesDraft[item.key] ?? "",
          config: parsedConfig,
        }),
      }
    );
    setSavingKey(null);
    if (!res.ok) {
      onBanner(res.data.error ?? "Failed to update client extension.");
      return;
    }
    onBanner(
      `${item.manifest.name} updated for ${tenantName} (${nextEnabled ? "Enabled" : "Disabled"}).`
    );
    await loadExtensions();
  };

  const handleRevoke = async (item: SuperAdminTenantExtensionItem) => {
    if (
      !window.confirm(
        `Revoke "${item.manifest.name}" assignment from ${tenantName}? Existing stored data will be preserved.`
      )
    ) {
      return;
    }
    setSavingKey(item.key);
    const res = await adminApiFetch<{ ok?: boolean; error?: string }>(
      `/api/super-admin/tenants/${encodeURIComponent(tenantId)}/extensions/${encodeURIComponent(item.key)}`,
      { method: "DELETE" }
    );
    setSavingKey(null);
    if (!res.ok) {
      onBanner(res.data.error ?? "Failed to revoke extension.");
      return;
    }
    onBanner(`Revoked "${item.manifest.name}" from ${tenantName} (existing data preserved).`);
    await loadExtensions();
  };

  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm dark:border-[#1E3557] dark:bg-[#102544]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Puzzle className="h-4 w-4 text-[#FF7900]" />
          <h3 className="text-[15px] font-bold text-[#102544] dark:text-[#F8FAFC]">
            Modular Extensions ({tenantName} · {packageLabel})
          </h3>
        </div>
        <span className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
          Assigned independently from package plan &amp; billing
        </span>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-6 text-[13px] text-[#64748B]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading extensions...
        </div>
      ) : items.length === 0 ? (
        <p className="mt-3 text-[13px] text-[#64748B]">No registered extensions available.</p>
      ) : (
        <div className="mt-4 space-y-4">
          {items.map((item) => {
            const busy = savingKey === item.key;
            return (
              <div
                key={item.key}
                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E3557] dark:bg-[#0B1220]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-bold text-[#102544] dark:text-[#F8FAFC]">
                        {item.manifest.name}
                      </span>
                      <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-[#475569] dark:bg-[#102544] dark:text-[#CBD5E1]">
                        {item.key} · v{item.manifest.version}
                      </span>
                      <StatusBadge
                        label={
                          item.effectiveEnabled
                            ? "Effective: Enabled"
                            : item.assigned
                              ? item.reasonCode ?? "Disabled"
                              : "Not Assigned"
                        }
                      />
                    </div>
                    <p className="mt-1 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                      {item.manifest.description}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-[#64748B]">
                      <span>Global: {item.globalStatus}</span>
                      <span>
                        Assigned: {item.assigned ? item.assignedAt?.slice(0, 10) ?? "Yes" : "No"}
                      </span>
                      <span>
                        Config: {item.configValid ? "Valid" : "Invalid"} (v{item.configVersion})
                      </span>
                    </div>
                    {item.missingDependencies.length > 0 || item.missingFeatures.length > 0 ? (
                      <p className="mt-1.5 flex items-center gap-1 text-[11px] text-[#D97706]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Missing prerequisites:{" "}
                        {[...item.missingDependencies, ...item.missingFeatures].join(", ")}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!item.assigned ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSave(item, true)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#102544] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1E3557] disabled:opacity-50 dark:bg-[#FF7900] dark:text-[#102544]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Assign &amp; Enable
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSave(item, !item.tenantEnabled)}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-[12px] font-semibold disabled:opacity-50 ${
                            item.tenantEnabled
                              ? "border border-[#D97706] text-[#D97706] hover:bg-[#FEF3C7]/40"
                              : "bg-[#16A34A] text-white hover:bg-[#15803D]"
                          }`}
                        >
                          {item.tenantEnabled ? (
                            <>
                              <XCircle className="h-3.5 w-3.5" /> Disable
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" /> Enable
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRevoke(item)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DC2626] px-2.5 py-1.5 text-[12px] font-semibold text-[#DC2626] hover:bg-[#FEE2E2]/40 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Revoke
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {item.assigned ? (
                  <div className="mt-3 grid gap-3 border-t border-[#E2E8F0] pt-3 sm:grid-cols-2 dark:border-[#1E3557]">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        Internal Notes
                      </label>
                      <input
                        value={notesDraft[item.key] ?? ""}
                        onChange={(e) =>
                          setNotesDraft((prev) => ({ ...prev, [item.key]: e.target.value }))
                        }
                        className="w-full rounded border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[12px] text-[#102544] dark:border-[#1E3557] dark:bg-[#102544] dark:text-[#F8FAFC]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        Validated Config JSON
                      </label>
                      <div className="flex gap-2">
                        <textarea
                          rows={2}
                          value={configDraft[item.key] ?? "{}"}
                          onChange={(e) =>
                            setConfigDraft((prev) => ({ ...prev, [item.key]: e.target.value }))
                          }
                          className="w-full rounded border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-mono text-[11px] text-[#102544] dark:border-[#1E3557] dark:bg-[#102544] dark:text-[#F8FAFC]"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSave(item, item.tenantEnabled)}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 self-end rounded bg-[#102544] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1E3557] disabled:opacity-50 dark:bg-[#FF7900] dark:text-[#102544]"
                        >
                          <Save className="h-3.5 w-3.5" />
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
