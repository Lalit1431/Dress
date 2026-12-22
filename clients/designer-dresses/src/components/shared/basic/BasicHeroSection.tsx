"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MessageCircle, ShieldCheck, Globe } from "lucide-react";
import { useBrand, usePackage } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";

const DEFAULT_BASIC_HERO_IMAGE = "/images/categories/cat-lehengas.jpg";

export function BasicHeroSection() {
  const { brand } = useBrand();
  const { isDemoMode } = usePackage();
  const hero = brand.homepage.basicHero;
  const rawHeroImg = hero.heroImage || DEFAULT_BASIC_HERO_IMAGE;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const heroImgSrc = failedSrc === rawHeroImg ? DEFAULT_BASIC_HERO_IMAGE : rawHeroImg;

  const hasWhatsapp = Boolean(brand.contact.whatsappDigits?.trim());
  const whatsappUrl = hasWhatsapp
    ? buildGeneralWhatsAppUrl(undefined, {
        brandName: brand.businessName,
        whatsappDigits: brand.contact.whatsappDigits,
        defaultMessage: brand.contact.whatsappDefaultMessage,
      })
    : null;

  return (
    <section
      aria-label={`${brand.businessName} Showcase Hero`}
      className="border-b border-gold/25 bg-ivory"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 sm:py-14 lg:px-12 lg:py-16">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Content */}
          <div className="lg:col-span-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-burgundy">
              {hero.eyebrow}
            </p>
            <h1 className="mt-3 font-display text-3xl font-normal leading-[1.12] tracking-tight text-charcoal sm:text-4xl lg:text-5xl">
              {hero.headline}
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-text sm:text-base">
              {hero.subheadline}
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href={buildCollectionHref("all", { isDemoMode })}
                className="inline-flex items-center justify-center gap-2 bg-burgundy px-7 py-3.5 text-xs font-medium uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-deep-burgundy"
              >
                <span>{hero.primaryCtaLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 border border-charcoal/25 bg-white px-7 py-3.5 text-xs font-medium uppercase tracking-[0.18em] text-charcoal transition-colors hover:border-burgundy hover:text-burgundy"
                >
                  <MessageCircle className="h-4 w-4 text-burgundy" aria-hidden="true" />
                  <span>{hero.secondaryCtaLabel}</span>
                </a>
              ) : null}
            </div>

            {(brand.contact.locationLabel || whatsappUrl) && (
              <div className="mt-8 flex flex-wrap items-center gap-6 border-t border-gold/20 pt-5 text-xs text-muted-text">
                {brand.contact.locationLabel ? (
                  <span className="inline-flex items-center gap-2">
                    <Globe className="h-4 w-4 text-burgundy" aria-hidden="true" />
                    <span>{brand.contact.locationLabel}</span>
                  </span>
                ) : null}
                {whatsappUrl ? (
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-burgundy" aria-hidden="true" />
                    <span>Direct WhatsApp Assistance</span>
                  </span>
                ) : null}
              </div>
            )}
          </div>

          {/* Right Framed Image (Lightweight static presentation, zero GSAP) */}
          <div className="lg:col-span-6">
            <div className="mx-auto max-w-md border border-gold/30 bg-white p-2.5 shadow-sm sm:p-3.5 lg:ml-auto lg:mr-0">
              <div className="relative aspect-[3/4] w-full overflow-hidden bg-ivory-muted">
                <Image
                  src={heroImgSrc}
                  alt={hero.heroImageAlt}
                  fill
                  preload
                  fetchPriority="high"
                  sizes="(max-width: 1024px) 90vw, 448px"
                  onError={() => setFailedSrc(rawHeroImg)}
                  className="object-cover object-top"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
