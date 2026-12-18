"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Layers } from "lucide-react";
import { PACKAGES_CONFIG } from "@/config/packages.config";
import type { PlatformTemplateShowcaseItem } from "@/config/platform-marketing.config";
import { PlatformShell } from "./PlatformShell";
import { usePlatformAppearance } from "./PlatformThemeProvider";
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

function TemplateDetailInner({ item }: { item: PlatformTemplateShowcaseItem }) {
  const { lang, t } = usePlatformAppearance();
  const isAvailable = item.status === "available" && Boolean(item.demoPath);
  const featuresList = lang === "mr" ? item.featuresMr : item.features;

  return (
    <>
      <section className="border-b border-[var(--platform-border)] bg-[var(--platform-bg)] py-16 lg:py-24">
        <div className="platform-container">
          <Link
            href="/templates"
            className="mb-6 inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--platform-accent-text)] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t.nav.templates}</span>
          </Link>

          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col gap-5 lg:col-span-5">
              <span className="inline-flex self-start rounded-full bg-[var(--platform-accent-soft)] px-3.5 py-1 text-[13px] font-semibold text-[var(--platform-accent-text)]">
                {lang === "mr" ? item.categoryLabelMr : item.categoryLabel}
              </span>
              <h1 className="platform-section-h2 text-[var(--platform-text)]">
                {lang === "mr" ? item.nameMr : item.name}
              </h1>
              <p className="platform-body-lg text-[var(--platform-text-secondary)]">
                {lang === "mr" ? item.shortDescriptionMr : item.shortDescription}
              </p>

              <ul className="flex flex-col gap-3 text-[16px] text-[var(--platform-text)]">
                {featuresList.map((feat) => (
                  <li key={feat} className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--platform-accent)]" aria-hidden="true" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap gap-2.5">
                {item.supportedPackages.map((pkgId) => (
                  <span
                    key={pkgId}
                    className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--platform-text)]"
                  >
                    {PACKAGES_CONFIG[pkgId].name} ({PACKAGES_CONFIG[pkgId].pricing.oneTimeLabel})
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                {isAvailable && item.demoPath ? (
                  <Link
                    href={item.demoPath}
                    className="platform-cta-btn rounded-[10px] bg-[var(--platform-accent)] px-6 text-[var(--platform-on-accent)] transition-colors hover:bg-[var(--platform-accent-hover)]"
                  >
                    {t.marketplace.viewLiveDemo}
                  </Link>
                ) : (
                  <span className="platform-cta-btn rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-6 text-[var(--platform-text-muted)]">
                    {t.marketplace.comingSoonBadge}
                  </span>
                )}
                <a
                  href="#contact"
                  className="platform-cta-btn rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-6 text-[var(--platform-text)]"
                >
                  {t.nav.getStarted}
                </a>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-[18px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-4 shadow-[var(--platform-shadow)] sm:p-5">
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
  return (
    <PlatformShell>
      <PricingSection />
      <LeadEnquirySection />
    </PlatformShell>
  );
}

function PlatformAboutInner() {
  const { t } = usePlatformAppearance();
  return (
    <>
      <section className="border-b border-[var(--platform-border)] bg-[var(--platform-bg)] py-16 lg:py-24">
        <div className="platform-container grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col gap-5 lg:col-span-7">
            <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase sm:text-[13px]">
              {t.aboutPage.eyebrow}
            </span>
            <h1 className="platform-section-h2 text-[var(--platform-text)]">
              {t.aboutPage.title}
            </h1>
            <p className="platform-body-lg text-[var(--platform-text-secondary)]">
              {t.aboutPage.lead}
            </p>
            <div className="platform-body space-y-4 text-[var(--platform-text-secondary)]">
              {t.aboutPage.body.map((para) => (
                <p key={para}>{para}</p>
              ))}
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="flex flex-col gap-5 rounded-[18px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-7 lg:p-8">
              <span className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[var(--platform-accent)] text-[var(--platform-on-accent)]">
                <Layers className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="font-[family-name:var(--font-platform-display)] text-[22px] font-bold text-[var(--platform-text)] lg:text-[24px]">
                {t.aboutPage.architectureTitle}
              </h2>
              <p className="platform-body text-[var(--platform-text-secondary)]">
                {t.aboutPage.architectureDesc}
              </p>
            </div>
          </div>
        </div>
      </section>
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
