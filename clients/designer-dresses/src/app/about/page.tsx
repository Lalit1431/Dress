"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Globe, MessageCircle, Sparkles } from "lucide-react";
import { useBrand, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";

export default function AboutPage() {
  const { brand } = useBrand();
  const { isDemoMode } = usePackage();
  const { runtimeStatus } = usePlatform();
  const isLoadingTenant = runtimeStatus === "loading";

  if (isLoadingTenant && !isDemoMode) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-12">
        <div className="bg-ivory-muted h-80 w-full animate-pulse" />
      </div>
    );
  }

  const hasWhatsapp = Boolean(brand.contact.whatsappDigits?.trim());
  const whatsappUrl = hasWhatsapp
    ? buildGeneralWhatsAppUrl(undefined, {
        brandName: brand.businessName,
        whatsappDigits: brand.contact.whatsappDigits,
        defaultMessage: brand.contact.whatsappDefaultMessage,
      })
    : null;

  return (
    <div className="py-12 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-6">
            <div className="relative mx-auto max-w-lg border border-gold/30 bg-ivory-muted lg:ml-0">
              <div className="relative aspect-[3/4] w-full overflow-hidden">
                <Image
                  src={brand.homepage.about.image || "/images/editorial/brand-story.jpg"}
                  alt={brand.homepage.about.imageAlt || `${brand.businessName} story`}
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
            {brand.tagline ? (
              <p className="mt-2 font-editorial text-xl italic text-burgundy">
                {brand.tagline}
              </p>
            ) : null}

            {brand.homepage.about.paragraphs.length > 0 ? (
              <div className="mt-6 space-y-4 text-sm leading-relaxed text-muted-text sm:text-base">
                {brand.homepage.about.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            ) : (
              <p className="mt-6 text-sm leading-relaxed text-muted-text sm:text-base">
                Curated couture silhouettes and occasion ensembles crafted for enduring elegance.
              </p>
            )}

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
              {brand.contact.locationLabel ? (
                <div className="flex items-start gap-3">
                  <Globe className="mt-0.5 h-4 w-4 shrink-0 text-burgundy" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-charcoal">
                      Global Reach
                    </p>
                    <p className="mt-1 text-xs text-muted-text">{brand.contact.locationLabel}</p>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href={buildCollectionHref("all", { isDemoMode })}
                className="inline-flex items-center gap-2 bg-burgundy px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-deep-burgundy"
              >
                <span>Browse Collections</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 border border-charcoal/25 bg-white px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-charcoal transition-colors hover:border-burgundy hover:text-burgundy"
                >
                  <MessageCircle className="h-4 w-4 text-burgundy" aria-hidden="true" />
                  <span>Chat on WhatsApp</span>
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
