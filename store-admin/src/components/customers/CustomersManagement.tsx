"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  RefreshCw,
  Search,
  ShieldBan,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { AdminCustomerListItem } from "@shared/contracts/customer-auth";
import { adminApiFetch } from "@/components/clientApi";
import { adminTheme } from "@/components/ui/admin-theme";
import type { DashboardLang } from "@/components/dashboard/types";

interface CustomersManagementProps {
  lang: DashboardLang;
  canWrite: boolean;
}

interface PaginationState {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

const COPY = {
  en: {
    title: "Customers",
    subtitle: "View registered storefront customer accounts and manage account access.",
    searchPlaceholder: "Search by name, email, or mobile...",
    allStatuses: "All Statuses",
    active: "Active",
    suspended: "Suspended",
    refresh: "Refresh",
    name: "Customer",
    email: "Email",
    mobile: "Mobile",
    registered: "Registered",
    lastLogin: "Last Login",
    status: "Status",
    actions: "Actions",
    never: "Never",
    view: "Details",
    suspend: "Suspend",
    activate: "Activate",
    verified: "Email Verified",
    unverified: "Email Unverified",
    loading: "Loading customer accounts...",
    empty: "No customer accounts match your filters yet.",
    emptyHint: "Registered storefront customers will appear here automatically.",
    detailTitle: "Customer Details",
    revokeNote:
      "Suspending this account immediately revokes all active customer sessions and prevents sign-in until reactivated.",
    showing: "Showing",
    of: "of",
    customersLabel: "customers",
    prev: "Previous",
    next: "Next",
    close: "Close",
    noOrdersNote: "Order history will appear here once online order management is enabled.",
    statusUpdatedActive: "Customer account reactivated.",
    statusUpdatedSuspended: "Customer account suspended and active sessions revoked.",
  },
  mr: {
    title: "ग्राहक",
    subtitle: "स्टोअरफ्रंटवर नोंदणीकृत ग्राहक खाती पहा आणि प्रवेश स्थिती व्यवस्थापित करा.",
    searchPlaceholder: "नाव, ईमेल किंवा मोबाईलने शोधा...",
    allStatuses: "सर्व स्थिती",
    active: "सक्रिय",
    suspended: "निलंबित",
    refresh: "रिफ्रेश",
    name: "ग्राहक",
    email: "ईमेल",
    mobile: "मोबाईल",
    registered: "नोंदणी दिनांक",
    lastLogin: "शेवटचे लॉगिन",
    status: "स्थिती",
    actions: "कृती",
    never: "कधीही नाही",
    view: "तपशील",
    suspend: "निलंबित करा",
    activate: "सक्रिय करा",
    verified: "ईमेल सत्यापित",
    unverified: "ईमेल असत्यापित",
    loading: "ग्राहक खाती लोड होत आहेत...",
    empty: "सध्या कोणतीही ग्राहक खाती आढळली नाहीत.",
    emptyHint: "नोंदणीकृत ग्राहक येथे आपोआप दिसतील.",
    detailTitle: "ग्राहक तपशील",
    revokeNote:
      "हे खाते निलंबित केल्यास सर्व सक्रिय ग्राहक सेशन्स लगेच बंद होतात आणि पुन्हा सक्रिय होईपर्यंत लॉगिन थांबते.",
    showing: "दाखवत आहे",
    of: "पैकी",
    customersLabel: "ग्राहक",
    prev: "मागील",
    next: "पुढील",
    close: "बंद करा",
    noOrdersNote: "ऑनलाइन ऑर्डर व्यवस्थापन सुरू झाल्यावर ऑर्डर इतिहास येथे दिसेल.",
    statusUpdatedActive: "ग्राहक खाते पुन्हा सक्रिय केले.",
    statusUpdatedSuspended: "ग्राहक खाते निलंबित केले आणि सक्रिय सेशन्स रद्द केले.",
  },
} as const;

function formatDateTime(iso: string | null, lang: DashboardLang, fallback: string): string {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  return new Intl.DateTimeFormat(lang === "mr" ? "mr-IN" : "en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function CustomersManagement({ lang, canWrite }: CustomersManagementProps) {
  const t = COPY[lang];
  const [items, setItems] = useState<AdminCustomerListItem[]>([]);
  const [pagination, setPagination] = useState<PaginationState>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
  });
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "suspended">("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminCustomerListItem | null>(null);
  const [mutatingId, setMutatingId] = useState<string | null>(null);

  const fetchCustomers = useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "20",
      ...(appliedSearch ? { search: appliedSearch } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
    });
    return adminApiFetch<{
      ok?: boolean;
      items?: AdminCustomerListItem[];
      pagination?: PaginationState;
      error?: string;
    }>(`/api/store-admin/customers?${qs.toString()}`);
  }, [appliedSearch, page, statusFilter]);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchCustomers();
    setLoading(false);
    if (!res.ok) {
      setError(res.data.error || "Unable to load customers.");
      return;
    }
    setItems(res.data.items ?? []);
    if (res.data.pagination) {
      setPagination(res.data.pagination);
    }
  }, [fetchCustomers]);

  useEffect(() => {
    let cancelled = false;
    void fetchCustomers().then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (!res.ok) {
        setError(res.data.error || "Unable to load customers.");
        return;
      }
      setItems(res.data.items ?? []);
      if (res.data.pagination) {
        setPagination(res.data.pagination);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchCustomers]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleToggleStatus = async (customer: AdminCustomerListItem) => {
    if (!canWrite) return;
    const nextStatus = customer.accountStatus === "active" ? "suspended" : "active";
    setMutatingId(customer.id);
    setError(null);
    setNotice(null);

    const res = await adminApiFetch<{
      ok?: boolean;
      customer?: AdminCustomerListItem;
      revokedSessionsCount?: number;
      error?: string;
    }>(`/api/store-admin/customers/${encodeURIComponent(customer.id)}`, {
      method: "PATCH",
      body: JSON.stringify({ accountStatus: nextStatus }),
    });

    setMutatingId(null);
    if (!res.ok || !res.data.customer) {
      setError(res.data.error || "Unable to update customer status.");
      return;
    }

    const updated = res.data.customer;
    setItems((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    if (selected?.id === updated.id) {
      setSelected(updated);
    }
    setNotice(
      nextStatus === "suspended"
        ? `${t.statusUpdatedSuspended}${
            typeof res.data.revokedSessionsCount === "number" && res.data.revokedSessionsCount > 0
              ? ` (${res.data.revokedSessionsCount})`
              : ""
          }`
        : t.statusUpdatedActive
    );
  };

  return (
    <div className="space-y-4">
      <div className={`${adminTheme.cardPadded} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#FFEDD5] text-[#EA580C] dark:bg-[#F97316]/20 dark:text-[#FDBA74]">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className={adminTheme.pageHeading}>{t.title}</h2>
            <p className={`${adminTheme.mutedText} mt-0.5`}>{t.subtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadCustomers()}
          disabled={loading}
          className={adminTheme.secondaryButton}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>{t.refresh}</span>
        </button>
      </div>

      {error ? <div className={adminTheme.alertError}>{error}</div> : null}
      {notice ? <div className={adminTheme.alertSuccess}>{notice}</div> : null}

      <div className={`${adminTheme.cardPadded} flex flex-wrap items-center gap-3`}>
        <form onSubmit={handleSearchSubmit} className="relative min-w-[240px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              if (!e.target.value.trim() && appliedSearch) {
                setPage(1);
                setAppliedSearch("");
              }
            }}
            placeholder={t.searchPlaceholder}
            className={`${adminTheme.input} pl-9`}
          />
        </form>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value as "" | "active" | "suspended");
          }}
          aria-label={t.status}
          className={`${adminTheme.select} w-auto min-w-[160px]`}
        >
          <option value="">{t.allStatuses}</option>
          <option value="active">{t.active}</option>
          <option value="suspended">{t.suspended}</option>
        </select>
        <button
          type="button"
          onClick={() => {
            setPage(1);
            setAppliedSearch(searchInput.trim());
          }}
          className={adminTheme.primaryButton}
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span>Search</span>
        </button>
      </div>

      <div className={adminTheme.tableWrapper}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-[13px]">
            <thead className={adminTheme.tableHead}>
              <tr>
                <th className="px-4 py-3">{t.name}</th>
                <th className="px-4 py-3">{t.email}</th>
                <th className="px-4 py-3">{t.mobile}</th>
                <th className="px-4 py-3">{t.registered}</th>
                <th className="px-4 py-3">{t.lastLogin}</th>
                <th className="px-4 py-3">{t.status}</th>
                <th className="px-4 py-3 text-right">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#64748B] dark:text-[#94A3B8]">
                    {t.loading}
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center">
                    <p className="font-medium text-[#0F172A] dark:text-[#F8FAFC]">{t.empty}</p>
                    <p className={`${adminTheme.mutedText} mt-1`}>{t.emptyHint}</p>
                  </td>
                </tr>
              ) : (
                items.map((c) => {
                  const isSuspended = c.accountStatus === "suspended";
                  return (
                    <tr key={c.id} className={adminTheme.tableRow}>
                      <td className="px-4 py-3 font-medium">{c.fullName}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col">
                          <span>{c.email}</span>
                          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            {c.emailVerified ? t.verified : t.unverified}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 tabular-nums">{c.mobile || "—"}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {formatDateTime(c.createdAt, lang, "—")}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {formatDateTime(c.lastLoginAt, lang, t.never)}
                      </td>
                      <td className="px-4 py-3">
                        <span className={isSuspended ? adminTheme.badgeDanger : adminTheme.badgeSuccess}>
                          {isSuspended ? t.suspended : t.active}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelected(c)}
                            className={adminTheme.compactButton}
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t.view}</span>
                          </button>
                          {canWrite ? (
                            <button
                              type="button"
                              disabled={mutatingId === c.id}
                              onClick={() => void handleToggleStatus(c)}
                              className={
                                isSuspended
                                  ? adminTheme.compactButton
                                  : adminTheme.dangerCompactButton
                              }
                            >
                              {isSuspended ? (
                                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ShieldBan className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>{isSuspended ? t.activate : t.suspend}</span>
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] px-4 py-3 text-[12px] text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
          <span>
            {t.showing} <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{items.length}</strong>{" "}
            {t.of} <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{pagination.total}</strong>{" "}
            {t.customersLabel}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className={adminTheme.compactButton}
            >
              {t.prev}
            </button>
            <span className="tabular-nums">
              {pagination.page} / {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              className={adminTheme.compactButton}
            >
              {t.next}
            </button>
          </div>
        </div>
      </div>

      {selected ? (
        <div
          className={adminTheme.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label={t.detailTitle}
          onClick={() => setSelected(null)}
        >
          <div
            className={`${adminTheme.modalPanel} max-w-lg`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={adminTheme.modalHeader}>
              <div>
                <h3 className="text-[16px] font-semibold">{t.detailTitle}</h3>
                <p className="text-[12px] text-[#94A3B8]">{selected.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label={t.close}
                className="cursor-pointer rounded-[6px] p-1 text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto p-6 text-[13px]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[16px] font-semibold">{selected.fullName}</p>
                  <p className={adminTheme.mutedText}>{selected.email}</p>
                </div>
                <span
                  className={
                    selected.accountStatus === "suspended"
                      ? adminTheme.badgeDanger
                      : adminTheme.badgeSuccess
                  }
                >
                  {selected.accountStatus === "suspended" ? t.suspended : t.active}
                </span>
              </div>

              <div className={`${adminTheme.subSurface} grid grid-cols-1 gap-3 p-4 sm:grid-cols-2`}>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
                    {t.mobile}
                  </p>
                  <p className="mt-0.5 font-medium tabular-nums">{selected.mobile || "—"}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
                    Email Status
                  </p>
                  <p className="mt-0.5 inline-flex items-center gap-1 font-medium">
                    <CheckCircle2
                      className={`h-3.5 w-3.5 ${selected.emailVerified ? "text-[#16A34A]" : "text-[#94A3B8]"}`}
                      aria-hidden="true"
                    />
                    <span>{selected.emailVerified ? t.verified : t.unverified}</span>
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
                    {t.registered}
                  </p>
                  <p className="mt-0.5 tabular-nums">{formatDateTime(selected.createdAt, lang, "—")}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
                    {t.lastLogin}
                  </p>
                  <p className="mt-0.5 tabular-nums">{formatDateTime(selected.lastLoginAt, lang, t.never)}</p>
                </div>
              </div>

              <div className={adminTheme.alertInfo}>{t.noOrdersNote}</div>
              {selected.accountStatus === "active" && canWrite ? (
                <p className={adminTheme.mutedText}>{t.revokeNote}</p>
              ) : null}
            </div>

            <div className={adminTheme.modalFooter}>
              {canWrite ? (
                <button
                  type="button"
                  disabled={mutatingId === selected.id}
                  onClick={() => void handleToggleStatus(selected)}
                  className={
                    selected.accountStatus === "active"
                      ? adminTheme.dangerCompactButton
                      : adminTheme.accentButton
                  }
                >
                  {selected.accountStatus === "active" ? t.suspend : t.activate}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setSelected(null)}
                className={adminTheme.secondaryButton}
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
