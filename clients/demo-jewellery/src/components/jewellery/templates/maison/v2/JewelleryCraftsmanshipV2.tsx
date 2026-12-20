"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useBrand } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { useJewelleryLocale } from "@/components/jewellery/shared/JewelleryLocaleContext";
import { JewelleryFiligreeCrest } from "@/components/jewellery/shared/JewelleryFiligreeFrame";

export function JewelleryCraftsmanshipV2() {
  const { brand, isDemoMode } = useBrand();
  const { locale, copy } = useJewelleryLocale();
  const jCfg = brand.homepage.jewelleryTemplate;

  const title = jCfg?.atelierBannerTitle || copy.craftsmanship.title;
  const description =
    locale === "mr" && jCfg?.atelierBannerDescriptionMr
      ? jCfg.atelierBannerDescriptionMr
      : jCfg?.atelierBannerDescription || brand.description;

  const pillars = jCfg?.craftsmanshipPillars ?? [];

  return (
    <section
      id="jewellery-craft"
      aria-label={copy.craftsmanship.title}
      className="border-b border-gold/35 bg-burgundy py-16 text-ivory sm:py-20"
    >
      <div className="mx-auto grid max-w-[1440px] items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-14 lg:px-10">
        <div className="lg:col-span-5">
          <div className="relative aspect-[4/5] overflow-hidden rounded-2xl border border-gold/50 bg-deep-burgundy">
            <Image
              src={jCfg?.atelierBannerImage || "/images/jewellery/atelier-craft-banner.jpg"}
              alt={jCfg?.atelierBannerImageAlt || `${brand.businessName} craftsmanship showcase`}
              fill
              sizes="(max-width: 1024px) 92vw, 38vw"
              className="object-cover object-center"
            />
          </div>
        </div>

        <div className="flex flex-col items-start gap-5 lg:col-span-7">
          <p className="text-[11px] font-semibold tracking-[0.28em] text-gold-light uppercase">
            {jCfg?.atelierBannerEyebrow || copy.craftsmanship.eyebrow}
          </p>
          <h2 className="font-display text-3xl font-normal text-ivory sm:text-4xl">
            {title}{" "}
            {jCfg?.atelierBannerSubtitle ? (
              <span className="text-gold-light italic">{jCfg.atelierBannerSubtitle}</span>
            ) : null}
          </h2>
          <JewelleryFiligreeCrest />
          <p className="max-w-2xl text-sm leading-relaxed text-ivory/85 sm:text-base">
            {description}
          </p>

          {pillars.length > 0 ? (
            <div className="mt-2 grid w-full gap-4 sm:grid-cols-3">
              {pillars.map((pillar) => (
                <div
                  key={pillar.title}
                  className="rounded-xl border border-gold/35 bg-deep-burgundy/75 p-4"
                >
                  <p className="text-[10px] font-semibold tracking-[0.2em] text-gold uppercase">
                    {pillar.badge}
                  </p>
                  <h3 className="font-display mt-1.5 text-base text-ivory">
                    {pillar.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-ivory/75">
                    {pillar.detail}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          <Link
            href={buildCollectionHref("all", { isDemoMode })}
            className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-md bg-gold px-6 py-2.5 text-xs font-semibold tracking-[0.16em] text-charcoal uppercase transition-colors hover:bg-gold-light"
          >
            <span>{copy.craftsmanship.cta}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
