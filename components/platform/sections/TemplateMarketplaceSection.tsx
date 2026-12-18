"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Briefcase,
  Building,
  GraduationCap,
  Maximize2,
  Scissors,
  Stethoscope,
  Utensils,
  X,
} from "lucide-react";
import {
  PLATFORM_TEMPLATE_SHOWCASE,
  PLATFORM_UPCOMING_CATEGORIES,
  type PlatformIndustryFilter,
  type PlatformTemplateShowcaseItem,
} from "@/config/platform-marketing.config";
import { cn } from "@/lib/utils";
import { usePlatformAppearance } from "../PlatformThemeProvider";

const UPCOMING_ICONS = {
  utensils: Utensils,
  building: Building,
  scissors: Scissors,
  stethoscope: Stethoscope,
  "graduation-cap": GraduationCap,
  briefcase: Briefcase,
};

export function TemplateMarketplaceSection() {
  const { lang, t } = usePlatformAppearance();
  const [activeFilter, setActiveFilter] = useState<PlatformIndustryFilter>("all");
  const [expandedItem, setExpandedItem] = useState<PlatformTemplateShowcaseItem | null>(null);

  const filterTabs: Array<{ id: PlatformIndustryFilter; label: string }> = [
    { id: "all", label: t.marketplace.allFilter },
    { id: "fashion", label: t.marketplace.fashionFilter },
    { id: "jewellery", label: t.marketplace.jewelleryFilter },
    ...PLATFORM_UPCOMING_CATEGORIES.map((c) => ({
      id: c.id as PlatformIndustryFilter,
      label: lang === "mr" ? c.nameMr : c.name,
    })),
  ];

  const filteredTemplates = useMemo(() => {
    if (activeFilter === "all") return PLATFORM_TEMPLATE_SHOWCASE;
    return PLATFORM_TEMPLATE_SHOWCASE.filter((item) => item.category === activeFilter);
  }, [activeFilter]);

  const filteredUpcoming = useMemo(() => {
    if (activeFilter === "all") return PLATFORM_UPCOMING_CATEGORIES;
    return PLATFORM_UPCOMING_CATEGORIES.filter((c) => c.id === activeFilter);
  }, [activeFilter]);

  return (
    <section
      id="templates"
      data-scroll-reveal
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg)] py-20 lg:py-24"
    >
      <div className="platform-container flex flex-col gap-10">
        <header className="flex max-w-3xl flex-col gap-3.5">
          <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase xl:text-[13px]">
            {t.marketplace.eyebrow}
          </span>
          <h2 className="platform-section-h2 text-balance text-[var(--platform-text)]">
            {t.marketplace.title}
          </h2>
          <p className="platform-body-lg text-[var(--platform-text-secondary)]">
            {t.marketplace.description}
          </p>
        </header>

        {/* Industry Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter website templates by industry"
          className="flex flex-wrap items-center gap-2"
        >
          {filterTabs.map((tab) => {
            const active = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`tpl-filter-${tab.id}`}
                onClick={() => setActiveFilter(tab.id)}
                className={cn(
                  "cursor-pointer rounded-full px-4 py-2 text-[13px] font-semibold transition-colors focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none",
                  active
                    ? "bg-[var(--platform-accent)] text-[var(--platform-on-accent)]"
                    : "border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] text-[var(--platform-text-secondary)] hover:text-[var(--platform-text)]"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Template Showcase Cards */}
        {filteredTemplates.length > 0 ? (
          <div data-stagger-group className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            {filteredTemplates.map((tpl) => {
              const isAvailable = tpl.status === "available" && Boolean(tpl.demoPath);
              const featuresList = lang === "mr" ? tpl.featuresMr : tpl.features;
              return (
                <article
                  key={tpl.id}
                  data-stagger-item
                  data-testid={`marketplace-card-${tpl.id}`}
                  className="group flex flex-col overflow-hidden rounded-[16px] border border-[var(--platform-border)] bg-[var(--platform-card)] shadow-sm transition-shadow hover:shadow-[var(--platform-shadow)]"
                >
                  <div className="relative border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-4 sm:p-5">
                    <div className="relative aspect-video overflow-hidden rounded-[12px] border border-[var(--platform-border)] bg-[#f9f5ef]">
                      <Image
                        src={tpl.desktopImage}
                        alt={`${tpl.name} desktop preview`}
                        fill
                        sizes="(max-width: 1024px) 92vw, 720px"
                        className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="absolute right-8 bottom-7 hidden w-28 overflow-hidden rounded-[10px] border-2 border-[var(--platform-border)] bg-[var(--platform-card)] shadow-xl sm:block lg:w-32">
                      <div className="relative aspect-[9/15] w-full">
                        <Image
                          src={tpl.mobileImage}
                          alt={`${tpl.name} mobile preview`}
                          fill
                          sizes="128px"
                          className="object-cover object-top"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-5 p-6 lg:p-8">
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full bg-[var(--platform-accent-soft)] px-3.5 py-1 text-[12px] font-semibold text-[var(--platform-accent-text)]">
                          {lang === "mr" ? tpl.categoryLabelMr : tpl.categoryLabel}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-3 py-0.5 text-[12px] font-semibold",
                            isAvailable
                              ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              : "border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] text-[var(--platform-text-muted)]"
                          )}
                        >
                          {isAvailable ? t.marketplace.availableBadge : t.marketplace.comingSoonBadge}
                        </span>
                      </div>

                      <h3 className="font-[family-name:var(--font-platform-display)] text-[24px] font-bold text-[var(--platform-text)] lg:text-[26px]">
                        {lang === "mr" ? tpl.nameMr : tpl.name}
                      </h3>
                      <p className="platform-body text-[var(--platform-text-secondary)]">
                        {lang === "mr" ? tpl.shortDescriptionMr : tpl.shortDescription}
                      </p>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {featuresList.map((feat) => (
                          <span
                            key={feat}
                            className="rounded-[6px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-2.5 py-1 text-[11px] font-medium text-[var(--platform-text-secondary)]"
                          >
                            {feat}
                          </span>
                        ))}
                        <span className="rounded-[6px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-2.5 py-1 text-[11px] font-medium text-[var(--platform-text-muted)]">
                          {t.marketplace.languagesPrefix} {tpl.languages.map((l) => l.toUpperCase()).join(", ")}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-[var(--platform-border)] pt-5">
                      <div className="flex flex-wrap items-center gap-3">
                        {isAvailable && tpl.demoPath ? (
                          <Link
                            href={tpl.demoPath}
                            className="inline-flex min-h-[48px] items-center rounded-[10px] bg-[var(--platform-accent)] px-5 py-2.5 text-[14px] font-semibold text-[var(--platform-on-accent)] transition-colors hover:bg-[var(--platform-accent-hover)] focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none"
                          >
                            {t.marketplace.viewLiveDemo}
                          </Link>
                        ) : (
                          <span className="inline-flex min-h-[48px] items-center rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-5 py-2.5 text-[14px] font-semibold text-[var(--platform-text-muted)]">
                            {t.marketplace.comingSoonBadge}
                          </span>
                        )}
                        <Link
                          href={`/templates/${tpl.id}`}
                          className="inline-flex min-h-[48px] items-center rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-5 py-2.5 text-[14px] font-semibold text-[var(--platform-text)] transition-colors hover:bg-[var(--platform-surface-subtle)] focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none"
                        >
                          {t.marketplace.viewDetails}
                        </Link>
                      </div>

                      <button
                        type="button"
                        onClick={() => setExpandedItem(tpl)}
                        aria-label={`Preview ${tpl.name}`}
                        className="cursor-pointer rounded-[10px] border border-[var(--platform-border)] p-3 text-[var(--platform-text-muted)] transition-colors hover:border-[var(--platform-accent)] hover:text-[var(--platform-text)] focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none"
                      >
                        <Maximize2 className="h-4.5 w-4.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : null}

        {/* Upcoming Categories */}
        {filteredUpcoming.length > 0 ? (
          <div className="space-y-4">
            <h3 className="text-[14px] font-semibold tracking-[0.3px] text-[var(--platform-text-muted)] uppercase">
              {t.marketplace.upcomingTitle}
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredUpcoming.map((cat) => {
                const Icon = UPCOMING_ICONS[cat.iconName];
                return (
                  <article
                    key={cat.id}
                    className="flex items-center justify-between gap-4 rounded-[12px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-4"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-card)] text-[var(--platform-text-muted)]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <h4 className="text-[15px] font-semibold text-[var(--platform-text)]">
                          {lang === "mr" ? cat.nameMr : cat.name}
                        </h4>
                        <p className="text-[13px] text-[var(--platform-text-secondary)]">
                          {lang === "mr" ? cat.descriptionMr : cat.description}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-[var(--platform-border)] bg-[var(--platform-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--platform-text-muted)]">
                      {t.marketplace.comingSoonBadge}
                    </span>
                  </article>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {/* Screenshot Preview Lightbox Modal */}
      {expandedItem ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={expandedItem.name}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setExpandedItem(null)}
        >
          <div
            className="relative w-full max-w-4xl overflow-hidden rounded-[16px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-[family-name:var(--font-platform-display)] text-[18px] font-bold text-[var(--platform-text)]">
                {lang === "mr" ? expandedItem.nameMr : expandedItem.name}
              </h3>
              <button
                type="button"
                onClick={() => setExpandedItem(null)}
                aria-label="Close preview"
                className="cursor-pointer rounded-[8px] border border-[var(--platform-border)] p-1.5 text-[var(--platform-text)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="relative aspect-video w-full overflow-hidden rounded-[10px] border border-[var(--platform-border)]">
              <Image
                src={expandedItem.desktopImage}
                alt={expandedItem.name}
                fill
                sizes="900px"
                className="object-cover object-top"
              />
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
