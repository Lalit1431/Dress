"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Layers,
  Monitor,
  Smartphone,
  Tablet,
} from "lucide-react";
import { PACKAGES_CONFIG, PACKAGE_ORDER } from "@/config/packages.config";
import type { PlatformTemplateShowcaseItem } from "@/config/platform-marketing.config";
import type { PackageType } from "@/types/platform";
import { cn } from "@/lib/utils";
import { PlatformShell } from "./PlatformShell";
import { usePlatformAppearance } from "./PlatformThemeProvider";
import { AboutAgencySection } from "./sections/AboutAgencySection";
import { FeaturesBentoSection } from "./sections/FeaturesBentoSection";
import { LeadEnquirySection } from "./sections/LeadEnquirySection";
import { LiveDemoSection } from "./sections/LiveDemoSection";
import { PricingSection } from "./sections/PricingSection";
import { TemplateMarketplaceSection } from "./sections/TemplateMarketplaceSection";

export function PlatformTemplatesView() {
  return (
    <PlatformShell>
      <TemplateMarketplaceSection />
      <LiveDemoSection />
      <LeadEnquirySection />
    </PlatformShell>
  );
}

const DETAIL_DEFAULT_THEME: Record<string, string> = {
  "designer-dresses": "burgundy-gold",
  "jewellery-maison": "royal-maharashtrian",
};

const DETAIL_DEVICE_VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 768, height: 900 },
  mobile: { width: 390, height: 780 },
} as const;

type DetailViewportDevice = keyof typeof DETAIL_DEVICE_VIEWPORTS;

