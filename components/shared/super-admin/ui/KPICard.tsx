"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { StatusBadge, type StatusTone } from "./StatusBadge";

export interface KPICardProps {
  label: string;
  value: string | number;
  sublabel: string;
  badgeText?: string;
  badgeTone?: StatusTone;
  icon: React.ComponentType<{ className?: string }>;
  onClick?: () => void;
  className?: string;
}

export function KPICard({
  label,
  value,
  sublabel,
  badgeText,
  badgeTone = "success",
  icon: Icon,
  onClick,
  className,
}: KPICardProps) {
  const interactive = Boolean(onClick);
  return (
    <article
      data-component-id="card-elevated"
      data-component-type="card"
      data-component-variant="elevated"
      onClick={onClick}
      className={cn(
        "flex h-full flex-col justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white p-4 transition-colors dark:border-[#1E3557] dark:bg-[#102544]",
        interactive && "cursor-pointer hover:border-[#FF7900]",
        className
      )}
    >
      <header className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium leading-4 tracking-[0.1px] text-[#64748B] dark:text-[#94A3B8]">
          {label}
        </span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-[#F1F5F9] text-[#102544] dark:bg-[#1E3557] dark:text-[#F8FAFC]">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </header>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[24px] font-semibold leading-8 tracking-[-0.4px] text-[#102544] tabular-nums dark:text-[#F8FAFC]">
          {value}
        </p>
        {badgeText ? (
          <StatusBadge label={badgeText} tone={badgeTone} showDot={false} className="tabular-nums" />
        ) : null}
      </div>
      <p className="text-[13px] leading-[18px] text-[#64748B] dark:text-[#94A3B8]">
        {sublabel}
      </p>
    </article>
  );
}
