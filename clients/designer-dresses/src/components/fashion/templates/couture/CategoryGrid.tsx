"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { usePlatform } from "@/components/shared/providers/PlatformProvider";
import { EditorialReveal, SectionHeader } from "@/components/shared/ui/MotionPrimitives";
import { CategoryImageFrame } from "@/components/shared/ui/CategoryImageFrame";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { cn } from "@/lib/utils";

const bentoPositions: Record<string, string> = {
  lehengas:
    "md:col-span-2 lg:col-span-5 lg:row-span-2 aspect-[3/4] lg:aspect-auto lg:min-h-[540px]",
  sarees: "lg:col-span-4 aspect-[3/4] lg:aspect-auto lg:min-h-[260px]",
  "anarkali-suits": "lg:col-span-3 aspect-[3/4] lg:aspect-auto lg:min-h-[260px]",
  "designer-gowns": "md:col-span-2 lg:col-span-7 aspect-[4/3] lg:aspect-auto lg:min-h-[260px]",
  "sharara-sets": "lg:col-span-4 aspect-[3/4] lg:aspect-auto lg:min-h-[320px]",
  "wedding-wear": "lg:col-span-4 aspect-[3/4] lg:aspect-auto lg:min-h-[320px]",
  "festive-wear": "lg:col-span-2 aspect-[3/4] lg:aspect-auto lg:min-h-[320px]",
  "party-wear": "lg:col-span-2 aspect-[3/4] lg:aspect-auto lg:min-h-[320px]",
};

export function CategoryGrid() {
  const { categories, isDemoMode } = usePlatform();

  if (categories.length === 0) return null;

  return (
    <section
      id="categories"
      aria-labelledby="heading-categories"
      className="py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <SectionHeader
          eyebrow="Curated Silhouettes"
          title="Discover Your Style"
          subtitle="Every occasion deserves something extraordinary."
        />

        <div className="mt-12 grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-12">
          {categories.map((category, idx) => (
            <EditorialReveal
              key={category.slug}
              delay={idx * 0.05}
              className={cn(
                "group border-gold/25 bg-ivory-muted relative overflow-hidden border",
                bentoPositions[category.slug] ?? "aspect-[3/4] lg:col-span-3"
              )}
            >
              <Link
                href={buildCollectionHref(category.slug, { isDemoMode })}
                className="focus-visible:ring-gold relative block h-full w-full focus-visible:ring-2 focus-visible:outline-none"
              >
                <CategoryImageFrame
                  src={category.image}
                  alt={`${category.title}${category.subtitle ? ` — ${category.subtitle}` : ""}`}
                  sizes="(max-width: 768px) 48vw, (max-width: 1280px) 33vw, 40vw"
                  className="object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                />

                <div
                  className="from-charcoal/85 via-charcoal/25 group-hover:from-deep-burgundy/90 absolute inset-0 bg-gradient-to-t to-transparent transition-opacity duration-500"
                  aria-hidden="true"
                />

                <div className="text-ivory absolute inset-x-0 bottom-0 p-4 sm:p-6">
                  {typeof category.count === "number" ? (
                    <p className="text-gold-light mb-1 text-[10px] font-medium tracking-[0.2em] uppercase">
                      {category.count === 1 ? "1 Style" : `${category.count} Styles`}
                    </p>
                  ) : null}
                  <h3 className="font-display text-lg leading-tight font-normal sm:text-xl lg:text-2xl">
                    {category.title}
                  </h3>
                  {category.subtitle ? (
                    <p className="text-ivory/80 mt-1 hidden text-xs sm:block">{category.subtitle}</p>
                  ) : null}
                  <span className="text-gold-light group-hover:text-ivory mt-3 inline-flex items-center gap-1.5 text-[10px] font-medium tracking-[0.22em] uppercase transition-colors sm:text-[11px]">
                    <span>Explore Collection</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1.5"
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </Link>
            </EditorialReveal>
          ))}
        </div>
      </div>
    </section>
  );
}
