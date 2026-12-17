"use client";

import React from "react";
import {
  Cloud,
  Languages,
  MessageCircle,
  Palette,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { usePlatformAppearance } from "../PlatformThemeProvider";

const FEATURE_ICONS = [
  Sparkles,
  Languages,
  Smartphone,
  ShoppingBag,
  MessageCircle,
  Search,
  Palette,
  Cloud,
];

export function FeaturesBentoSection() {
  const { t } = usePlatformAppearance();

  return (
    <section
      id="features"
      data-scroll-reveal
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg)] py-20 lg:py-24"
    >
      <div className="platform-container flex flex-col gap-10">
        <header className="flex max-w-3xl flex-col gap-3.5">
          <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase xl:text-[13px]">
            {t.featuresSection.eyebrow}
          </span>
          <h2 className="platform-section-h2 text-balance text-[var(--platform-text)]">
            {t.featuresSection.title}
          </h2>
          <p className="platform-body-lg text-[var(--platform-text-secondary)]">
            {t.featuresSection.subtitle}
          </p>
        </header>

        <div data-stagger-group className="grid grid-cols-1 gap-5 md:grid-cols-6">
          {t.featuresSection.cards.map((card, idx) => {
            const Icon = FEATURE_ICONS[idx % FEATURE_ICONS.length];
            const isWide = idx < 2;
            const badgeText =
              card.badgeKind === "included"
                ? t.featuresSection.includedBadge
                : card.badgeKind === "bilingual"
                  ? t.featuresSection.bilingualBadge
                  : card.badgeKind === "package"
                    ? t.featuresSection.packageDependentBadge
                    : null;

            return (
              <article
                key={card.title}
                data-stagger-item
                className={
                  isWide
                    ? "flex flex-col justify-between gap-6 rounded-[16px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-7 shadow-xs transition-colors hover:border-[#FF6B35]/50 md:col-span-3 lg:p-8"
                    : "flex flex-col justify-between gap-5 rounded-[16px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-7 transition-colors hover:border-[#FF6B35]/50 md:col-span-2 lg:p-8"
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[var(--platform-accent-soft)] text-[var(--platform-accent-text)]">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  {badgeText ? (
                    <span
                      className={
                        card.badgeKind === "package"
                          ? "rounded-full bg-[var(--platform-accent-soft)] px-3 py-1 text-[12px] font-semibold text-[var(--platform-accent-text)]"
                          : "rounded-full border border-[var(--platform-border)] bg-[var(--platform-bg)] px-3 py-1 text-[12px] font-medium text-[var(--platform-text-secondary)]"
                      }
                    >
                      {badgeText}
                    </span>
                  ) : null}
                </div>

                <div>
                  <h3 className="font-[family-name:var(--font-platform-display)] text-[20px] font-bold text-[var(--platform-text)] lg:text-[22px]">
                    {card.title}
                  </h3>
                  <p className="platform-body mt-2 text-[var(--platform-text-secondary)]">
                    {card.description}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
