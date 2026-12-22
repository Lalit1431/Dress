"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { CategoryImageFrame } from "@/components/shared/ui/CategoryImageFrame";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { useJewelleryLocale } from "@/components/jewellery/shared/JewelleryLocaleContext";
import { JewelleryFiligreeCrest } from "@/components/jewellery/shared/JewelleryFiligreeFrame";

export function JewelleryCategoryGridV2() {
  const { categories } = usePlatform();
  const { isDemoMode } = usePackage();
  const { locale, copy } = useJewelleryLocale();

  if (categories.length === 0) return null;

  return (
    <section
      id="jewellery-categories"
      aria-label={copy.categories.title}
      className="border-b border-gold/30 bg-ivory py-16 sm:py-20"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="flex flex-col items-center text-center">
          <p className="text-[11px] font-semibold tracking-[0.28em] text-burgundy uppercase">
            {copy.categories.eyebrow}
          </p>
          <h2 className="font-display mt-2 text-3xl font-normal text-charcoal sm:text-4xl">
            {copy.categories.title}
          </h2>
          <JewelleryFiligreeCrest className="mt-3 text-gold" />
          <p className="mt-3 max-w-2xl text-sm text-[#5C4B4E] sm:text-base">
            {copy.categories.subtitle}
          </p>
        </div>

        <div className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">
          {categories.map((cat) => {
            const title = locale === "mr" && cat.titleMr ? cat.titleMr : cat.title;
            const subtitle = locale === "mr" && cat.subtitleMr ? cat.subtitleMr : cat.subtitle;
            return (
              <Link
                key={cat.slug}
                href={buildCollectionHref(cat.slug, { isDemoMode })}
                className="group flex flex-col overflow-hidden rounded-xl border border-gold/35 bg-white transition-all duration-300 hover:-translate-y-1 hover:border-burgundy hover:shadow-lg"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F5EBDD]">
                  <CategoryImageFrame
                    src={cat.image}
                    alt={title}
                    sizes="(max-width: 768px) 46vw, 23vw"
                    className="object-cover object-center transition-transform duration-500 group-hover:scale-105"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-deep-burgundy/45 via-transparent to-transparent"
                    aria-hidden="true"
                  />
                  <span className="absolute right-3 bottom-3 flex h-8 w-8 items-center justify-center rounded-full border border-gold/60 bg-burgundy/90 text-ivory transition-colors group-hover:bg-gold group-hover:text-charcoal">
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <h3 className="font-display text-lg font-medium text-charcoal group-hover:text-burgundy">
                      {title}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#5C4B4E]">
                      {subtitle}
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
