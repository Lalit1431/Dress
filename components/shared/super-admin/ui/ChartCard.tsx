"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function ChartCard({
  title,
  subtitle,
  rightSlot,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <article
      className={cn(
        "flex flex-col justify-between gap-5 rounded-lg border border-[#E2E8F0] bg-white p-6 dark:border-[#1E3557] dark:bg-[#102544]",
        className
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-semibold leading-6 tracking-[-0.1px] text-[#102544] dark:text-[#F8FAFC]">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 text-[13px] leading-[18px] text-[#64748B] dark:text-[#94A3B8]">
              {subtitle}
            </p>
          ) : null}
        </div>
        {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
      </header>
      <div className="flex-1">{children}</div>
    </article>
  );
}
