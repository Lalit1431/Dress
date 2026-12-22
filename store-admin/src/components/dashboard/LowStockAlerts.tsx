"use client";

import React from "react";
import { CheckCircle2 } from "lucide-react";
import { adminTheme } from "@/components/ui/admin-theme";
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
    <article className={`${adminTheme.card} flex flex-col justify-between gap-4 p-4 lg:col-span-3`}>
      <header className="flex items-center justify-between gap-2">
        <h3 className={adminTheme.sectionHeading}>
          {t.lowStockAlerts}
        </h3>
        <span className={`${adminTheme.badgeWarning} tabular-nums`}>
          {lowStockCount} items
        </span>
      </header>

      {!inventoryAllowed ? (
        <p className={adminTheme.mutedText}>
          Inventory access is restricted for your role or package.
        </p>
      ) : lowItems.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-4 text-center">
          <CheckCircle2 className="h-5 w-5 text-[#16A34A]" aria-hidden="true" />
          <p className={adminTheme.mutedText}>
            All tracked inventory levels are healthy.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {lowItems.map((item) => (
            <li
              key={item.id}
              className={`${adminTheme.subSurface} flex items-center justify-between gap-2 p-2.5`}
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
                className={adminTheme.compactButton}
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
