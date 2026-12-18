"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, FileText, GitCommit, Rocket } from "lucide-react";
import { adminApiFetch } from "@/components/shared/store-admin/clientApi";
import { cn, formatINR } from "@/lib/utils";

interface TemplateVersionView {
  version: string;
  status: string;
  designVariant: string;
  releaseNotes: string;
  rollbackVersion?: string;
}

interface TemplateEntryView {
  templateId: string;
  name: string;
  domain: string;
  templateType: string;
  defaultThemeId: string;
  supportedBusinessModes: string[];
  supportedLocales: string[];
  minPackage: string;
  supportedOverrideSlots: string[];
  defaultVersion: string;
  versions: Record<string, TemplateVersionView>;
}

interface OverrideEntryView {
  overrideKey: string;
  slot: string;
  domain: string;
  name: string;
  description: string;
  overrideScope?: string;
}

interface ThemePresetView {
  id: string;
  name: string;
  description: string;
  colors: { primary: string; accent: string; background: string };
}

interface CrListItem {
  id: string;
  crCode: string;
  tenantId: string;
  tenantName?: string;
  title: string;
  description: string;
  classification: string;
  priority: string;
  status: string;
  clientApprovalStatus: string;
  estimatedMinutes: number;
  estimatedCostMinor: number;
  currency: string;
  createdAt: string;
}

interface TenantSummaryItem {
  id: string;
  slug: string;
  businessName: string;
}

const CR_CLASSIFICATIONS = [
  "content_update",
  "branding_theme",
  "layout_config",
  "component_override",
  "custom_template",
  "shared_feature",
  "bug_fix",
  "business_logic",
];

const CR_STATUSES = [
  "requested",
  "analysis",
  "estimated",
  "approved",
  "in_development",
  "testing",
  "client_review",
  "ready_for_deployment",
  "deployed",
  "completed",
  "rejected",
  "cancelled",
  "on_hold",
];

