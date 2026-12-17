"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Globe, MessageCircle, Sparkles } from "lucide-react";
import { useBrand, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { PlatformAboutView } from "@/components/platform/PlatformRouteViews";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";

export default function AboutPage() {
  const { brand } = useBrand();
  const { source, isProductionMode } = usePlatform();

  if (source !== "d1_tenant" && !isProductionMode) {
    return <PlatformAboutView />;
  }
  const whatsappUrl = buildGeneralWhatsAppUrl(undefined, {
    brandName: brand.businessName,
    whatsappDigits: brand.contact.whatsappDigits,
    defaultMessage: brand.contact.whatsappDefaultMessage,
  });

  return (
    <div className="py-12 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-6">
            <div className="relative mx-auto max-w-lg border border-gold/30 bg-ivory-muted lg:ml-0">
              <div className="relative aspect-[3/4] w-full overflow-hidden">
                <Image
                  src={brand.homepage.about.image}
                  alt={brand.homepage.about.imageAlt}
                  fill
                  sizes="(max-width: 1024px) 92vw, 44vw"
                  className="object-cover object-center"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-burgundy">
              {brand.homepage.about.eyebrow}
            </p>
            <h1 className="mt-3 font-display text-3xl font-normal leading-tight text-charcoal sm:text-4xl lg:text-5xl">
              {brand.businessName}
            </h1>
            <p className="mt-2 font-editorial text-xl italic text-burgundy">
              {brand.tagline}
            </p>

            <div className="mt-6 space-y-4 text-sm leading-relaxed text-muted-text sm:text-base">
              {brand.homepage.about.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>

            <div className="mt-8 grid gap-4 border-y border-gold/25 py-6 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-charcoal">
                    Craft & Curation
                  </p>
                  <p className="mt-1 text-xs text-muted-text">
                    Curated silhouettes selected for quality embroidery, drape & finish.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Globe className="mt-0.5 h-4 w-4 shrink-0 text-burgundy" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-charcoal">
                    Global Reach
                  </p>
                  <p className="mt-1 text-xs text-muted-text">{brand.contact.locationLabel}</p>
                </div>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/collections/all"
                className="inline-flex items-center gap-2 bg-burgundy px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-deep-burgundy"
              >
                <span>Browse Collections</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 border border-charcoal/25 bg-white px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-charcoal transition-colors hover:border-burgundy hover:text-burgundy"
              >
                <MessageCircle className="h-4 w-4 text-burgundy" aria-hidden="true" />
                <span>Chat on WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
