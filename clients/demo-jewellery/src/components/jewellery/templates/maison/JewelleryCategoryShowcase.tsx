"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useBrand, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { CategoryImageFrame } from "@/components/shared/ui/CategoryImageFrame";
import { EditorialReveal, SectionHeader } from "@/components/shared/ui/MotionPrimitives";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import {
  resolveCategoryJewelleryLine,
  resolveJewelleryConfig,
} from "@/lib/storefront/jewellery-helpers";
import type { CategoryItem } from "@/types";

function JewelleryCategoryRow({
  eyebrow,
  title,
  items,
}: {
  eyebrow: string;
  title: string;
  items: CategoryItem[];
}) {
  const { isDemoMode } = usePackage();
  if (items.length === 0) return null;

  return (
    <div className="mt-10">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-gold/25 pb-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-burgundy">
            {eyebrow}
          </p>
          <h3 className="font-display mt-1 text-2xl font-normal text-charcoal sm:text-[1.75rem]">
            {title}
          </h3>
        </div>
        <Link
          href={buildCollectionHref("all", { isDemoMode })}
          className="editorial-link text-[11px] font-medium uppercase tracking-[0.18em] text-burgundy"
        >
          <span>View All</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((cat, idx) => (
          <EditorialReveal
            key={cat.slug}
            delay={idx * 0.06}
            className="group relative overflow-hidden border border-gold/30 bg-white shadow-xs transition-shadow duration-300 hover:shadow-md"
          >
            <Link
              href={buildCollectionHref(cat.slug, { isDemoMode })}
              className="focus-visible:ring-gold relative block focus-visible:ring-2 focus-visible:outline-none"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-ivory-muted">
                <CategoryImageFrame
                  src={cat.image}
                  alt={`${cat.title} — ${cat.subtitle}`}
                  sizes="(max-width: 640px) 94vw, (max-width: 1024px) 46vw, 31vw"
                  className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-deep-burgundy/75 via-charcoal/15 to-transparent opacity-80 transition-opacity duration-500 group-hover:opacity-95"
                />
                <div className="absolute inset-x-0 bottom-0 p-5 text-ivory">
                  <p className="font-display text-xl font-normal sm:text-2xl">{cat.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-ivory/80">{cat.subtitle}</p>
                  <span className="mt-3 inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-light group-hover:text-ivory">
                    <span>Explore Vault</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </div>
            </Link>
          </EditorialReveal>
        ))}
      </div>
    </div>
  );
}

export function JewelleryCategoryShowcase() {
  const { categories } = usePlatform();
  const { brand } = useBrand();
  const jCfg = useMemo(() => resolveJewelleryConfig(brand), [brand]);

  const { luxuryCats, fashionCats, customCats } = useMemo(() => {
    const lux: CategoryItem[] = [];
    const fash: CategoryItem[] = [];
    const other: CategoryItem[] = [];

    for (const c of categories) {
      const line = resolveCategoryJewelleryLine(c);
      if (line === "luxury") lux.push(c);
      else if (line === "fashion") fash.push(c);
      else other.push(c);
    }
    return { luxuryCats: lux, fashionCats: fash, customCats: other };
  }, [categories]);

  if (categories.length === 0) return null;

  return (
    <section
      id="jewellery-categories"
      aria-label="Jewellery Collections by Category"
      className="bg-ivory py-14 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <SectionHeader
          eyebrow="Curated Vaults"
          title="Explore Jewellery Houses"
          subtitle="Structured across heirloom fine metals and trend-led fashion bijouterie."
        />

        {jCfg.styleMode !== "fashion" ? (
          <JewelleryCategoryRow
            eyebrow="Luxury Fine Jewellery"
            title="Gold · Diamond · Bridal"
            items={luxuryCats}
          />
        ) : null}

        {jCfg.styleMode !== "luxury" ? (
          <JewelleryCategoryRow
            eyebrow="Contemporary Fashion Jewellery"
            title="Artificial · Oxidised · Western"
            items={fashionCats}
          />
        ) : null}

        {customCats.length > 0 ? (
          <JewelleryCategoryRow
            eyebrow="Signature Store Collections"
            title="Curated Releases"
            items={customCats}
          />
        ) : null}
      </div>
    </section>
  );
}
