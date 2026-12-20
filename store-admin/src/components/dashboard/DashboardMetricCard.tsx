"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface DashboardMetricCardProps {
  title: string;
  value: string | number;
  badge?: string;
  badgeTone?: "success" | "warning" | "neutral";
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function DashboardMetricCard({
  title,
  value,
  badge,
  badgeTone = "neutral",
  subtitle,
  icon: Icon,
}: DashboardMetricCardProps) {
  const badgeClasses =
    badgeTone === "success"
      ? "bg-[#DCFCE7] text-[#0F172A]"
      : badgeTone === "warning"
        ? "bg-[#FEF3C7] text-[#0F172A]"
        : "bg-[#F1F5F9] text-[#64748B] dark:bg-[#1E293B] dark:text-[#94A3B8]";

  return (
    <article className="flex h-full flex-col justify-between gap-2 rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] p-4 dark:border-[#1E293B] dark:bg-[#0F172A]">
      <header className="flex items-center justify-between">
        <span className="text-[12px] font-medium leading-[16px] tracking-[0.1px] text-[#64748B] dark:text-[#94A3B8]">
          {title}
        </span>
        <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#F1F5F9] text-[#0F172A] dark:bg-[#1E293B] dark:text-[#F8FAFC]">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </header>

      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[24px] font-semibold leading-[32px] tracking-[-0.4px] tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
          {value}
        </p>
        {badge ? (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-semibold leading-[16px] tabular-nums",
              badgeClasses
            )}
          >
            {badge}
          </span>
        ) : null}
      </div>

      <p className="text-[13px] leading-[18px] text-[#64748B] dark:text-[#94A3B8]">
        {subtitle}
      </p>
    </article>
  );
}
