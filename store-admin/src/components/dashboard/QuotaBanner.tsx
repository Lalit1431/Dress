"use client";

import React from "react";
import { AlertTriangle, Mail, ShieldAlert } from "lucide-react";
import { UPGRADE_CONTACT_EMAIL, type DashboardLang } from "./types";

interface QuotaBannerProps {
  lang: DashboardLang;
  resourceLabel: string;
  usedLabel: string;
  limitLabel: string;
  remainingLabel: string;
  nearLimit: boolean;
  limitReached: boolean;
  overQuota: boolean;
  extraMessage?: string;
}

export function QuotaBanner({
  lang,
  resourceLabel,
  usedLabel,
  limitLabel,
  remainingLabel,
  nearLimit,
  limitReached,
  overQuota,
  extraMessage,
}: QuotaBannerProps) {
  if (!nearLimit && !limitReached && !overQuota && !extraMessage) {
    return null;
  }

  const isCritical = overQuota || limitReached || Boolean(extraMessage);

  return (
    <div
      role={isCritical ? "alert" : "status"}
      className={
        isCritical
          ? "flex flex-col gap-2 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#991B1B] dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200 sm:flex-row sm:items-center sm:justify-between"
          : "flex flex-col gap-2 rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-[13px] text-[#92400E] dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between"
      }
    >
      <div className="flex items-start gap-2.5">
        {isCritical ? (
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <div className="space-y-0.5">
          <p className="font-semibold">
            {extraMessage
              ? extraMessage
              : overQuota
                ? lang === "mr"
                  ? `${resourceLabel} मर्यादेपेक्षा जास्त वापर (${usedLabel} / ${limitLabel})`
                  : `${resourceLabel} usage exceeds current plan (${usedLabel} / ${limitLabel})`
                : limitReached
                  ? lang === "mr"
                    ? `${resourceLabel} मर्यादा पूर्ण झाली आहे (${usedLabel} / ${limitLabel})`
                    : `${resourceLabel} limit reached (${usedLabel} / ${limitLabel})`
                  : lang === "mr"
                    ? `${resourceLabel} मर्यादा जवळ आली आहे (${usedLabel} / ${limitLabel})`
                    : `${resourceLabel} usage is nearing plan limit (${usedLabel} / ${limitLabel})`}
          </p>
          <p className="text-[12px] opacity-90">
            {overQuota
              ? lang === "mr"
                ? "सध्याचा डेटा सुरक्षित आहे; नवीन आयटम जोडण्यापूर्वी वापर कमी करा किंवा प्लॅन अपग्रेड करा."
                : "Existing data remains active. Reduce usage below plan limits or upgrade your package to add new items."
              : lang === "mr"
                ? `शिल्लक क्षमता: ${remainingLabel}.`
                : `Remaining capacity: ${remainingLabel}.`}
          </p>
        </div>
      </div>

      <a
        href={`mailto:${UPGRADE_CONTACT_EMAIL}?subject=${encodeURIComponent(`WebBharari Plan Upgrade Request (${resourceLabel})`)}`}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-[6px] border border-current/25 bg-white/80 px-3 py-1.5 text-[12px] font-semibold transition-colors hover:bg-white dark:bg-[#0F172A] dark:hover:bg-[#1E293B]"
      >
        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{lang === "mr" ? "अपग्रेडसाठी संपर्क" : "Contact WebBharari"}</span>
      </a>
    </div>
  );
}
