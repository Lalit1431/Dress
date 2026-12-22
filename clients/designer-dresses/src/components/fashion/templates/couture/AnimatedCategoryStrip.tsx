"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { heroConfig } from "@/data/hero";
import { usePlatform } from "@/components/shared/providers/PlatformProvider";
import { CategoryImageFrame } from "@/components/shared/ui/CategoryImageFrame";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";

export function AnimatedCategoryStrip() {
  const { isDemoMode, categories } = usePlatform();

  const stripItems = !isDemoMode
    ? categories.slice(0, 6).map((c) => ({
        slug: c.slug,
        label: c.title.toUpperCase(),
        href: buildCollectionHref(c.slug, { isDemoMode }),
        image: c.image,
        count: c.count,
      }))
    : heroConfig.bottomCategories.map((c) => ({
        slug: c.slug,
        label: c.label,
        href: buildCollectionHref(c.slug, { isDemoMode: true }),
        image: c.image,
        count: undefined as number | undefined,
      }));

  if (stripItems.length === 0) return null;

  return (
    <nav
      aria-label="Hero category quick navigation"
      className="relative z-30 border-t border-gold/30 bg-ivory/92 backdrop-blur-md"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-3.5 sm:px-6 lg:px-10 lg:py-4">
        <div className="no-scrollbar flex items-center gap-5 overflow-x-auto pb-1 lg:grid lg:grid-cols-6 lg:gap-4 lg:overflow-visible lg:pb-0">
          {stripItems.map((cat) => {
            const countLabel =
              typeof cat.count === "number" && cat.count > 0
                ? cat.count === 1
                  ? "1 Style"
                  : `${cat.count} Styles`
                : null;
            return (
              <Link
                key={`${cat.slug}-${cat.label}`}
                href={cat.href}
                data-hero-category
                className="group flex shrink-0 items-center gap-3 rounded-full border border-transparent py-1 pr-2 transition-colors hover:border-gold/35 hover:bg-white/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold will-change-transform"
              >
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-gold/40 bg-ivory-muted shadow-xs">
                  <CategoryImageFrame
                    src={cat.image}
                    alt={cat.label}
                    sizes="48px"
                    iconClassName="h-4 w-4"
                    className="object-cover object-top transition-transform duration-500 ease-out group-hover:scale-110"
                  />
                </div>

                <div className="min-w-0">
                  {countLabel ? (
                    <p className="text-[9px] font-medium uppercase tracking-[0.18em] text-muted-text">
                      {countLabel}
                    </p>
                  ) : null}
                  <div className="flex items-center gap-1.5">
                    <span className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.12em] text-charcoal transition-colors group-hover:text-burgundy">
                      {cat.label}
                    </span>
                    <ArrowRight
                      className="h-3 w-3 shrink-0 text-burgundy/70 transition-transform duration-300 group-hover:translate-x-1 group-hover:text-burgundy"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
