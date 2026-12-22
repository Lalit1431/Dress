"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CreditCard, RefreshCw, RotateCcw, X } from "lucide-react";
import {
  formatPaiseToINR,
  type PaymentTransactionView,
  type SalesSummaryContract,
} from "@shared/contracts/payments";
import { adminApiFetch } from "@/components/clientApi";
import { adminTheme } from "@/components/ui/admin-theme";
import type { DashboardLang } from "@/components/dashboard/types";

interface PaymentsManagementProps {
  lang: DashboardLang;
  canRefund: boolean;
}

export function PaymentsManagement({ lang, canRefund }: PaymentsManagementProps) {
  const [items, setItems] = useState<PaymentTransactionView[]>([]);
  const [summary, setSummary] = useState<SalesSummaryContract | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [refundTarget, setRefundTarget] = useState<PaymentTransactionView | null>(null);
  const [refundInr, setRefundInr] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundConfirmed, setRefundConfirmed] = useState(false);
  const [refundBusy, setRefundBusy] = useState(false);

  const fetchAll = useCallback(async () => {
    const [pRes, sRes] = await Promise.all([
      adminApiFetch<{ ok?: boolean; items?: PaymentTransactionView[]; error?: string }>(
        "/api/store-admin/payments"
      ),
      adminApiFetch<{ ok?: boolean; summary?: SalesSummaryContract }>(
        "/api/store-admin/sales/summary"
      ),
    ]);
    return { pRes, sRes };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchAll().then(({ pRes, sRes }) => {
      if (cancelled) return;
      setLoading(false);
      if (!pRes.ok) {
        setError(pRes.data.error || "Unable to load payment transactions.");
        return;
      }
      setItems(pRes.data.items ?? []);
      if (sRes.ok && sRes.data.summary) setSummary(sRes.data.summary);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchAll]);

  const reload = async () => {
    setLoading(true);
    setError(null);
    const { pRes, sRes } = await fetchAll();
    setLoading(false);
    if (!pRes.ok) {
      setError(pRes.data.error || "Unable to load payment transactions.");
      return;
    }
    setItems(pRes.data.items ?? []);
    if (sRes.ok && sRes.data.summary) setSummary(sRes.data.summary);
  };

  const openRefund = (tx: PaymentTransactionView) => {
    setRefundTarget(tx);
    setRefundInr((tx.refundablePaise / 100).toFixed(2));
    setRefundReason("");
    setRefundConfirmed(false);
    setError(null);
    setNotice(null);
  };

  const submitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget || !refundConfirmed) return;
    const amountPaise = Math.round(Number(refundInr) * 100);
    if (!Number.isFinite(amountPaise) || amountPaise <= 0 || amountPaise > refundTarget.refundablePaise) {
      setError("Enter a valid refund amount up to the refundable balance.");
      return;
    }
    setRefundBusy(true);
    setError(null);
    const res = await adminApiFetch<{ ok?: boolean; error?: string }>(
      `/api/store-admin/payments/${encodeURIComponent(refundTarget.id)}/refund`,
      {
        method: "POST",
        body: JSON.stringify({
          amountPaise,
          reason: refundReason.trim(),
          confirmed: true,
        }),
      }
    );
    setRefundBusy(false);
    if (!res.ok) {
      setError(res.data.error || "Refund request failed.");
      return;
    }
    setRefundTarget(null);
    setNotice(
      "Refund request submitted to Razorpay. Status updates to Refunded once Razorpay confirms processing."
    );
    await reload();
  };

  return (
    <div className="space-y-4">
      <div className={`${adminTheme.cardPadded} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#FFEDD5] text-[#EA580C] dark:bg-[#F97316]/20 dark:text-[#FDBA74]">
            <CreditCard className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className={adminTheme.pageHeading}>
              {lang === "mr" ? "पेमेंट्स आणि रिफंड्स" : "Payments & Refunds"}
            </h2>
            <p className={`${adminTheme.mutedText} mt-0.5`}>
              Verified Razorpay transactions and merchant-account refund controls.
            </p>
          </div>
        </div>
        <button type="button" onClick={() => void reload()} className={adminTheme.secondaryButton}>
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {summary ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className={adminTheme.cardPadded}>
              <p className="text-[11px] font-semibold uppercase text-[#64748B]">Captured Total</p>
              <p className="mt-1 text-[20px] font-semibold tabular-nums">
                {formatPaiseToINR(summary.capturedTotalPaise)}
              </p>
            </div>
            <div className={adminTheme.cardPadded}>
              <p className="text-[11px] font-semibold uppercase text-[#64748B]">Confirmed Refunds</p>
              <p className="mt-1 text-[20px] font-semibold tabular-nums">
                {formatPaiseToINR(summary.confirmedRefundsPaise)}
              </p>
            </div>
            <div className={adminTheme.cardPadded}>
              <p className="text-[11px] font-semibold uppercase text-[#64748B]">Net Captured</p>
              <p className="mt-1 text-[20px] font-semibold tabular-nums">
                {formatPaiseToINR(summary.netCapturedPaise)}
              </p>
            </div>
            <div className={adminTheme.cardPadded}>
              <p className="text-[11px] font-semibold uppercase text-[#64748B]">Paid / Pending</p>
              <p className="mt-1 text-[20px] font-semibold tabular-nums">
                {summary.paidOrders} / {summary.pendingPayments}
              </p>
            </div>
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{summary.disclaimer}</p>
        </div>
      ) : null}

      {error ? <div className={adminTheme.alertError}>{error}</div> : null}
      {notice ? <div className={adminTheme.alertSuccess}>{notice}</div> : null}

      <div className={adminTheme.tableWrapper}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] border-collapse text-left text-[13px]">
            <thead className={adminTheme.tableHead}>
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Razorpay Payment ID</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Refunded</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#64748B]">
                    Loading payments...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#64748B]">
                    No payment transactions recorded yet.
                  </td>
                </tr>
              ) : (
                items.map((tx) => (
                  <tr key={tx.id} className={adminTheme.tableRow}>
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold">{tx.orderNumber}</p>
                      <p className="text-[11px] text-[#64748B]">{tx.customerName}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      <p>{tx.razorpayPaymentId || "—"}</p>
                      <p className="text-[#64748B]">{tx.razorpayOrderId || ""}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      {formatPaiseToINR(tx.amountPaise)}
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {formatPaiseToINR(tx.refundedPaise)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          tx.status === "captured"
                            ? adminTheme.badgeSuccess
                            : tx.status === "refunded" || tx.status === "partially_refunded"
                              ? adminTheme.badgeAccent
                              : adminTheme.badgeWarning
                        }
                      >
                        {tx.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[12px] tabular-nums">
                      {new Date(tx.capturedAt ?? tx.createdAt).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canRefund &&
                      tx.refundablePaise > 0 &&
                      (tx.status === "captured" || tx.status === "partially_refunded") ? (
                        <button
                          type="button"
                          onClick={() => openRefund(tx)}
                          className={adminTheme.dangerCompactButton}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Refund</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#64748B]">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {refundTarget ? (
        <div
          className={adminTheme.modalBackdrop}
          role="dialog"
          aria-modal="true"
          onClick={() => setRefundTarget(null)}
        >
          <form
            onSubmit={(e) => void submitRefund(e)}
            className={`${adminTheme.modalPanel} max-w-md`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={adminTheme.modalHeader}>
              <div>
                <h3 className="text-[16px] font-semibold">Issue Refund</h3>
                <p className="font-mono text-[12px] text-[#94A3B8]">
                  {refundTarget.orderNumber} · {refundTarget.razorpayPaymentId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="cursor-pointer rounded p-1 text-[#94A3B8] hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-4 p-6 text-[13px]">
              <div className={adminTheme.alertInfo}>
                Refunds are issued directly through your merchant Razorpay account and do{" "}
                <strong>not</strong> automatically restock inventory.
              </div>
              <div>
                <label className={adminTheme.label}>
                  Refund Amount INR (Max {formatPaiseToINR(refundTarget.refundablePaise)})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  max={refundTarget.refundablePaise / 100}
                  required
                  value={refundInr}
                  onChange={(e) => setRefundInr(e.target.value)}
                  className={adminTheme.input}
                />
              </div>
              <div>
                <label className={adminTheme.label}>Reason</label>
                <input
                  type="text"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Customer cancellation / damaged item"
                  className={adminTheme.input}
                />
              </div>
              <label className="flex cursor-pointer items-start gap-2 text-[12px]">
                <input
                  type="checkbox"
                  checked={refundConfirmed}
                  onChange={(e) => setRefundConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#DC2626]"
                />
                <span>
                  I confirm I want to initiate a real Razorpay refund of{" "}
                  <strong>₹{refundInr || "0"}</strong>.
                </span>
              </label>
            </div>
            <div className={adminTheme.modalFooter}>
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className={adminTheme.secondaryButton}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={refundBusy || !refundConfirmed}
                className={adminTheme.dangerCompactButton}
              >
                {refundBusy ? "Submitting..." : "Confirm Refund"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
