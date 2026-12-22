"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useBrand } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";

export function HeroCollectionCTA() {
  const { brand, isDemoMode } = useBrand();
  const ph = brand.homepage.premiumHero;
  const href = isDemoMode ? ph.ctaHref : buildCollectionHref("all", { isDemoMode });

  return (
    <div data-hero-right className="flex flex-col items-start will-change-transform">
      <Link
        href={href}
        className="group relative inline-flex items-center gap-3 overflow-hidden rounded-full border border-charcoal/35 bg-ivory/85 px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-charcoal shadow-xs transition-all duration-300 hover:border-burgundy hover:bg-burgundy hover:text-ivory hover:shadow-[0_12px_28px_-14px_rgba(101,28,50,0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
      >
        <span className="relative">
          {ph.ctaLabel}
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 left-0 h-px w-full origin-left scale-x-0 bg-gold-light transition-transform duration-300 group-hover:scale-x-100"
          />
        </span>
        <ArrowRight
          className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1.5"
          aria-hidden="true"
        />
      </Link>

      <p className="mt-4 max-w-xs text-xs leading-relaxed text-muted-text sm:text-[13px]">
        {ph.description}
      </p>
    </div>
  );
}
