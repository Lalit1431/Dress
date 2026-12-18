"use client";

import React from "react";
import { useBrand } from "@/components/shared/providers/PlatformProvider";

export function AnimatedHeroHeading() {
  const { brand } = useBrand();
  const ph = brand.homepage.premiumHero;

  return (
    <div className="relative z-20 text-center sm:text-left">
      <h1
        className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 font-display font-bold uppercase leading-[0.94] tracking-[-0.02em] text-charcoal sm:flex-nowrap sm:justify-between sm:gap-x-3 lg:gap-x-4"
        style={{ fontSize: "clamp(1.85rem, 6.2vw, 5.95rem)" }}
      >
        <span className="inline-block overflow-hidden py-1">
          <span data-hero-heading-word className="inline-block will-change-transform">
            {ph.headlineLeft}
          </span>
        </span>

        {/* Animated central medallion star */}
        <span
          data-hero-heading-star
          aria-hidden="true"
          className="inline-flex h-[0.76em] w-[0.76em] shrink-0 items-center justify-center rounded-full bg-deep-burgundy text-ivory shadow-sm ring-1 ring-gold/45 will-change-transform"
        >
          <svg
            data-hero-heading-star-inner
            viewBox="0 0 36 36"
            className="h-[58%] w-[58%] will-change-transform"
            fill="currentColor"
          >
            <path d="M18 1.5C19.6 10.6 25.4 16.4 34.5 18C25.4 19.6 19.6 25.4 18 34.5C16.4 25.4 10.6 19.6 1.5 18C10.6 16.4 16.4 10.6 18 1.5Z" />
          </svg>
        </span>

        <span className="inline-block overflow-hidden py-1">
          <span data-hero-heading-word className="inline-block will-change-transform">
            {ph.headlineRight}
          </span>
        </span>
      </h1>

      <p
        data-hero-subheading
        className="mt-2 text-center font-sans text-[11px] font-medium uppercase tracking-[0.32em] text-burgundy sm:mt-2.5 sm:text-left sm:text-xs sm:tracking-[0.4em]"
      >
        {ph.supportingHeading}
      </p>
    </div>
  );
}
