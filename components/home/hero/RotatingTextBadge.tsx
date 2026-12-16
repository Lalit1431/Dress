"use client";

import React, { useId } from "react";
import type gsap from "gsap";
import { heroConfig } from "@/data/hero";
import { useBrand } from "@/components/providers/PlatformProvider";

interface RotatingTextBadgeProps {
  badgeSpinRef: React.MutableRefObject<gsap.core.Tween | null>;
}

export function RotatingTextBadge({ badgeSpinRef }: RotatingTextBadgeProps) {
  const pathId = useId();
  const { brand, brandCustomization } = useBrand();

  const badgeText = brandCustomization?.businessName
    ? `EXPLORE OUR COLLECTION • ${brand.shortName.toUpperCase()} • `
    : heroConfig.promo.rotatingBadgeText;

  return (
    <div
      data-hero-left
      onMouseEnter={() => badgeSpinRef.current?.pause()}
      onMouseLeave={() => badgeSpinRef.current?.resume()}
      className="group relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full border border-gold/45 bg-ivory/90 shadow-[0_12px_30px_-14px_rgba(101,28,50,0.35)] transition-transform duration-300 hover:scale-105 will-change-transform sm:h-28 sm:w-28"
    >
      {/* Continuously Rotating Circular SVG Text */}
      <svg
        data-hero-badge-ring
        viewBox="0 0 120 120"
        className="h-full w-full text-charcoal will-change-transform"
        aria-hidden="true"
      >
        <defs>
          <path
            id={pathId}
            d="M 60, 60 m -43, 0 a 43,43 0 1,1 86,0 a 43,43 0 1,1 -86,0"
          />
        </defs>
        <text
          fill="currentColor"
          textLength="264"
          lengthAdjust="spacing"
          className="font-sans text-[8.2px] font-semibold uppercase tracking-[0.16em]"
        >
          <textPath href={`#${pathId}`} startOffset="0%">
            {badgeText}
          </textPath>
        </text>
      </svg>

      {/* Stationary Center Medallion */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute flex h-10 w-10 items-center justify-center rounded-full bg-burgundy text-gold-light shadow-inner ring-2 ring-ivory sm:h-11 sm:w-11"
      >
        <svg viewBox="0 0 28 28" fill="currentColor" className="h-5 w-5">
          <path d="M14 1.5C15.3 8.8 19.2 12.7 26.5 14C19.2 15.3 15.3 19.2 14 26.5C12.7 19.2 8.8 15.3 1.5 14C8.8 12.7 12.7 8.8 14 1.5Z" />
        </svg>
      </div>
      <span className="sr-only">Explore Our Collection — {brand.businessName}</span>
    </div>
  );
}