function TemplateDetailInner({ item }: { item: PlatformTemplateShowcaseItem }) {
  const { lang, t } = usePlatformAppearance();
  const isAvailable = item.status === "available" && Boolean(item.demoPath);
  const featuresList = lang === "mr" ? item.featuresMr : item.features;
  const themeId =
    DETAIL_DEFAULT_THEME[item.id] ?? item.defaultThemePresetId ?? "burgundy-gold";
  const highestTierPkg = PACKAGE_ORDER[PACKAGE_ORDER.length - 1] ?? "premium";
  const embedSrc = item.demoPath
    ? `${item.demoPath}?embed=1&pkg=${highestTierPkg}&theme=${encodeURIComponent(themeId)}`
    : null;
  const fullDemoHref = item.demoPath
    ? `${item.demoPath}?pkg=${highestTierPkg}&theme=${encodeURIComponent(themeId)}`
    : null;

  const [device, setDevice] = useState<DetailViewportDevice>("desktop");
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageWidth, setStageWidth] = useState<number>(0);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateWidth = () => setStageWidth(el.clientWidth);
    updateWidth();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth);
      return () => window.removeEventListener("resize", updateWidth);
    }
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const targetViewport = DETAIL_DEVICE_VIEWPORTS[device];
  const previewScale =
    stageWidth > 0 ? Math.min(1, stageWidth / targetViewport.width) : 1;
  const scaledWidth = Math.round(targetViewport.width * previewScale);
  const scaledHeight = Math.round(targetViewport.height * previewScale);

  const ctaBase =
    "inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[10px] px-6 py-3 text-[14px] font-semibold leading-none transition-colors focus:ring-2 focus:ring-[var(--platform-accent)] focus:ring-offset-2 focus:outline-none";

  return (
    <>
      <section className="border-b border-[var(--platform-border)] bg-[var(--platform-bg)] py-10 sm:py-12 lg:py-16">
        <div className="platform-container">
          <Link
            href="/templates"
            className="mb-6 inline-flex items-center gap-2 text-[14px] font-semibold text-[var(--platform-accent-text)] hover:underline"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.nav.templates}</span>
          </Link>

          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Left Details Column */}
            <div className="flex flex-col gap-5 lg:col-span-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center rounded-full bg-[var(--platform-accent-soft)] px-3.5 py-1 text-[12px] font-semibold text-[var(--platform-accent-text)]">
                  {lang === "mr" ? item.categoryLabelMr : item.categoryLabel}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center rounded-full px-3 py-1 text-[12px] font-semibold",
                    isAvailable
                      ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] text-[var(--platform-text-muted)]"
                  )}
                >
                  {isAvailable
                    ? t.marketplace.availableBadge
                    : t.marketplace.comingSoonBadge}
                </span>
              </div>

              <h1 className="platform-section-h2 text-balance text-[var(--platform-text)]">
                {lang === "mr" ? item.nameMr : item.name}
              </h1>

              <p className="platform-body-lg text-[var(--platform-text-secondary)]">
                {lang === "mr" ? item.shortDescriptionMr : item.shortDescription}
              </p>

              <ul className="flex flex-col gap-3 pt-1 text-[15px] text-[var(--platform-text)] sm:text-[16px]">
                {featuresList.map((feat) => (
                  <li key={feat} className="flex items-center gap-3">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--platform-accent-soft)] text-[var(--platform-accent-text)]">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap gap-2.5 pt-1">
                {item.supportedPackages.map((pkgId) => (
                  <span
                    key={pkgId}
                    className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3.5 py-2 text-[13px] font-semibold text-[var(--platform-text)]"
                  >
                    <span>{PACKAGES_CONFIG[pkgId].name}</span>
                    <span className="text-[var(--platform-accent-text)]">
                      {PACKAGES_CONFIG[pkgId].pricing.oneTimeLabel}
                    </span>
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {isAvailable && fullDemoHref ? (
                  <Link
                    href={fullDemoHref}
                    className={`${ctaBase} bg-[var(--platform-accent)] text-[var(--platform-on-accent)] shadow-xs hover:bg-[var(--platform-accent-hover)]`}
                  >
                    <span>{t.marketplace.viewLiveDemo}</span>
                    <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>
                ) : (
                  <span
                    className={`${ctaBase} border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] text-[var(--platform-text-muted)]`}
                  >
                    {t.marketplace.comingSoonBadge}
                  </span>
                )}
                <a
                  href="#contact"
                  className={`${ctaBase} border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] text-[var(--platform-text)] hover:border-[var(--platform-accent)] hover:bg-[var(--platform-surface-subtle)]`}
                >
                  <span>{t.nav.getStarted}</span>
                </a>
              </div>
            </div>

            {/* Right Scaled Live Website Preview Column */}
            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-[18px] border border-[var(--platform-border)] bg-[var(--platform-card)] shadow-[var(--platform-shadow)]">
                {embedSrc ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-4 py-3">
                      <div
                        role="group"
                        aria-label="Preview device viewport"
                        className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg)] p-1"
                      >
                        {[
                          {
                            id: "desktop" as const,
                            label: t.liveDemo.desktop,
                            Icon: Monitor,
                          },
                          {
                            id: "tablet" as const,
                            label: t.liveDemo.tablet,
                            Icon: Tablet,
                          },
                          {
                            id: "mobile" as const,
                            label: t.liveDemo.mobile,
                            Icon: Smartphone,
                          },
                        ].map((btn) => {
                          const Icon = btn.Icon;
                          const active = device === btn.id;
                          return (
                            <button
                              key={btn.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setDevice(btn.id)}
                              className={cn(
                                "inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[12px] font-semibold transition-colors",
                                active
                                  ? "bg-[var(--platform-accent)] text-[var(--platform-on-accent)]"
                                  : "text-[var(--platform-text-secondary)] hover:text-[var(--platform-text)]"
                              )}
                            >
                              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{btn.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {fullDemoHref ? (
                        <Link
                          href={fullDemoHref}
                          className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--platform-accent-text)] hover:underline"
                        >
                          <span>{t.liveDemo.openFullDemo}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </Link>
                      ) : null}
                    </div>

                    <div className="platform-grid-bg overflow-x-hidden p-3 sm:p-4">
                      <div ref={stageRef} className="mx-auto flex w-full justify-center">
                        <div
                          style={{
                            width: stageWidth > 0 ? `${scaledWidth}px` : "100%",
                            height: `${scaledHeight}px`,
                          }}
                          className="relative max-w-full overflow-hidden rounded-[12px] border border-[var(--platform-border)] bg-white shadow-lg transition-[width,height] duration-300"
                        >
                          <iframe
                            src={embedSrc}
                            title={`${item.name} live preview`}
                            style={{
                              width: `${targetViewport.width}px`,
                              height: `${targetViewport.height}px`,
                              transform: `scale(${previewScale})`,
                              transformOrigin: "top left",
                            }}
                            className="block border-0 bg-ivory"
                          />
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="p-4 sm:p-5">
                    <div className="relative aspect-video overflow-hidden rounded-[12px] border border-[var(--platform-border)]">
                      <Image
                        src={item.desktopImage}
                        alt={`${item.name} full preview`}
                        fill
                        priority
                        sizes="(max-width: 1024px) 92vw, 860px"
                        className="object-cover object-top"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
      <LeadEnquirySection selectedTemplateId={item.id} />
    </>
  );
}

export function PlatformTemplateDetailView({ item }: { item: PlatformTemplateShowcaseItem }) {
  return (
    <PlatformShell>
      <TemplateDetailInner item={item} />
    </PlatformShell>
  );
}

export function PlatformFeaturesView() {
  return (
    <PlatformShell>
      <FeaturesBentoSection />
      <PricingSection />
      <LeadEnquirySection />
    </PlatformShell>
  );
}

export function PlatformPricingView() {
  const [selectedPlan, setSelectedPlan] = useState<PackageType>("business");
  return (
    <PlatformShell>
      <PricingSection onSelectPlan={setSelectedPlan} />
      <LeadEnquirySection selectedPlan={selectedPlan} onPlanChange={setSelectedPlan} />
    </PlatformShell>
  );
}

function PlatformAboutInner() {
  return (
    <>
      <AboutAgencySection />
      <LeadEnquirySection />
    </>
  );
}

export function PlatformAboutView() {
  return (
    <PlatformShell>
      <PlatformAboutInner />
    </PlatformShell>
  );
}

export function PlatformContactView() {
  return (
    <PlatformShell>
      <LeadEnquirySection />
    </PlatformShell>
  );
}