export function TemplateLibraryPanel() {
  const [templates, setTemplates] = useState<TemplateEntryView[]>([]);
  const [overrides, setOverrides] = useState<OverrideEntryView[]>([]);
  const [themes, setThemes] = useState<ThemePresetView[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(async () => {
      const res = await adminApiFetch<{
        templates?: TemplateEntryView[];
        overrides?: OverrideEntryView[];
        themes?: ThemePresetView[];
      }>("/api/super-admin/templates");
      if (cancelled) return;
      if (res.ok) {
        setTemplates(res.data.templates ?? []);
        setOverrides(res.data.overrides ?? []);
        setThemes(res.data.themes ?? []);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return <div className="border border-[#E2E8F0] dark:border-[#1E3557] bg-white dark:bg-[#102544] p-6 text-xs">Loading template catalog...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="border border-[#E2E8F0] dark:border-[#1E3557] bg-white dark:bg-[#102544] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold tracking-[-0.02em] text-lg text-[#102544] dark:text-[#F8FAFC]">Registered Template Library</h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Explicit compile-time reusable &amp; custom templates. Source code editing is disabled for admin safety.
            </p>
          </div>
          <a
            href="/demo/pricing"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-1.5 text-xs text-[#102544] dark:text-[#F8FAFC] hover:border-[#FF7900]"
          >
            <span>Open Live Demo Previews</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {templates.map((tpl) => (
            <div key={tpl.templateId} className="border border-[#E2E8F0] dark:border-[#1E3557] bg-[#F8FAFC] dark:bg-[#0B1220] p-4 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#E06A00] dark:text-[#FF7900]">
                    {tpl.domain} · {tpl.templateType}
                  </p>
                  <h3 className="font-semibold tracking-[-0.02em] mt-0.5 text-base text-[#102544] dark:text-[#F8FAFC]">{tpl.name}</h3>
                  <p className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">{tpl.templateId}</p>
                </div>
                <span className="border border-[#E2E8F0] dark:border-[#1E3557] bg-white dark:bg-[#102544] px-2 py-0.5 text-[10px] font-medium">
                  Default v{tpl.defaultVersion}
                </span>
              </div>

              <div className="mt-3 space-y-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                <p>Business Modes: {tpl.supportedBusinessModes.join(", ")}</p>
                <p>Locales: {tpl.supportedLocales.join(", ")}</p>
                <p>Override Slots: {tpl.supportedOverrideSlots.join(", ")}</p>
              </div>

              <div className="mt-3 border-t border-[#E2E8F0] dark:border-[#1E3557] pt-2">
                <p className="text-[10px] font-semibold uppercase text-[#102544] dark:text-[#F8FAFC]">Registered Versions</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {Object.values(tpl.versions).map((v) => (
                    <span
                      key={v.version}
                      title={v.releaseNotes}
                      className="border border-[#E2E8F0] dark:border-[#1E3557] bg-white dark:bg-[#102544] px-2 py-0.5 text-[10px]"
                    >
                      v{v.version} ({v.status}
                      {v.rollbackVersion ? ` -> rollback v${v.rollbackVersion}` : ""})
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="border border-[#E2E8F0] dark:border-[#1E3557] bg-white dark:bg-[#102544] p-6">
          <h3 className="font-semibold tracking-[-0.02em] text-base text-[#102544] dark:text-[#F8FAFC]">Allowlisted Component Overrides</h3>
          <ul className="mt-3 divide-y divide-[#E2E8F0] dark:divide-[#1E3557] text-xs">
            {overrides.map((ov) => (
              <li key={ov.overrideKey} className="py-2.5">
                <p className="font-medium text-[#102544] dark:text-[#F8FAFC]">
                  {ov.name} <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">({ov.overrideKey})</span>
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  Slot: {ov.slot} · Domain: {ov.domain} · Scope: {ov.overrideScope ?? "reusable"}
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div className="border border-[#E2E8F0] dark:border-[#1E3557] bg-white dark:bg-[#102544] p-6">
          <h3 className="font-semibold tracking-[-0.02em] text-base text-[#102544] dark:text-[#F8FAFC]">Theme Presets</h3>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {themes.map((th) => (
              <div key={th.id} className="border border-[#E2E8F0] dark:border-[#1E3557] p-3 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="h-3.5 w-3.5 rounded-full border border-black/15" style={{ backgroundColor: th.colors.primary }} />
                  <span className="h-3.5 w-3.5 rounded-full border border-black/15" style={{ backgroundColor: th.colors.accent }} />
                  <span className="h-3.5 w-3.5 rounded-full border border-black/15" style={{ backgroundColor: th.colors.background }} />
                  <span className="ml-1 font-medium text-[#102544] dark:text-[#F8FAFC]">{th.name}</span>
                </div>
                <p className="mt-1 font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">{th.id}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ChangeRequestsPanel({
  tenantsList,
  scopedTenantId,
  onMessage,
}: {
  tenantsList: TenantSummaryItem[];
  scopedTenantId?: string;
  onMessage: (msg: string) => void;
}) {
  const [crs, setCrs] = useState<CrListItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");

  // Create form
  const [newTenantId, setNewTenantId] = useState(scopedTenantId ?? tenantsList[0]?.id ?? "");
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newClass, setNewClass] = useState("content_update");
  const [newSource, setNewSource] = useState("whatsapp");
  const [newPriority, setNewPriority] = useState("medium");
  const [newCostInr, setNewCostInr] = useState("0");

  // Detail inspector
  const [selectedCrId, setSelectedCrId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    changeRequest: CrListItem;
    history: Array<{ id: string; entryType: string; fromStatus: string | null; toStatus: string | null; body: string; createdAt: string }>;
    commits: Array<{ id: string; commitSha: string; commitMessage: string; createdAt: string }>;
    deployments: Array<{ id: string; deploymentRef: string; environment: string; gitCommitSha: string; deployedAt: string }>;
  } | null>(null);
  const [nextStatus, setNextStatus] = useState("");
  const [nextApproval, setNextApproval] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [confirmDeployEvidence, setConfirmDeployEvidence] = useState(false);
  const [commitSha, setCommitSha] = useState("");
  const [commitMessage, setCommitMessage] = useState("");

  const effectiveTenantFilter = scopedTenantId ?? "";

  const loadList = useCallback(async () => {
    const qs = new URLSearchParams({
      ...(effectiveTenantFilter ? { tenantId: effectiveTenantFilter } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(classFilter ? { classification: classFilter } : {}),
    });
    const res = await adminApiFetch<{ changeRequests?: CrListItem[] }>(
      `/api/super-admin/change-requests?${qs.toString()}`
    );
    if (res.ok) setCrs(res.data.changeRequests ?? []);
  }, [effectiveTenantFilter, statusFilter, classFilter]);

  const loadDetail = useCallback(async (id: string) => {
    const res = await adminApiFetch<{
      changeRequest?: CrListItem;
      history?: Array<{ id: string; entryType: string; fromStatus: string | null; toStatus: string | null; body: string; createdAt: string }>;
      commits?: Array<{ id: string; commitSha: string; commitMessage: string; createdAt: string }>;
      deployments?: Array<{ id: string; deploymentRef: string; environment: string; gitCommitSha: string; deployedAt: string }>;
    }>(`/api/super-admin/change-requests/${id}`);
    if (res.ok && res.data.changeRequest) {
      setSelectedCrId(id);
      setDetail({
        changeRequest: res.data.changeRequest,
        history: res.data.history ?? [],
        commits: res.data.commits ?? [],
        deployments: res.data.deployments ?? [],
      });
      setNextStatus(res.data.changeRequest.status);
      setNextApproval(res.data.changeRequest.clientApprovalStatus);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(async () => {
      if (!cancelled) await loadList();
    });
    return () => {
      cancelled = true;
    };
  }, [loadList]);

  return (
    <div className="space-y-6">
      {/* Create Change Request */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const targetTenant = scopedTenantId ?? newTenantId;
          const costMinor = Math.max(0, Math.round((Number(newCostInr) || 0) * 100));
          const res = await adminApiFetch<{ error?: string; crCode?: string }>(
            "/api/super-admin/change-requests",
            {
              method: "POST",
              body: JSON.stringify({
                tenantId: targetTenant,
                title: newTitle,
                description: newDesc,
                classification: newClass,
                source: newSource,
                priority: newPriority,
                estimatedCostMinor: costMinor,
              }),
            }
          );
          onMessage(res.ok ? `Change request ${res.data.crCode} logged.` : (res.data.error ?? "Failed."));
          if (res.ok) {
            setNewTitle("");
            setNewDesc("");
            setNewCostInr("0");
            await loadList();
          }
        }}
        className="grid gap-3 border border-[#E2E8F0] dark:border-[#1E3557] bg-white dark:bg-[#102544] p-6 sm:grid-cols-3"
      >
        <h3 className="font-semibold tracking-[-0.02em] text-base sm:col-span-3">Log Client Change Request</h3>
        {!scopedTenantId ? (
          <select
            value={newTenantId}
            onChange={(e) => setNewTenantId(e.target.value)}
            className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2 text-xs"
          >
            {tenantsList.map((t) => (
              <option key={t.id} value={t.id}>
                {t.businessName}
              </option>
            ))}
          </select>
        ) : null}
        <input
          required
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Request title (e.g. Custom Hero Slider)"
          className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2 text-xs"
        />
        <select
          value={newClass}
          onChange={(e) => setNewClass(e.target.value)}
          className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2 text-xs"
        >
          {CR_CLASSIFICATIONS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={newSource}
          onChange={(e) => setNewSource(e.target.value)}
          className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2 text-xs"
        >
          <option value="whatsapp">WhatsApp</option>
          <option value="phone">Phone</option>
          <option value="email">Email</option>
          <option value="meeting">Meeting</option>
          <option value="admin">Admin</option>
        </select>
        <select
          value={newPriority}
          onChange={(e) => setNewPriority(e.target.value)}
          className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2 text-xs"
        >
          <option value="low">low</option>
          <option value="medium">medium</option>
          <option value="high">high</option>
          <option value="urgent">urgent</option>
        </select>
        <input
          type="number"
          min="0"
          step="1"
          value={newCostInr}
          onChange={(e) => setNewCostInr(e.target.value)}
          placeholder="Est. Cost (INR)"
          className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2 text-xs"
        />
        <input
          required
          value={newDesc}
          onChange={(e) => setNewDesc(e.target.value)}
          placeholder="Detailed client request description..."
          className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2 text-xs sm:col-span-2"
        />
        <button type="submit" className="cursor-pointer rounded bg-[#102544] hover:bg-[#1E3557] dark:bg-[#FF7900] dark:hover:bg-[#E06A00] px-4 py-2 text-xs uppercase font-semibold text-white dark:text-[#102544]">
          Create CR
        </button>
      </form>

      {/* Filters & Queue */}
      <div className="border border-[#E2E8F0] dark:border-[#1E3557] bg-white dark:bg-[#102544] p-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter CR status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-1.5 text-xs"
          >
            <option value="">All Statuses</option>
            {CR_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter CR classification"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-1.5 text-xs"
          >
            <option value="">All Classifications</option>
            {CR_CLASSIFICATIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E3557] text-xs">
          {crs.length === 0 ? (
            <p className="py-4 text-[#64748B] dark:text-[#94A3B8]">No change requests found.</p>
          ) : (
            crs.map((cr) => (
              <div key={cr.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium text-[#102544] dark:text-[#F8FAFC]">
                    <span className="font-mono text-[#E06A00] dark:text-[#FF7900]">[{cr.crCode}]</span> {cr.title}
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {cr.tenantName ? `${cr.tenantName} · ` : ""}
                    {cr.classification} · {cr.priority} · Status: <strong>{cr.status}</strong> ·
                    Est: {formatINR(Math.round(cr.estimatedCostMinor / 100))}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadDetail(cr.id)}
                  className={cn(
                    "cursor-pointer border px-3 py-1 text-xs",
                    selectedCrId === cr.id
                      ? "border-[#FF7900] rounded bg-[#FF7900] font-semibold hover:bg-[#E06A00] text-[#102544]"
                      : "border-[#E2E8F0] dark:border-[#1E3557] hover:border-[#FF7900]"
                  )}
                >
                  Inspect &amp; Update
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Selected CR Traceability & Workflow Drawer */}
      {detail ? (
        <div className="space-y-4 border-2 border-[#FF7900]/60 bg-white dark:bg-[#102544] p-6 text-xs">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-xs font-semibold text-[#E06A00] dark:text-[#FF7900]">{detail.changeRequest.crCode}</p>
              <h3 className="font-semibold tracking-[-0.02em] text-lg text-[#102544] dark:text-[#F8FAFC]">{detail.changeRequest.title}</h3>
              <p className="mt-1 text-[#64748B] dark:text-[#94A3B8]">{detail.changeRequest.description}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedCrId(null);
                setDetail(null);
              }}
              className="cursor-pointer border border-[#E2E8F0] dark:border-[#1E3557] px-2.5 py-1"
            >
              Close
            </button>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await adminApiFetch<{ error?: string }>(
                `/api/super-admin/change-requests/${detail.changeRequest.id}`,
                {
                  method: "PATCH",
                  body: JSON.stringify({
                    status: nextStatus,
                    clientApprovalStatus: nextApproval,
                    commentBody,
                    confirmDeploymentEvidence: confirmDeployEvidence,
                  }),
                }
              );
              onMessage(res.ok ? "Change request updated." : (res.data.error ?? "Update rejected."));
              if (res.ok) {
                setCommentBody("");
                setConfirmDeployEvidence(false);
                await loadList();
                await loadDetail(detail.changeRequest.id);
              }
            }}
            className="grid gap-3 border-t border-[#E2E8F0] dark:border-[#1E3557] pt-4 sm:grid-cols-3"
          >
            <select
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              className="border border-[#E2E8F0] dark:border-[#1E3557] px-2.5 py-2"
            >
              {CR_STATUSES.map((s) => (
                <option key={s} value={s}>
                  Status: {s}
                </option>
              ))}
            </select>
            <select
              value={nextApproval}
              onChange={(e) => setNextApproval(e.target.value)}
              className="border border-[#E2E8F0] dark:border-[#1E3557] px-2.5 py-2"
            >
              <option value="pending">Approval: pending</option>
              <option value="approved">Approval: approved</option>
              <option value="changes_requested">Approval: changes_requested</option>
              <option value="rejected">Approval: rejected</option>
            </select>
            <label className="flex items-center gap-2 text-[11px]">
              <input
                type="checkbox"
                checked={confirmDeployEvidence}
                onChange={(e) => setConfirmDeployEvidence(e.target.checked)}
              />
              <span>Confirm verified deployment evidence</span>
            </label>
            <input
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder="Internal engineering / transition note..."
              className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2 sm:col-span-2"
            />
            <button type="submit" className="cursor-pointer rounded bg-[#FF7900] font-semibold hover:bg-[#E06A00] px-4 py-2 uppercase text-[#102544]">
              Save Workflow Update
            </button>
          </form>

          {/* Attach Git Commit */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await adminApiFetch<{ error?: string }>(
                `/api/super-admin/change-requests/${detail.changeRequest.id}/commits`,
                {
                  method: "POST",
                  body: JSON.stringify({ commitSha, commitMessage }),
                }
              );
              onMessage(res.ok ? "Git commit linked to CR." : (res.data.error ?? "Failed."));
              if (res.ok) {
                setCommitSha("");
                setCommitMessage("");
                await loadDetail(detail.changeRequest.id);
              }
            }}
            className="grid gap-2 border-t border-[#E2E8F0] dark:border-[#1E3557] pt-4 sm:grid-cols-3"
          >
            <input
              required
              value={commitSha}
              onChange={(e) => setCommitSha(e.target.value)}
              placeholder="Git SHA (e.g. a1b2c3d)"
              className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-1.5 font-mono"
            />
            <input
              required
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              placeholder={`feat(...): ... [${detail.changeRequest.crCode}]`}
              className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-1.5"
            />
            <button type="submit" className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded bg-[#102544] hover:bg-[#1E3557] dark:bg-[#FF7900] dark:hover:bg-[#E06A00] px-3 py-1.5 font-semibold text-white dark:text-[#102544]">
              <GitCommit className="h-3.5 w-3.5" /> Link Commit
            </button>
          </form>

          <div className="grid gap-4 border-t border-[#E2E8F0] dark:border-[#1E3557] pt-4 md:grid-cols-2">
            <div>
              <h4 className="font-semibold uppercase text-[#102544] dark:text-[#F8FAFC]">Append-Only History</h4>
              <ul className="mt-2 space-y-1.5 text-[11px]">
                {detail.history.map((h) => (
                  <li key={h.id} className="border-l-2 border-[#FF7900] pl-2">
                    <strong>{h.entryType}</strong>: {h.body}{" "}
                    <span className="text-[#64748B] dark:text-[#94A3B8]">({h.createdAt})</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="font-semibold uppercase text-[#102544] dark:text-[#F8FAFC]">Git Commits &amp; Deployments</h4>
              <ul className="mt-2 space-y-1 text-[11px]">
                {detail.commits.map((c) => (
                  <li key={c.id} className="font-mono">
                    {c.commitSha.slice(0, 8)} — {c.commitMessage}
                  </li>
                ))}
                {detail.deployments.map((d) => (
                  <li key={d.id} className="text-[#E06A00] dark:text-[#FF7900]">
                    [{d.environment}] {d.deploymentRef} ({d.gitCommitSha.slice(0, 8)})
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function DeploymentsPanel({ onMessage }: { onMessage: (msg: string) => void }) {
  const [batches, setBatches] = useState<
    Array<{
      id: string;
      environment: string;
      deploymentRef: string;
      gitCommitSha: string;
      deployedAt: string;
      items: Array<{ crCode: string; tenantName: string }>;
    }>
  >([]);
  const [crs, setCrs] = useState<CrListItem[]>([]);
  const [environment, setEnvironment] = useState("staging");
  const [deploymentRef, setDeploymentRef] = useState("");
  const [gitCommitSha, setGitCommitSha] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    const [bRes, cRes] = await Promise.all([
      adminApiFetch<{ batches?: typeof batches }>("/api/super-admin/deployments"),
      adminApiFetch<{ changeRequests?: CrListItem[] }>("/api/super-admin/change-requests"),
    ]);
    if (bRes.ok) setBatches(bRes.data.batches ?? []);
    if (cRes.ok) setCrs(cRes.data.changeRequests ?? []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(async () => {
      if (!cancelled) await load();
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  return (
    <div className="space-y-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await adminApiFetch<{ error?: string; linkedCount?: number }>(
            "/api/super-admin/deployments",
            {
              method: "POST",
              body: JSON.stringify({
                environment,
                deploymentRef,
                gitCommitSha,
                changeRequestIds: selectedIds,
              }),
            }
          );
          onMessage(
            res.ok
              ? `Recorded shared deployment across ${res.data.linkedCount} change request(s).`
              : (res.data.error ?? "Failed.")
          );
          if (res.ok) {
            setDeploymentRef("");
            setGitCommitSha("");
            setSelectedIds([]);
            await load();
          }
        }}
        className="space-y-4 border border-[#E2E8F0] dark:border-[#1E3557] bg-white dark:bg-[#102544] p-6 text-xs"
      >
        <h2 className="font-semibold tracking-[-0.02em] text-lg text-[#102544] dark:text-[#F8FAFC]">Record Shared Platform Deployment Batch</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <select
            value={environment}
            onChange={(e) => setEnvironment(e.target.value)}
            className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2"
          >
            <option value="preview">preview</option>
            <option value="staging">staging</option>
            <option value="production">production</option>
          </select>
          <input
            required
            value={deploymentRef}
            onChange={(e) => setDeploymentRef(e.target.value)}
            placeholder="Deployment Ref / Build ID"
            className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2"
          />
          <input
            required
            value={gitCommitSha}
            onChange={(e) => setGitCommitSha(e.target.value)}
            placeholder="Git Commit SHA"
            className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2 font-mono"
          />
        </div>

        <div>
          <p className="mb-2 font-medium text-[#102544] dark:text-[#F8FAFC]">Included Tenant Change Requests:</p>
          <div className="grid max-h-36 gap-2 overflow-y-auto border border-[#E2E8F0] dark:border-[#1E3557] p-2 sm:grid-cols-2">
            {crs.map((cr) => (
              <label key={cr.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(cr.id)}
                  onChange={() =>
                    setSelectedIds((prev) =>
                      prev.includes(cr.id) ? prev.filter((x) => x !== cr.id) : [...prev, cr.id]
                    )
                  }
                />
                <span>
                  [{cr.crCode}] {cr.title}
                </span>
              </label>
            ))}
          </div>
        </div>

        <button type="submit" className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#102544] hover:bg-[#1E3557] dark:bg-[#FF7900] dark:hover:bg-[#E06A00] px-4 py-2 uppercase font-semibold text-white dark:text-[#102544]">
          <Rocket className="h-3.5 w-3.5" /> Record Deployment Evidence
        </button>
      </form>

      <div className="border border-[#E2E8F0] dark:border-[#1E3557] bg-white dark:bg-[#102544] p-6">
        <h3 className="font-semibold tracking-[-0.02em] text-base text-[#102544] dark:text-[#F8FAFC]">Deployment History</h3>
        <div className="mt-3 divide-y divide-[#E2E8F0] dark:divide-[#1E3557] text-xs">
          {batches.map((b) => (
            <div key={b.id} className="py-3">
              <p className="font-medium">
                [{b.environment}] {b.deploymentRef}{" "}
                <span className="font-mono text-[#64748B] dark:text-[#94A3B8]">({b.gitCommitSha})</span>
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {b.deployedAt} · CRs: {b.items.map((i) => `${i.crCode} (${i.tenantName})`).join(", ") || "None"}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ClientWorkspaceView({
  tenantId,
  onClose,
  onMessage,
}: {
  tenantId: string;
  onClose: () => void;
  onMessage: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<
    "overview" | "template" | "requirements" | "crs" | "documents" | "deployments"
  >("overview");
  const [ws, setWs] = useState<{
    tenant: { id: string; slug: string; businessName: string; industryType: string; packageId: string; status: string; devStatus: string };
    domains: Array<{ id: string; hostname: string; verificationStatus: string; sslStatus: string }>;
    resolvedTemplate: {
      templateId: string;
      templateVersion: string;
      themeId: string;
      businessMode: string;
      defaultLocale: string;
      supportedLocales: string[];
      overrideBindings: Record<string, string>;
    };
    subscription: { packageName: string; status: string; monthlyFeeInr: number } | null;
    requirements: Array<{
      id: string;
      revisionNumber: number;
      isOriginal: boolean;
      title: string;
      requirementsSummary: string;
      approvalStatus: string;
      approvalRef: string | null;
      internalNotes: string;
      createdAt: string;
    }>;
    privateDocuments: Array<{ id: string; docKind: string; fileName: string; mimeType: string; sizeBytes: number; createdAt: string }>;
    deployments: Array<{ id: string; environment: string; deploymentRef: string; gitCommitSha: string; deployedAt: string }>;
  } | null>(null);
  const [templates, setTemplates] = useState<TemplateEntryView[]>([]);
  const [overridesCatalog, setOverridesCatalog] = useState<OverrideEntryView[]>([]);
  const [themes, setThemes] = useState<ThemePresetView[]>([]);

  // Template assignment state
  const [tplId, setTplId] = useState("fashion-couture");
  const [tplVersion, setTplVersion] = useState("1.0.0");
  const [themeId, setThemeId] = useState("burgundy-gold");
  const [bizMode, setBizMode] = useState("ecommerce");
  const [defaultLocale, setDefaultLocale] = useState("en");
  const [localesCsv, setLocalesCsv] = useState("en");
  const [overrideSlots, setOverrideSlots] = useState<Record<string, string>>({});

  // Requirements form
  const [reqTitle, setReqTitle] = useState("");
  const [reqSummary, setReqSummary] = useState("");
  const [reqApprovalStatus, setReqApprovalStatus] = useState("draft");
  const [reqApprovalRef, setReqApprovalRef] = useState("");
  const [reqInternalNotes, setReqInternalNotes] = useState("");

  // Private doc upload
  const [docKind, setDocKind] = useState("requirement_brief");
  const [docFile, setDocFile] = useState<File | null>(null);

  const loadWorkspace = useCallback(async () => {
    const [wRes, tRes] = await Promise.all([
      adminApiFetch<typeof ws>(`/api/super-admin/tenants/${tenantId}/workspace`),
      adminApiFetch<{ templates?: TemplateEntryView[]; overrides?: OverrideEntryView[]; themes?: ThemePresetView[] }>(
        "/api/super-admin/templates"
      ),
    ]);
    if (tRes.ok) {
      setTemplates(tRes.data.templates ?? []);
      setOverridesCatalog(tRes.data.overrides ?? []);
      setThemes(tRes.data.themes ?? []);
    }
    if (wRes.ok && wRes.data?.tenant) {
      setWs(wRes.data);
      const rt = wRes.data.resolvedTemplate;
      setTplId(rt.templateId);
      setTplVersion(rt.templateVersion);
      setThemeId(rt.themeId);
      setBizMode(rt.businessMode);
      setDefaultLocale(rt.defaultLocale);
      setLocalesCsv(rt.supportedLocales.join(", "));
      setOverrideSlots(rt.overrideBindings ?? {});
    }
  }, [tenantId]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(async () => {
      if (!cancelled) await loadWorkspace();
    });
    return () => {
      cancelled = true;
    };
  }, [loadWorkspace]);

  if (!ws) {
    return <div className="border border-[#E2E8F0] dark:border-[#1E3557] bg-white dark:bg-[#102544] p-6 text-xs">Loading client workspace...</div>;
  }

  const activeTemplateObj = templates.find((t) => t.templateId === tplId);

  return (
    <div className="space-y-5 border-2 border-[#E2E8F0] dark:border-[#1E3557] bg-white dark:bg-[#102544] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] dark:border-[#1E3557] pb-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E06A00] dark:text-[#FF7900]">
            Client Lifecycle Workspace · {ws.tenant.industryType} · {ws.tenant.packageId}
          </p>
          <h2 className="font-semibold tracking-[-0.02em] text-2xl text-[#102544] dark:text-[#F8FAFC]">
            {ws.tenant.businessName} <span className="text-sm text-[#64748B] dark:text-[#94A3B8]">({ws.tenant.slug})</span>
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/admin/preview/${encodeURIComponent(ws.tenant.id)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded bg-[#FF7900] px-3 py-1.5 text-xs font-semibold text-[#0B1220] hover:bg-[#E06A00]"
          >
            <ExternalLink className="h-3.5 w-3.5" /> Preview Website
          </a>
          {(() => {
            const verified = ws.domains.find((d) => d.verificationStatus === "verified");
            if (ws.tenant.status !== "active" || !verified) return null;
            const liveHref =
              typeof window !== "undefined" &&
              (verified.hostname.endsWith(".localhost") ||
                verified.hostname === "localhost" ||
                verified.hostname === "127.0.0.1")
                ? `${window.location.protocol}//${verified.hostname}${window.location.port ? `:${window.location.port}` : ""}`
                : `https://${verified.hostname}`;
            return (
              <a
                href={liveHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-1.5 text-xs font-medium hover:border-[#FF7900]"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open Live Website
              </a>
            );
          })()}
          <a
            href="/store-admin"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-1.5 text-xs font-medium hover:border-[#FF7900]"
          >
            Open Store Admin
          </a>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex cursor-pointer items-center gap-1.5 border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-1.5 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Clients
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#E2E8F0] dark:border-[#1E3557] pb-3 text-[11px] uppercase tracking-[0.12em]">
        {[
          { id: "overview" as const, label: "Overview & Billing" },
          { id: "template" as const, label: "Template & Overrides" },
          { id: "requirements" as const, label: "Requirements" },
          { id: "crs" as const, label: "Change Requests" },
          { id: "documents" as const, label: "Private Documents" },
          { id: "deployments" as const, label: "Deployment History" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={cn(
              "cursor-pointer px-3 py-1.5",
              subTab === t.id ? "rounded bg-[#102544] hover:bg-[#1E3557] dark:bg-[#FF7900] dark:hover:bg-[#E06A00] font-semibold text-white dark:text-[#102544]" : "border border-[#E2E8F0] dark:border-[#1E3557] text-[#102544] dark:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1E3557]"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === "overview" ? (
        <div className="grid gap-4 text-xs sm:grid-cols-2">
          <div className="border border-[#E2E8F0] dark:border-[#1E3557] p-4">
            <h3 className="font-semibold uppercase text-[#E06A00] dark:text-[#FF7900]">Business &amp; Resolved Config</h3>
            <p className="mt-2">Template: {ws.resolvedTemplate.templateId}@{ws.resolvedTemplate.templateVersion}</p>
            <p>Theme: {ws.resolvedTemplate.themeId}</p>
            <p>Business Mode: {ws.resolvedTemplate.businessMode}</p>
            <p>Locales: {ws.resolvedTemplate.supportedLocales.join(", ")} (default: {ws.resolvedTemplate.defaultLocale})</p>
            <p>Domains: {ws.domains.map((d) => `${d.hostname} (${d.verificationStatus})`).join(", ") || "None"}</p>
          </div>
          <div className="border border-[#E2E8F0] dark:border-[#1E3557] p-4">
            <h3 className="font-semibold uppercase text-[#E06A00] dark:text-[#FF7900]">Billing &amp; Lifecycle Counts</h3>
            <p className="mt-2">
              Subscription: {ws.subscription ? `${ws.subscription.packageName} (${ws.subscription.status}) · ${formatINR(ws.subscription.monthlyFeeInr)}/mo` : "None"}
            </p>
            <p>Requirement Revisions: {ws.requirements.length}</p>
            <p>Private Documents: {ws.privateDocuments.length}</p>
            <p>Deployments Linked: {ws.deployments.length}</p>
          </div>
        </div>
      ) : null}

      {subTab === "template" ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const cleanedOverrides: Record<string, string> = {};
            for (const [k, v] of Object.entries(overrideSlots)) {
              if (v.trim()) cleanedOverrides[k] = v.trim();
            }
            const res = await adminApiFetch<{ error?: string }>(
              `/api/super-admin/tenants/${tenantId}/template`,
              {
                method: "PUT",
                body: JSON.stringify({
                  templateId: tplId,
                  templateVersion: tplVersion,
                  themeId,
                  businessMode: bizMode,
                  defaultLocale,
                  supportedLocales: localesCsv.split(",").map((s) => s.trim()).filter(Boolean),
                  overrideBindings: cleanedOverrides,
                }),
              }
            );
            onMessage(res.ok ? "Template & override configuration updated." : (res.data.error ?? "Update rejected."));
            if (res.ok) await loadWorkspace();
          }}
          className="grid gap-4 text-xs sm:grid-cols-2"
        >
          <label className="space-y-1">
            <span className="block font-medium">Template</span>
            <select
              value={tplId}
              onChange={(e) => {
                setTplId(e.target.value);
                const nextTpl = templates.find((t) => t.templateId === e.target.value);
                if (nextTpl) setTplVersion(nextTpl.defaultVersion);
              }}
              className="w-full border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2"
            >
              {templates.map((t) => (
                <option key={t.templateId} value={t.templateId}>
                  {t.name} ({t.templateId})
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="block font-medium">Template Version</span>
            <select
              value={tplVersion}
              onChange={(e) => setTplVersion(e.target.value)}
              className="w-full border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2"
            >
              {(activeTemplateObj ? Object.values(activeTemplateObj.versions) : [{ version: tplVersion, status: "active" }]).map((v) => (
                <option key={v.version} value={v.version}>
                  v{v.version} ({v.status})
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="block font-medium">Theme Preset</span>
            <select
              value={themeId}
              onChange={(e) => setThemeId(e.target.value)}
              className="w-full border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2"
            >
              {themes.map((th) => (
                <option key={th.id} value={th.id}>
                  {th.name} ({th.id})
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="block font-medium">Business Mode (Server Enforced)</span>
            <select
              value={bizMode}
              onChange={(e) => setBizMode(e.target.value)}
              className="w-full border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2"
            >
              <option value="catalogue_only">catalogue_only</option>
              <option value="catalogue_whatsapp">catalogue_whatsapp</option>
              <option value="ecommerce">ecommerce</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="block font-medium">Default Locale</span>
            <input value={defaultLocale} onChange={(e) => setDefaultLocale(e.target.value)} className="w-full border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2" />
          </label>
          <label className="space-y-1">
            <span className="block font-medium">Supported Locales (comma separated)</span>
            <input value={localesCsv} onChange={(e) => setLocalesCsv(e.target.value)} className="w-full border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2" />
          </label>

          <div className="space-y-2 border-t border-[#E2E8F0] dark:border-[#1E3557] pt-3 sm:col-span-2">
            <p className="font-semibold uppercase text-[#102544] dark:text-[#F8FAFC]">Layer 3 Component Slot Overrides</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {(activeTemplateObj?.supportedOverrideSlots ?? ["Hero", "Header", "Footer", "ProductCard", "ProductDetailLayout", "HeroAnimation"]).map((slot) => (
                <label key={slot} className="space-y-1">
                  <span className="block text-[11px] text-[#64748B] dark:text-[#94A3B8]">{slot}</span>
                  <select
                    value={overrideSlots[slot] ?? ""}
                    onChange={(e) => setOverrideSlots((prev) => ({ ...prev, [slot]: e.target.value }))}
                    className="w-full border border-[#E2E8F0] dark:border-[#1E3557] px-2.5 py-1.5"
                  >
                    <option value="">Default Base Slot</option>
                    {overridesCatalog
                      .filter((o) => o.slot === slot)
                      .map((o) => (
                        <option key={o.overrideKey} value={o.overrideKey}>
                          {o.name} ({o.overrideKey})
                        </option>
                      ))}
                  </select>
                </label>
              ))}
            </div>
          </div>

          <button type="submit" className="cursor-pointer rounded bg-[#FF7900] font-semibold hover:bg-[#E06A00] px-5 py-2.5 uppercase text-[#102544] sm:col-span-2">
            Save Client Template &amp; Override Assignment
          </button>
        </form>
      ) : null}

      {subTab === "requirements" ? (
        <div className="space-y-5 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await adminApiFetch<{ error?: string }>(
                `/api/super-admin/tenants/${tenantId}/requirements`,
                {
                  method: "POST",
                  body: JSON.stringify({
                    title: reqTitle,
                    requirementsSummary: reqSummary,
                    approvalStatus: reqApprovalStatus,
                    approvalRef: reqApprovalRef,
                    internalNotes: reqInternalNotes,
                  }),
                }
              );
              onMessage(res.ok ? "Requirement revision appended cleanly." : (res.data.error ?? "Failed."));
              if (res.ok) {
                setReqTitle("");
                setReqSummary("");
                setReqApprovalRef("");
                setReqInternalNotes("");
                await loadWorkspace();
              }
            }}
            className="grid gap-3 border border-[#E2E8F0] dark:border-[#1E3557] p-4 sm:grid-cols-2"
          >
            <h3 className="font-semibold uppercase text-[#102544] dark:text-[#F8FAFC] sm:col-span-2">
              Record Original Brief / Append Revision (Never Overwrites Prior Approvals)
            </h3>
            <input required value={reqTitle} onChange={(e) => setReqTitle(e.target.value)} placeholder="Revision title" className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2" />
            <div className="flex gap-2">
              <select value={reqApprovalStatus} onChange={(e) => setReqApprovalStatus(e.target.value)} className="border border-[#E2E8F0] dark:border-[#1E3557] px-2.5 py-2">
                <option value="draft">draft</option>
                <option value="pending_approval">pending_approval</option>
                <option value="approved">approved</option>
              </select>
              <input value={reqApprovalRef} onChange={(e) => setReqApprovalRef(e.target.value)} placeholder="Approval ref (e.g. WA-102)" className="flex-1 border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2" />
            </div>
            <textarea required value={reqSummary} onChange={(e) => setReqSummary(e.target.value)} placeholder="Client requirements summary..." rows={2} className="border border-[#E2E8F0] dark:border-[#1E3557] p-2 sm:col-span-2" />
            <input value={reqInternalNotes} onChange={(e) => setReqInternalNotes(e.target.value)} placeholder="Internal agency developer notes (Super Admin only)" className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2 sm:col-span-2" />
            <button type="submit" className="cursor-pointer rounded bg-[#102544] hover:bg-[#1E3557] dark:bg-[#FF7900] dark:hover:bg-[#E06A00] px-4 py-2 uppercase font-semibold text-white dark:text-[#102544] sm:col-span-2">
              Append Requirement Revision
            </button>
          </form>

          <div className="space-y-2">
            {ws.requirements.map((r) => (
              <div key={r.id} className="border border-[#E2E8F0] dark:border-[#1E3557] bg-[#F8FAFC] dark:bg-[#0B1220] p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-[#102544] dark:text-[#F8FAFC]">
                    Revision #{r.revisionNumber} {r.isOriginal ? "· ORIGINAL BRIEF" : ""} — {r.title}
                  </p>
                  <span className="border border-[#E2E8F0] dark:border-[#1E3557] bg-white dark:bg-[#102544] px-2 py-0.5 text-[10px] uppercase">
                    {r.approvalStatus}
                  </span>
                </div>
                <p className="mt-1.5 text-[#64748B] dark:text-[#94A3B8]">{r.requirementsSummary}</p>
                {r.internalNotes ? (
                  <p className="mt-1.5 text-[11px] text-[#E06A00] dark:text-[#FF7900]">Internal Note: {r.internalNotes}</p>
                ) : null}
                <p className="mt-1 text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  Recorded: {r.createdAt} {r.approvalRef ? `· Approval Ref: ${r.approvalRef}` : ""}
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {subTab === "crs" ? (
        <ChangeRequestsPanel tenantsList={[ws.tenant]} scopedTenantId={ws.tenant.id} onMessage={onMessage} />
      ) : null}

      {subTab === "documents" ? (
        <div className="space-y-4 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!docFile) return;
              const fd = new FormData();
              fd.set("docKind", docKind);
              fd.set("file", docFile);
              const res = await adminApiFetch<{ error?: string }>(
                `/api/super-admin/tenants/${tenantId}/documents`,
                { method: "POST", body: fd }
              );
              onMessage(res.ok ? "Private R2 document uploaded." : (res.data.error ?? "Upload failed."));
              if (res.ok) {
                setDocFile(null);
                await loadWorkspace();
              }
            }}
            className="flex flex-wrap items-center gap-3 border border-[#E2E8F0] dark:border-[#1E3557] p-4"
          >
            <select value={docKind} onChange={(e) => setDocKind(e.target.value)} className="border border-[#E2E8F0] dark:border-[#1E3557] px-3 py-2">
              <option value="requirement_brief">requirement_brief</option>
              <option value="design_reference">design_reference</option>
              <option value="screenshot">screenshot</option>
              <option value="approval_proof">approval_proof</option>
              <option value="cr_attachment">cr_attachment</option>
            </select>
            <input type="file" accept=".pdf,image/png,image/jpeg,image/webp,image/avif" onChange={(e) => setDocFile(e.target.files?.[0] ?? null)} className="text-xs" />
            <button type="submit" disabled={!docFile} className="cursor-pointer rounded bg-[#102544] hover:bg-[#1E3557] dark:bg-[#FF7900] dark:hover:bg-[#E06A00] px-4 py-2 uppercase font-semibold text-white dark:text-[#102544] disabled:opacity-50">
              Upload to Private R2
            </button>
          </form>

          <ul className="divide-y divide-[#E2E8F0] dark:divide-[#1E3557] border border-[#E2E8F0] dark:border-[#1E3557]">
            {ws.privateDocuments.map((d) => (
              <li key={d.id} className="flex items-center justify-between p-3">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#E06A00] dark:text-[#FF7900]" />
                  <div>
                    <p className="font-medium">{d.fileName}</p>
                    <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{d.docKind} · {d.mimeType} · {d.sizeBytes} bytes</p>
                  </div>
                </div>
                <a
                  href={`/api/super-admin/tenants/${tenantId}/documents/${d.id}`}
                  className="border border-[#E2E8F0] dark:border-[#1E3557] px-2.5 py-1 text-[11px] hover:border-[#FF7900]"
                >
                  Download Private
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {subTab === "deployments" ? (
        <ul className="divide-y divide-[#E2E8F0] dark:divide-[#1E3557] border border-[#E2E8F0] dark:border-[#1E3557] text-xs">
          {ws.deployments.length === 0 ? (
            <li className="p-4 text-[#64748B] dark:text-[#94A3B8]">No deployment records linked to this tenant yet.</li>
          ) : (
            ws.deployments.map((d) => (
              <li key={d.id} className="p-3">
                <strong>[{d.environment}]</strong> {d.deploymentRef}{" "}
                <span className="font-mono text-[#64748B] dark:text-[#94A3B8]">({d.gitCommitSha})</span> · {d.deployedAt}
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
