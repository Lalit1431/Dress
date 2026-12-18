"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Minus } from "lucide-react";
import {
  PACKAGES_CONFIG,
  PACKAGE_COMPARISON_ROWS,
  PACKAGE_EXCLUSION_NOTE,
  PACKAGE_ORDER,
  getRowAvailability,
} from "@/config/packages.config";
import { cn } from "@/lib/utils";
import type { PackageType } from "@/types/platform";
import { usePlatformAppearance } from "../PlatformThemeProvider";

export function PricingSection({
  onSelectPlan,
}: {
  onSelectPlan?: (pkgId: PackageType) => void;
}) {
  const { t } = usePlatformAppearance();
  const [showTable, setShowTable] = useState(false);

  const renderAvailabilityCell = (val: boolean | string) => {
    if (typeof val === "string") {
      return <span className="text-[13px] font-medium text-[var(--platform-text)]">{val}</span>;
    }
    return val ? (
      <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--platform-accent-text)]">
        <Check className="h-4 w-4" aria-hidden="true" />
        <span className="sr-only">{t.pricing.includedText}</span>
      </span>
    ) : (
      <span className="inline-flex items-center text-[var(--platform-text-muted)]">
        <Minus className="h-4 w-4" aria-hidden="true" />
        <span className="sr-only">{t.pricing.notIncludedText}</span>
      </span>
    );
  };

  return (
    <section
      id="pricing"
      data-scroll-reveal
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg)] py-20 lg:py-24"
    >
      <div className="platform-container flex flex-col gap-12">
        <header className="mx-auto flex max-w-3xl flex-col gap-3.5 text-center">
          <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase xl:text-[13px]">
            {t.pricing.eyebrow}
          </span>
          <h2 className="platform-section-h2 text-balance text-[var(--platform-text)]">
            {t.pricing.title}
          </h2>
          <p className="platform-body-lg text-[var(--platform-text-secondary)]">
            {t.pricing.subtitle}
          </p>
        </header>

        {/* Three Source-of-Truth Package Cards */}
        <div data-stagger-group className="grid grid-cols-1 items-stretch gap-7 lg:grid-cols-3">
          {PACKAGE_ORDER.map((pkgId) => {
            const pkg = PACKAGES_CONFIG[pkgId];
            const isRecommended = pkgId === "premium";

            return (
              <article
                key={pkg.id}
                data-stagger-item
                data-testid={`platform-pricing-${pkg.id}`}
                className={cn(
                  "flex flex-col justify-between gap-7 rounded-[18px] p-7 transition-shadow lg:p-9",
                  isRecommended
                    ? "border-2 border-[var(--platform-accent)] bg-[var(--platform-accent-soft)]/40 shadow-[var(--platform-shadow)]"
                    : "border border-[var(--platform-border)] bg-[var(--platform-card)] shadow-xs"
                )}
              >
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-[family-name:var(--font-platform-display)] text-[24px] font-bold text-[var(--platform-text)]">
                      {pkg.name}
                    </h3>
                    {isRecommended ? (
                      <span className="rounded-full bg-[var(--platform-accent)] px-3.5 py-1 text-[12px] font-semibold text-[var(--platform-on-accent)]">
                        {t.pricing.recommendedBadge}
                      </span>
                    ) : (
                      <span className="rounded-full border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3.5 py-1 text-[12px] font-medium text-[var(--platform-text-secondary)]">
                        {pkg.badge}
                      </span>
                    )}
                  </div>

                  <p className="platform-body text-[var(--platform-text-secondary)]">
                    {pkg.tagline}
                  </p>

                  <div className="border-y border-[var(--platform-border)] py-5">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-[family-name:var(--font-platform-display)] text-[34px] font-bold tracking-[-0.02em] text-[var(--platform-text)] lg:text-[40px]">
                        {pkg.pricing.oneTimeLabel}
                      </span>
                      <span className="text-[14px] text-[var(--platform-text-muted)]">
                        {t.pricing.oneTimeLabel}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[14px] font-semibold text-[var(--platform-accent-text)]">
                      {t.pricing.monthlyPrefix} {pkg.pricing.monthlyLabel} {t.pricing.monthlySuffix}
                    </p>
                  </div>

                  <ul className="flex flex-col gap-3 text-[15px] text-[var(--platform-text-secondary)]">
                    {pkg.highlights.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2.5">
                        <Check
                          className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--platform-accent)]"
                          aria-hidden="true"
                        />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col gap-2.5 pt-2">
                  {onSelectPlan ? (
                    <a
                      href="#contact"
                      onClick={() => onSelectPlan(pkg.id)}
                      className={cn(
                        "inline-flex min-h-[52px] w-full items-center justify-center rounded-[10px] px-5 text-center text-[15px] font-semibold transition-colors focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none",
                        isRecommended
                          ? "bg-[var(--platform-accent)] text-[var(--platform-on-accent)] hover:bg-[var(--platform-accent-hover)]"
                          : "border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] text-[var(--platform-text)] hover:bg-[var(--platform-surface-subtle)]"
                      )}
                    >
                      {t.pricing.getStartedCta}
                    </a>
                  ) : (
                    <Link
                      href={`/contact?plan=${pkg.id}`}
                      className={cn(
                        "inline-flex min-h-[52px] w-full items-center justify-center rounded-[10px] px-5 text-center text-[15px] font-semibold transition-colors focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none",
                        isRecommended
                          ? "bg-[var(--platform-accent)] text-[var(--platform-on-accent)] hover:bg-[var(--platform-accent-hover)]"
                          : "border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] text-[var(--platform-text)] hover:bg-[var(--platform-surface-subtle)]"
                      )}
                    >
                      {t.pricing.getStartedCta}
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <p className="text-center text-[12px] text-[var(--platform-text-muted)]">
          {PACKAGE_EXCLUSION_NOTE}
        </p>

        {/* Expandable Comparison Matrix */}
        <div className="text-center">
          <button
            type="button"
            aria-expanded={showTable}
            onClick={() => setShowTable((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-5 py-2.5 text-[14px] font-semibold text-[var(--platform-text)] transition-colors hover:bg-[var(--platform-surface-subtle)] focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none"
          >
            <span>{showTable ? t.pricing.hideComparisonBtn : t.pricing.comparePlansBtn}</span>
            <ChevronDown
              className={cn("h-4 w-4 transition-transform", showTable && "rotate-180")}
              aria-hidden="true"
            />
          </button>

          {showTable ? (
            <div className="mt-6 overflow-x-auto rounded-[14px] border border-[var(--platform-border)] bg-[var(--platform-card)] text-left shadow-sm">
              <table className="w-full min-w-[600px] border-collapse">
                <thead className="border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)]">
                  <tr>
                    <th className="p-4 text-[13px] font-semibold text-[var(--platform-text)]">
                      {t.pricing.featureCol}
                    </th>
                    <th className="p-4 text-[13px] font-semibold text-[var(--platform-text)]">
                      {PACKAGES_CONFIG.basic.name}
                    </th>
                    <th className="p-4 text-[13px] font-semibold text-[var(--platform-accent-text)]">
                      {PACKAGES_CONFIG.premium.name}
                    </th>
                    <th className="p-4 text-[13px] font-semibold text-[var(--platform-text)]">
                      {PACKAGES_CONFIG.advanced.name}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--platform-border)] text-[14px]">
                  {PACKAGE_COMPARISON_ROWS.map((row) => (
                    <tr key={row.label}>
                      <td className="p-4 font-medium text-[var(--platform-text)]">{row.label}</td>
                      <td className="p-4">{renderAvailabilityCell(getRowAvailability(row, "basic"))}</td>
                      <td className="p-4">{renderAvailabilityCell(getRowAvailability(row, "premium"))}</td>
                      <td className="p-4">{renderAvailabilityCell(getRowAvailability(row, "advanced"))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
