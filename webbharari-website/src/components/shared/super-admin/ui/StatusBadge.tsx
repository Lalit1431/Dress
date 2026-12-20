"use client";

import React from "react";
import { cn } from "@/lib/utils";

export type StatusTone = "success" | "warning" | "error" | "neutral" | "accent" | "navy";

const TONE_MAP: Record<StatusTone, string> = {
  success: "bg-[#DCFCE7] text-[#102544] dark:bg-emerald-950/60 dark:text-emerald-200",
  warning: "bg-[#FEF3C7] text-[#102544] dark:bg-amber-950/60 dark:text-amber-200",
  error: "bg-[#FEE2E2] text-[#102544] dark:bg-rose-950/60 dark:text-rose-200",
  accent: "bg-[#FFF0E0] text-[#102544] dark:bg-orange-950/60 dark:text-orange-200",
  navy: "bg-[#102544] text-white dark:bg-[#1E3557] dark:text-[#F8FAFC]",
  neutral: "bg-[#F1F5F9] text-[#102544] dark:bg-[#1E3557] dark:text-[#F8FAFC]",
};

const DOT_MAP: Record<StatusTone, string> = {
  success: "bg-[#16A34A]",
  warning: "bg-[#D97706]",
  error: "bg-[#DC2626]",
  accent: "bg-[#FF7900]",
  navy: "bg-white",
  neutral: "bg-[#64748B]",
};

export function inferStatusTone(status: string): StatusTone {
  const s = status.trim().toLowerCase();
  if (
    s === "active" ||
    s === "verified" ||
    s === "published" ||
    s === "live" ||
    s === "completed" ||
    s === "approved" ||
    s === "captured" ||
    s === "healthy"
  ) {
    return "success";
  }
  if (
    s === "pending" ||
    s === "onboarding" ||
    s === "staging" ||
    s === "staging_review" ||
    s === "in_build" ||
    s === "deploying" ||
    s === "past_due" ||
    s === "in_development" ||
    s === "testing" ||
    s === "client_review" ||
    s === "ready_for_deployment"
  ) {
    return "warning";
  }
  if (
    s === "suspended" ||
    s === "failed" ||
    s === "error" ||
    s === "rejected" ||
    s === "cancelled" ||
    s === "disabled" ||
    s === "locked" ||
    s === "urgent"
  ) {
    return "error";
  }
  return "neutral";
}

export function StatusBadge({
  label,
  tone,
  showDot = true,
  className,
}: {
  label: string;
  tone?: StatusTone;
  showDot?: boolean;
  className?: string;
}) {
  const resolved = tone ?? inferStatusTone(label);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-4 tracking-[0.2px]",
        TONE_MAP[resolved],
        className
      )}
    >
      {showDot ? <span className={cn("h-1.5 w-1.5 rounded-full", DOT_MAP[resolved])} /> : null}
      <span>{label}</span>
    </span>
  );
}
