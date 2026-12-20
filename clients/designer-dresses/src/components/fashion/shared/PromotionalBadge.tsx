"use client";

import React from "react";
import { Sparkles } from "lucide-react";
import { useBrand } from "@/components/shared/providers/PlatformProvider";

export function PromotionalBadge() {
  const { brand } = useBrand();
  const ph = brand.homepage.premiumHero;

  return (
    <div data-hero-left className="flex items-start gap-3.5 will-change-transform">
      <div
        data-hero-float
        className="relative flex h-11 w-11 shrink-0 items-center justify-center text-burgundy will-change-transform"
        aria-hidden="true"
      >
        <svg viewBox="0 0 48 48" fill="currentColor" className="h-full w-full drop-shadow-xs">
          <path d="M24 2 L28.4 6.2 L34.4 4.8 L36.6 10.6 L42.4 11.8 L41.8 17.8 L46.4 21.6 L43.2 26.8 L45.6 32.4 L40.2 35.4 L39.8 41.4 L33.8 41.6 L30.8 46.8 L25.2 44.2 L20 47.4 L16.2 42.6 L10.2 43.2 L9 37.2 L3.2 35 L4.6 29 L0.4 24.6 L4.6 20.2 L3.2 14.2 L9 12 L10.2 6 L16.2 6.6 L20 1.8 L25.2 5 Z" />
        </svg>
        <Sparkles className="absolute h-4 w-4 text-ivory" strokeWidth={1.8} />
      </div>

      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-gold">
          {ph.promoBadgeLabel}
        </p>
        <p className="font-display text-2xl font-normal tracking-tight text-charcoal sm:text-[1.75rem]">
          {ph.promoHeadline}
        </p>
        <p className="mt-1 max-w-[190px] text-xs leading-relaxed text-muted-text">
          {ph.promoSubtext}
        </p>
      </div>
    </div>
  );
}
