"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { usePlatform } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { useJewelleryLocale } from "@/components/jewellery/shared/JewelleryLocaleContext";

export function JewelleryBridalCollectionsV2() {
  const { occasions, isDemoMode } = usePlatform();
  const { copy } = useJewelleryLocale();

  if (occasions.length === 0) return null;

  return (
    <section
      aria-label={copy.bridal.title}
      className="border-b border-gold/30 bg-[#F5EBDD] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.28em] text-burgundy uppercase">
              {copy.bridal.eyebrow}
            </p>
            <h2 className="font-display mt-2 text-3xl font-normal text-charcoal sm:text-4xl">
              {copy.bridal.title}
            </h2>
            <p className="mt-2 max-w-xl text-sm text-[#5C4B4E]">{copy.bridal.subtitle}</p>
          </div>
          <Link
            href={buildCollectionHref("all", { isDemoMode })}
            className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.18em] text-burgundy uppercase hover:text-burgundy"
          >
            <span>{copy.categories.viewAll}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {occasions.map((occ) => (
            <Link
              key={occ.slug}
              href={occ.href}
              className="group relative flex min-h-[340px] flex-col justify-end overflow-hidden rounded-xl border border-gold/45 bg-deep-burgundy p-6 text-ivory"
            >
              <Image
                src={occ.image}
                alt={occ.title}
                fill
                sizes="(max-width: 768px) 92vw, 30vw"
                className="object-cover object-center opacity-70 transition-transform duration-700 group-hover:scale-105"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-deep-burgundy via-deep-burgundy/45 to-transparent"
                aria-hidden="true"
              />
              <div className="relative z-10">
                <span className="text-[10px] font-semibold tracking-[0.26em] text-gold-light uppercase">
                  {occ.eyebrow}
                </span>
                <h3 className="font-display mt-1.5 text-2xl font-normal text-ivory">
                  {occ.title}
                </h3>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-ivory/80">
                  {occ.description}
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.18em] text-gold uppercase">
                  <span>{copy.bridal.exploreCta}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
