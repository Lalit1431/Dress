"use client";

import React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRight, MessageCircle } from "lucide-react";
import { FeatureGate } from "@/components/shared/FeatureGate";
import {
  useBrand,
  usePackage,
  usePlatform,
} from "@/components/shared/providers/PlatformProvider";
import { useJewelleryLocale } from "@/components/jewellery/shared/JewelleryLocaleContext";
import { OverrideSlotRenderer } from "@/lib/templates/component-registry";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { JewelleryCategoryGridV2 } from "./JewelleryCategoryGridV2";
import { JewelleryHeroV2 } from "./JewelleryHeroV2";
import { JewelleryInstagramCatalogueV2 } from "./JewelleryInstagramCatalogueV2";

const JewelleryAppointmentV2 = dynamic(() =>
  import("./JewelleryAppointmentV2").then((m) => m.JewelleryAppointmentV2)
);
const JewelleryBridalCollectionsV2 = dynamic(() =>
  import("./JewelleryBridalCollectionsV2").then((m) => m.JewelleryBridalCollectionsV2)
);
const JewelleryCraftsmanshipV2 = dynamic(() =>
  import("./JewelleryCraftsmanshipV2").then((m) => m.JewelleryCraftsmanshipV2)
);

function JewelleryStarterHomepage() {
  const { brand } = useBrand();
  const { categories } = usePlatform();
  const { isDemoMode } = usePackage();
  const { locale, copy } = useJewelleryLocale();

  const headline =
    locale === "mr" ? brand.businessNameMr || brand.businessName : brand.businessName;
  const subtitle =
    locale === "mr" ? brand.descriptionMr || brand.description : brand.description;

  const whatsappUrl = buildGeneralWhatsAppUrl(undefined, {
    brandName: brand.businessName,
    whatsappDigits: brand.contact.whatsappDigits,
    defaultMessage: brand.contact.whatsappDefaultMessage,
  });

  return (
    <>
      {/* Simple, Elegant Starter Banner (No ornaments or GSAP) */}
      <section className="border-b border-gold/25 bg-burgundy px-4 py-10 text-ivory sm:px-6 lg:px-12 lg:py-12">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold tracking-[0.22em] text-gold-light uppercase">
              {brand.tagline}
            </p>
            <h1 className="font-display mt-2 text-3xl font-normal tracking-wide text-ivory uppercase sm:text-4xl">
              {headline}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-ivory/85 sm:text-base">
              {subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={buildCollectionHref("all", { isDemoMode })}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-gold px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-charcoal uppercase transition-colors hover:bg-gold-light"
            >
              <span>{copy.hero.cta}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-gold/50 bg-deep-burgundy px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-ivory uppercase transition-colors hover:border-gold-light"
            >
              <MessageCircle className="h-3.5 w-3.5 text-gold-light" aria-hidden="true" />
              <span>{copy.hero.secondaryCta}</span>
            </a>
          </div>
        </div>
      </section>

      {/* Compact Category Strip */}
      <section className="border-b border-gold/20 bg-ivory px-4 py-8 sm:px-6 lg:px-12">
        <div className="mx-auto max-w-[1440px]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-xl font-normal text-charcoal sm:text-2xl">
              {locale === "mr" ? "दागिन्यांचे प्रकार" : "Browse Categories"}
            </h2>
            <Link
              href={buildCollectionHref("all", { isDemoMode })}
              className="text-xs font-semibold tracking-wider text-burgundy uppercase hover:underline"
            >
              {locale === "mr" ? "सर्व पहा" : "View All"}
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {categories.slice(0, 6).map((cat) => (
              <Link
                key={cat.slug}
                href={buildCollectionHref(cat.slug, { isDemoMode })}
                className="rounded-lg border border-gold/30 bg-white px-4 py-3 text-center text-xs font-semibold tracking-wide text-charcoal transition-colors hover:border-burgundy hover:text-burgundy"
              >
                {locale === "mr" && cat.titleMr ? cat.titleMr : cat.title}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Product Catalogue */}
      <JewelleryInstagramCatalogueV2 />

      {/* Compact Consultation & WhatsApp Strip */}
      <section className="border-t border-gold/25 bg-deep-burgundy px-4 py-8 text-ivory sm:px-6 lg:px-12">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-xl text-gold-light">
              {locale === "mr"
                ? "थेट WhatsApp वर दागिन्यांची चौकशी करा"
                : "Direct WhatsApp Showroom Enquiry"}
            </h2>
            <p className="mt-1 text-xs text-ivory/80 sm:text-sm">
              {locale === "mr"
                ? "किंमत, डिझाइन आणि उपलब्धतेसाठी आमच्याशी थेट संपर्क साधा."
                : "Connect directly with our team for designs, availability, and pricing."}
            </p>
          </div>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-md bg-gold px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-charcoal uppercase transition-colors hover:bg-gold-light"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>{copy.hero.secondaryCta}</span>
          </a>
        </div>
      </section>
    </>
  );
}

export function JewelleryHomepageV2() {
  const { packageType } = usePackage();
  const isStarter = packageType === "starter";

  return (
    <div
      data-package-view={isStarter ? "jewellery-starter" : "jewellery"}
      data-template-version="2.0.0"
      className="bg-ivory text-charcoal"
    >
      {isStarter ? (
        <JewelleryStarterHomepage />
      ) : (
        <>
          <OverrideSlotRenderer slot="Hero" fallback={<JewelleryHeroV2 />} />
          <JewelleryCategoryGridV2 />
          <JewelleryInstagramCatalogueV2 />
          <FeatureGate feature="occasionSection">
            <JewelleryBridalCollectionsV2 />
          </FeatureGate>
          <JewelleryCraftsmanshipV2 />
          <JewelleryAppointmentV2 />
        </>
      )}
    </div>
  );
}
