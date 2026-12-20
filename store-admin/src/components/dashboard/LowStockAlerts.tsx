"use client";

import React from "react";
import { CheckCircle2 } from "lucide-react";
import { DASHBOARD_COPY, type DashboardLang, type StoreAdminTab } from "./types";

export interface LowStockAlertItem {
  id: string;
  productName: string;
  sku: string;
  quantity: number;
  lowStockThreshold: number;
}

export interface LowStockAlertsProps {
  lang: DashboardLang;
  items: LowStockAlertItem[];
  lowStockCount: number;
  inventoryAllowed: boolean;
  onSelectTab: (tab: StoreAdminTab) => void;
}

export function LowStockAlerts({
  lang,
  items,
  lowStockCount,
  inventoryAllowed,
  onSelectTab,
}: LowStockAlertsProps) {
  const t = DASHBOARD_COPY[lang];
  const lowItems = items
    .filter((item) => item.quantity <= item.lowStockThreshold)
    .slice(0, 4);

  return (
    <article className="flex flex-col justify-between gap-4 rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] p-4 dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-3">
      <header className="flex items-center justify-between gap-2">
        <h3 className="text-[16px] font-semibold leading-[24px] tracking-[-0.1px] text-[#0F172A] dark:text-[#F8FAFC]">
          {t.lowStockAlerts}
        </h3>
        <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#0F172A]">
          {lowStockCount} items
        </span>
      </header>

      {!inventoryAllowed ? (
        <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
          Inventory access is restricted for your role or package.
        </p>
      ) : lowItems.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-4 text-center">
          <CheckCircle2 className="h-5 w-5 text-[#16A34A]" aria-hidden="true" />
          <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
            All tracked inventory levels are healthy.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {lowItems.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-[#1E293B] dark:bg-[#0B1120]"
            >
              <div className="min-w-0">
                <p className="truncate text-[12px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                  {item.sku} • {item.productName}
                </p>
                <p className="text-[12px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                  {item.quantity} units left
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectTab("inventory")}
                className="shrink-0 cursor-pointer rounded-[6px] border border-[#E2E8F0] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] dark:border-[#1E293B] dark:bg-[#1E293B] dark:text-[#F8FAFC]"
              >
                {t.restock}
              </button>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
