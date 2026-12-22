"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Eye, RefreshCw, Search, ShoppingCart, X } from "lucide-react";
import {
  VALID_FULFILLMENT_TRANSITIONS,
  formatPaiseToINR,
  type OrderDetailView,
  type OrderFulfillmentStatus,
  type OrderSummaryView,
} from "@shared/contracts/payments";
import { adminApiFetch } from "@/components/clientApi";
import { adminTheme } from "@/components/ui/admin-theme";
import type { DashboardLang } from "@/components/dashboard/types";

interface OrdersManagementProps {
  lang: DashboardLang;
  canWrite: boolean;
}

function csvSafeCell(value: unknown): string {
  const s = String(value ?? "");
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function paymentBadge(status: string): string {
  if (status === "captured") return adminTheme.badgeSuccess;
  if (status === "refunded" || status === "partially_refunded") return adminTheme.badgeAccent;
  if (status === "failed" || status === "reconciliation_required") return adminTheme.badgeDanger;
  return adminTheme.badgeWarning;
}

export function OrdersManagement({ lang, canWrite }: OrdersManagementProps) {
  const [items, setItems] = useState<OrderSummaryView[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [fulfillmentFilter, setFulfillmentFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [detail, setDetail] = useState<OrderDetailView | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchOrders = useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "20",
      ...(appliedSearch ? { search: appliedSearch } : {}),
      ...(paymentFilter ? { paymentStatus: paymentFilter } : {}),
      ...(fulfillmentFilter ? { fulfillmentStatus: fulfillmentFilter } : {}),
      ...(dateFrom ? { dateFrom } : {}),
      ...(dateTo ? { dateTo } : {}),
    });
    return adminApiFetch<{
      ok?: boolean;
      items?: OrderSummaryView[];
      pagination?: { page: number; pageSize: number; total: number; totalPages: number };
      error?: string;
    }>(`/api/store-admin/orders?${qs.toString()}`);
  }, [appliedSearch, dateFrom, dateTo, fulfillmentFilter, page, paymentFilter]);

  useEffect(() => {
    let cancelled = false;
    void fetchOrders().then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (!res.ok) {
        setError(res.data.error || "Unable to load orders.");
        return;
      }
      setItems(res.data.items ?? []);
      if (res.data.pagination) setPagination(res.data.pagination);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchOrders]);

  const reload = async () => {
    setLoading(true);
    setError(null);
    const res = await fetchOrders();
    setLoading(false);
    if (!res.ok) {
      setError(res.data.error || "Unable to load orders.");
      return;
    }
    setItems(res.data.items ?? []);
    if (res.data.pagination) setPagination(res.data.pagination);
  };

  const openDetail = async (orderId: string) => {
    setError(null);
    const res = await adminApiFetch<{ ok?: boolean; order?: OrderDetailView; error?: string }>(
      `/api/store-admin/orders/${encodeURIComponent(orderId)}`
    );
    if (!res.ok || !res.data.order) {
      setError(res.data.error || "Unable to load order details.");
      return;
    }
    setDetail(res.data.order);
  };

  const updateFulfillment = async (orderId: string, nextStatus: OrderFulfillmentStatus) => {
    setBusyId(orderId);
    setError(null);
    setNotice(null);
    const res = await adminApiFetch<{ ok?: boolean; order?: OrderDetailView; error?: string }>(
      `/api/store-admin/orders/${encodeURIComponent(orderId)}/fulfillment`,
      { method: "PATCH", body: JSON.stringify({ fulfillmentStatus: nextStatus }) }
    );
    setBusyId(null);
    if (!res.ok || !res.data.order) {
      setError(res.data.error || "Failed to update fulfillment status.");
      return;
    }
    setDetail(res.data.order);
    setItems((prev) =>
      prev.map((o) => (o.id === res.data.order!.id ? res.data.order! : o))
    );
    setNotice(`Order fulfillment updated to ${nextStatus.replace(/_/g, " ")}.`);
  };

  const reconcileOrder = async (orderId: string) => {
    setBusyId(orderId);
    setError(null);
    setNotice(null);
    const res = await adminApiFetch<{ ok?: boolean; order?: OrderDetailView; error?: string }>(
      `/api/store-admin/orders/${encodeURIComponent(orderId)}/reconcile`,
      { method: "POST" }
    );
    setBusyId(null);
    if (!res.ok || !res.data.order) {
      setError(res.data.error || "Reconciliation failed.");
      return;
    }
    setDetail(res.data.order);
    setItems((prev) => prev.map((o) => (o.id === res.data.order!.id ? res.data.order! : o)));
    setNotice("Order reconciled against Razorpay.");
  };

  const exportCsv = () => {
    const headers = [
      "Order Number",
      "Date",
      "Customer",
      "Email",
      "Items",
      "Total INR",
      "Payment Status",
      "Fulfillment Status",
      "Razorpay Payment ID",
      "City",
      "State",
    ];
    const rows = items.map((o) => [
      o.orderNumber,
      o.createdAt,
      o.customerName,
      o.customerEmail,
      o.items.map((i) => `${i.productName} (${i.colorName}/${i.size}) x${i.quantity}`).join("; "),
      (o.totalPaise / 100).toFixed(2),
      o.paymentStatus,
      o.fulfillmentStatus,
      o.razorpayPaymentId ?? "",
      o.shippingAddress.city,
      o.shippingAddress.state,
    ]);
    const csv = [headers, ...rows].map((r) => r.map(csvSafeCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className={`${adminTheme.cardPadded} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#FFEDD5] text-[#EA580C] dark:bg-[#F97316]/20 dark:text-[#FDBA74]">
            <ShoppingCart className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className={adminTheme.pageHeading}>
              {lang === "mr" ? "ऑर्डर्स व्यवस्थापन" : "Orders"}
            </h2>
            <p className={`${adminTheme.mutedText} mt-0.5`}>
              Real verified orders with separate payment and fulfillment statuses.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={exportCsv}
            className={adminTheme.secondaryButton}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button type="button" onClick={() => void reload()} className={adminTheme.secondaryButton}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error ? <div className={adminTheme.alertError}>{error}</div> : null}
      {notice ? <div className={adminTheme.alertSuccess}>{notice}</div> : null}

      <div className={`${adminTheme.cardPadded} flex flex-wrap items-center gap-2.5`}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setAppliedSearch(search.trim());
          }}
          className="relative min-w-[200px] flex-1"
        >
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Order #, customer, email, or payment ID..."
            className={`${adminTheme.input} pl-9`}
          />
        </form>
        <select
          value={paymentFilter}
          onChange={(e) => {
            setPage(1);
            setPaymentFilter(e.target.value);
          }}
          className={`${adminTheme.select} w-auto min-w-[150px]`}
        >
          <option value="">All Payments</option>
          <option value="pending">Pending</option>
          <option value="authorized">Authorized</option>
          <option value="captured">Captured / Paid</option>
          <option value="failed">Failed</option>
          <option value="partially_refunded">Partially Refunded</option>
          <option value="refunded">Refunded</option>
          <option value="reconciliation_required">Reconciliation Required</option>
        </select>
        <select
          value={fulfillmentFilter}
          onChange={(e) => {
            setPage(1);
            setFulfillmentFilter(e.target.value);
          }}
          className={`${adminTheme.select} w-auto min-w-[160px]`}
        >
          <option value="">All Fulfillment</option>
          <option value="pending_confirmation">Pending Confirmation</option>
          <option value="confirmed">Confirmed</option>
          <option value="processing">Processing</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setPage(1);
            setDateFrom(e.target.value);
          }}
          className={`${adminTheme.input} w-auto`}
          aria-label="From date"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setPage(1);
            setDateTo(e.target.value);
          }}
          className={`${adminTheme.input} w-auto`}
          aria-label="To date"
        />
      </div>

      <div className={adminTheme.tableWrapper}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left text-[13px]">
            <thead className={adminTheme.tableHead}>
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Fulfillment</th>
                <th className="px-4 py-3">Payment Ref</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[#64748B]">
                    Loading orders...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[#64748B]">
                    No orders found yet. Verified storefront orders will appear here.
                  </td>
                </tr>
              ) : (
                items.map((o) => (
                  <tr key={o.id} className={adminTheme.tableRow}>
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold">{o.orderNumber}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {new Date(o.createdAt).toLocaleDateString("en-IN")}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{o.customerName}</p>
                      <p className="text-[11px] text-[#64748B]">{o.shippingAddress.city || o.customerEmail}</p>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{o.itemCount} unit(s)</td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      {formatPaiseToINR(o.totalPaise)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={paymentBadge(o.paymentStatus)}>
                        {o.paymentStatus.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={adminTheme.badgeNeutral}>
                        {o.fulfillmentStatus.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      {o.razorpayPaymentId || "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void openDetail(o.id)}
                        className={adminTheme.compactButton}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Details</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-[#E2E8F0] px-4 py-3 text-[12px] text-[#64748B] dark:border-[#1E293B]">
          <span>
            {items.length} of {pagination.total} order(s)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className={adminTheme.compactButton}
            >
              Prev
            </button>
            <span>
              {pagination.page} / {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              className={adminTheme.compactButton}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {detail ? (
        <div
          className={adminTheme.modalBackdrop}
          role="dialog"
          aria-modal="true"
          onClick={() => setDetail(null)}
        >
          <div
            className={`${adminTheme.modalPanel} max-w-2xl`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={adminTheme.modalHeader}>
              <div>
                <h3 className="font-mono text-[16px] font-semibold">{detail.orderNumber}</h3>
                <p className="text-[12px] text-[#94A3B8]">
                  {new Date(detail.createdAt).toLocaleString("en-IN")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="cursor-pointer rounded p-1 text-[#94A3B8] hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto p-6 text-[13px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className={paymentBadge(detail.paymentStatus)}>
                  Payment: {detail.paymentStatus.replace(/_/g, " ")}
                </span>
                <span className={adminTheme.badgeNeutral}>
                  Fulfillment: {detail.fulfillmentStatus.replace(/_/g, " ")}
                </span>
              </div>

              <div className={`${adminTheme.subSurface} grid grid-cols-1 gap-3 p-4 sm:grid-cols-2`}>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-[#64748B]">Customer</p>
                  <p className="font-medium">{detail.customerName}</p>
                  <p className="text-[12px] text-[#64748B]">{detail.customerEmail}</p>
                  <p className="text-[12px] text-[#64748B]">{detail.customerMobile}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-[#64748B]">
                    Delivery Address
                  </p>
                  <p className="text-[12px]">
                    {detail.shippingAddress.addressLine1}
                    {detail.shippingAddress.addressLine2
                      ? `, ${detail.shippingAddress.addressLine2}`
                      : ""}
                    <br />
                    {detail.shippingAddress.city}, {detail.shippingAddress.state}{" "}
                    {detail.shippingAddress.postalCode}
                    <br />
                    {detail.shippingAddress.country}
                  </p>
                </div>
              </div>

              <div>
                <p className={`${adminTheme.groupHeading} mb-2`}>Order Items (Immutable Snapshot)</p>
                <div className="space-y-2">
                  {detail.items.map((it) => (
                    <div
                      key={it.id}
                      className="flex items-center justify-between gap-3 rounded-[8px] border border-[#E2E8F0] p-3 dark:border-[#1E293B]"
                    >
                      <div>
                        <p className="font-medium">{it.productName}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {it.colorName} · {it.size} · SKU: {it.variantSku || it.productSku}
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="text-[12px] text-[#64748B]">
                          {it.quantity} × {formatPaiseToINR(it.unitPricePaise)}
                        </p>
                        <p className="font-semibold">{formatPaiseToINR(it.lineTotalPaise)}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex justify-end text-[14px] font-semibold">
                  Total: {formatPaiseToINR(detail.totalPaise)}
                </div>
              </div>

              {canWrite ? (
                <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
                  {(VALID_FULFILLMENT_TRANSITIONS[detail.fulfillmentStatus] ?? []).map((next) => (
                    <button
                      key={next}
                      type="button"
                      disabled={busyId === detail.id}
                      onClick={() => void updateFulfillment(detail.id, next)}
                      className={adminTheme.compactButton}
                    >
                      Mark {next.replace(/_/g, " ")}
                    </button>
                  ))}
                  {detail.razorpayOrderId &&
                  (detail.paymentStatus === "pending" ||
                    detail.paymentStatus === "authorized" ||
                    detail.paymentStatus === "reconciliation_required") ? (
                    <button
                      type="button"
                      disabled={busyId === detail.id}
                      onClick={() => void reconcileOrder(detail.id)}
                      className={adminTheme.accentButton}
                    >
                      Reconcile with Razorpay
                    </button>
                  ) : null}
                </div>
              ) : null}

              <div>
                <p className={`${adminTheme.groupHeading} mb-2`}>Status History</p>
                <ul className="space-y-1.5 text-[12px]">
                  {detail.history.map((h) => (
                    <li
                      key={h.id}
                      className="flex items-start justify-between gap-3 rounded bg-[#F8FAFC] px-3 py-2 dark:bg-[#0B1120]"
                    >
                      <span>
                        <strong className="capitalize">{h.changeType}:</strong>{" "}
                        {h.fromStatus ? `${h.fromStatus} → ` : ""}
                        <strong>{h.toStatus}</strong>
                        {h.note ? ` — ${h.note}` : ""}
                      </span>
                      <span className="shrink-0 text-[11px] text-[#64748B]">
                        {new Date(h.createdAt).toLocaleString("en-IN")}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
