"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Maximize2, X } from "lucide-react";
import { getDefaultThemeForTemplate } from "@/config/brand.config";
import { trackGaEvent } from "@/lib/analytics/ga4";
import { PACKAGE_ORDER } from "@/config/packages.config";
import {
  PLATFORM_TEMPLATE_SHOWCASE,
  type PlatformIndustryFilter,
  type PlatformTemplateShowcaseItem,
} from "@/config/platform-marketing.config";
import { cn } from "@/lib/utils";
import { usePlatformAppearance } from "../PlatformThemeProvider";

const LANDING_TEMPLATE_IDS = new Set(["designer-dresses", "jewellery-maison"]);

export function TemplateMarketplaceSection() {
  const { lang, t } = usePlatformAppearance();
  const router = useRouter();
  const [activeFilter, setActiveFilter] = useState<PlatformIndustryFilter>("all");
  const [expandedItem, setExpandedItem] = useState<PlatformTemplateShowcaseItem | null>(null);
  const [loadingDemoId, setLoadingDemoId] = useState<string | null>(null);

  const filterTabs: Array<{ id: PlatformIndustryFilter; label: string }> = [
    { id: "all", label: t.marketplace.allFilter },
    { id: "fashion", label: t.marketplace.fashionFilter },
    { id: "jewellery", label: t.marketplace.jewelleryFilter },
  ];

  const landingTemplates = useMemo(
    () => PLATFORM_TEMPLATE_SHOWCASE.filter((item) => LANDING_TEMPLATE_IDS.has(item.id)),
    []
  );

  const filteredTemplates = useMemo(() => {
    if (activeFilter === "all") return landingTemplates;
    return landingTemplates.filter((item) => item.category === activeFilter);
  }, [activeFilter, landingTemplates]);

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
                      {tpl.id === "jewellery-maison" ? (
                        <div
                          aria-label={`${tpl.name} desktop website preview`}
                          className="flex h-full w-full flex-col bg-[#541522] text-[#FFF8EC]"
                        >
                          <div className="flex items-center justify-between border-b border-[#C5A059]/30 bg-[#3D0D17] px-3 py-1.5 text-[7px] font-semibold tracking-wider text-[#DFC48C] uppercase">
                            <span>RAJWADA JEWELLERY</span>
                            <div className="hidden gap-2 text-[#FFF8EC]/80 sm:flex">
                              <span>HOME</span>
                              <span>COLLECTIONS</span>
                              <span>BRIDAL</span>
                            </div>
                            <span className="rounded bg-[#C5A059] px-1.5 py-0.5 text-[6px] text-[#171717]">
                              WHATSAPP
                            </span>
                          </div>
                          <div className="m-2.5 grid flex-1 grid-cols-12 items-center gap-2.5 rounded-lg border border-[#C5A059]/50 bg-[#3D0D17]/80 p-3">
                            <div className="col-span-6 flex flex-col gap-1.5">
                              <span className="text-[6px] tracking-[0.18em] text-[#DFC48C] uppercase">
                                ROYAL MAHARASHTRIAN BRIDAL
                              </span>
                              <p className="font-display text-[13px] leading-tight text-[#DFC48C] uppercase sm:text-[15px]">
                                RAJWADA JEWELLERY
                              </p>
                              <div className="mt-1 flex gap-1.5">
                                <span className="rounded bg-[#C5A059] px-2 py-0.5 text-[6px] font-bold text-[#171717]">
                                  EXPLORE
                                </span>
                                <span className="rounded border border-[#C5A059]/50 px-2 py-0.5 text-[6px] text-[#FFF8EC]">
                                  ENQUIRY
                                </span>
                              </div>
                            </div>
                            <div className="relative col-span-6 aspect-[4/3] overflow-hidden rounded-md border border-[#C5A059]/40">
                              <Image
                                src={tpl.desktopImage}
                                alt={`${tpl.name} desktop preview`}
                                fill
                                loading="lazy"
                                sizes="(max-width: 1024px) 45vw, 320px"
                                className="object-cover object-center"
                              />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <Image
                          src={tpl.desktopImage}
                          alt={`${tpl.name} desktop preview`}
                          fill
                          loading="lazy"
                          sizes="(max-width: 1024px) 92vw, 720px"
                          className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      )}
                    </div>
                    <div className="absolute right-8 bottom-7 hidden w-28 overflow-hidden rounded-[10px] border-2 border-[var(--platform-border)] bg-[var(--platform-card)] shadow-xl sm:block lg:w-32">
                      <div className="relative aspect-[9/15] w-full">
                        {tpl.id === "jewellery-maison" ? (
                          <div className="flex h-full w-full flex-col justify-between bg-[#541522] p-2 text-[#FFF8EC]">
                            <div className="border-b border-[#C5A059]/30 pb-1 text-center text-[6px] font-bold tracking-wider text-[#DFC48C]">
                              RAJWADA
                            </div>
                            <div className="relative my-1.5 flex-1 overflow-hidden rounded border border-[#C5A059]/40">
                              <Image
                                src={tpl.mobileImage}
                                alt={`${tpl.name} mobile preview`}
                                fill
                                loading="lazy"
                                sizes="128px"
                                className="object-cover object-center"
                              />
                            </div>
                            <div className="rounded bg-[#C5A059] py-0.5 text-center text-[6px] font-bold text-[#171717]">
                              EXPLORE
                            </div>
                          </div>
                        ) : (
                          <Image
                            src={tpl.mobileImage}
                            alt={`${tpl.name} mobile preview`}
                            fill
                            loading="lazy"
                            sizes="128px"
                            className="object-cover object-top"
                          />
                        )}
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
                        {isAvailable && tpl.demoPath ? (() => {
                          const demoHref = `${tpl.demoPath}?pkg=${
                            PACKAGE_ORDER[PACKAGE_ORDER.length - 1]
                          }&theme=${encodeURIComponent(
                            getDefaultThemeForTemplate(
                              tpl.demoTemplateParam === "jewellery" ? "jewellery" : "fashion"
                            )
                          )}`;
                          return (
                            <Link
                              href={demoHref}
                              onMouseEnter={() => router.prefetch(demoHref)}
                              onFocus={() => router.prefetch(demoHref)}
                              onClick={() => {
                                trackGaEvent("view_live_demo", { template_id: tpl.id });
                                setLoadingDemoId(tpl.id);
                              }}
                              className="inline-flex min-h-[48px] items-center gap-2 rounded-[10px] bg-[var(--platform-accent)] px-5 py-2.5 text-[14px] font-semibold text-[var(--platform-on-accent)] transition-colors hover:bg-[var(--platform-accent-hover)] focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none"
                            >
                              <span>{t.marketplace.viewLiveDemo}</span>
                              {loadingDemoId === tpl.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                              ) : null}
                            </Link>
                          );
                        })() : (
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
