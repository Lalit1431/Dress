"use client";

import React from "react";
import Link from "next/link";
import { Lock, ArrowRight } from "lucide-react";
import { usePackage } from "@/components/shared/providers/PlatformProvider";
import { PACKAGES_CONFIG } from "@/config/packages.config";
import type { PackageType } from "@/types/platform";

interface PackageBlockedNoticeProps {
  requiredPackage: PackageType;
  featureTitle: string;
  description: string;
}

export function PackageBlockedNotice({
  requiredPackage,
  featureTitle,
  description,
}: PackageBlockedNoticeProps) {
  const { packageType, setDemoPackage, isDemoMode } = usePackage();
  const targetPkg = PACKAGES_CONFIG[requiredPackage];

  return (
    <div className="mx-auto my-12 max-w-2xl border border-gold/35 bg-white p-8 text-center shadow-sm sm:p-10">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-gold/40 bg-ivory text-burgundy">
        <Lock className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.26em] text-burgundy">
        {targetPkg.name} Package Feature
      </p>
      <h1 className="mt-2 font-display text-2xl text-charcoal sm:text-3xl">{featureTitle}</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-text">{description}</p>
      <p className="mt-2 text-xs text-muted-text">
        Active storefront tier: <strong className="uppercase text-charcoal">{packageType}</strong>
      </p>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        {isDemoMode ? (
          <button
            type="button"
            onClick={() => setDemoPackage(requiredPackage)}
            className="inline-flex cursor-pointer items-center gap-2 bg-burgundy px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-deep-burgundy"
          >
            <span>Switch Demo to {targetPkg.name}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
        {isDemoMode ? (
          <Link
            href="/demo/pricing"
            className="inline-flex items-center gap-2 border border-charcoal/25 px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-charcoal transition-colors hover:border-burgundy hover:text-burgundy"
          >
            <span>Compare Packages</span>
          </Link>
        ) : (
          <Link
            href="/"
            className="inline-flex items-center gap-2 bg-burgundy px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-deep-burgundy"
          >
            <span>Return Home</span>
          </Link>
        )}
      </div>
    </div>
  );
}
