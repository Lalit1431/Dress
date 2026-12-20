"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { heroConfig } from "@/data/hero";
import { usePlatform } from "@/components/shared/providers/PlatformProvider";
import type { Product } from "@/types";

function getCategoryCountLabel(products: Product[], slug: string): string | null {
  const count = products.filter(
    (p) => p.categorySlug === slug || (slug === "festive-wear" && p.occasion.includes("festive-moments"))
  ).length;
  if (count <= 0) return null;
  return count === 1 ? "1 Style" : `${count} Styles`;
}

export function AnimatedCategoryStrip() {
  const { source, categories, products } = usePlatform();
  const stripItems =
    source === "d1_tenant"
      ? categories.slice(0, 6).map((c) => ({
          slug: c.slug,
          label: c.title.toUpperCase(),
          href: `/collections/${c.slug}`,
          image: c.image,
        }))
      : heroConfig.bottomCategories;

  if (stripItems.length === 0) return null;

  return (
    <nav
      aria-label="Hero category quick navigation"
      className="relative z-30 border-t border-gold/30 bg-ivory/92 backdrop-blur-md"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-3.5 sm:px-6 lg:px-10 lg:py-4">
        <div className="no-scrollbar flex items-center gap-5 overflow-x-auto pb-1 lg:grid lg:grid-cols-6 lg:gap-4 lg:overflow-visible lg:pb-0">
          {stripItems.map((cat) => {
            const countLabel = getCategoryCountLabel(products, cat.slug);
            return (
              <Link
                key={cat.label}
                href={cat.href}
                data-hero-category
                className="group flex shrink-0 items-center gap-3 rounded-full border border-transparent py-1 pr-2 transition-colors hover:border-gold/35 hover:bg-white/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold will-change-transform"
              >
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-gold/40 bg-ivory-muted shadow-xs">
                  <Image
                    src={cat.image}
                    alt={cat.label}
                    fill
                    sizes="48px"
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
