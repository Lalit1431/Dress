"use client";

import React from "react";
import Image from "next/image";
import { useBrand } from "@/components/shared/providers/PlatformProvider";
import { useHeroTimeline } from "@/hooks/useHeroTimeline";
import { AnimatedHeroHeading } from "@/components/fashion/shared/AnimatedHeroHeading";
import { HeroBackgroundPanel } from "@/components/fashion/shared/HeroBackgroundPanel";
import { HeroFashionModel } from "@/components/fashion/shared/HeroFashionModel";
import { PromotionalBadge } from "@/components/fashion/shared/PromotionalBadge";
import { RotatingTextBadge } from "@/components/fashion/shared/RotatingTextBadge";
import { DecorativeStar } from "@/components/fashion/shared/DecorativeStar";
import {
  AnimatedSVGArrow,
  AnimatedSVGSquiggle,
} from "@/components/fashion/shared/AnimatedSVGArrow";
import { HeroCollectionCTA } from "@/components/fashion/templates/couture/HeroCollectionCTA";
import { AnimatedCategoryStrip } from "@/components/fashion/templates/couture/AnimatedCategoryStrip";
import { OverrideSlotRenderer } from "@/lib/templates/component-registry";

export function AnimatedHeroSection() {
  const { containerRef, badgeSpinRef } = useHeroTimeline();
  const { brand } = useBrand();
  const ph = brand.homepage.premiumHero;

  return (
    <section
      ref={containerRef}
      aria-label={`${brand.businessName} Editorial Hero`}
      className="relative overflow-hidden border-b border-gold/30 bg-ivory"
    >
      {/* Subtle Sunlit Editorial Texture Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_16%,rgba(234,201,206,0.32),transparent_46%),radial-gradient(circle_at_82%_24%,rgba(197,164,109,0.18),transparent_50%),linear-gradient(125deg,rgba(255,255,255,0.5)_0%,rgba(249,245,239,0.22)_46%,rgba(242,236,225,0.6)_100%)]"
      />
      {/* Diagonal soft daylight studio streaks matching sunlit editorial mood */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-0 h-full w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/40 to-transparent opacity-75"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-[28%] top-0 h-full w-1/4 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-60"
      />

      <div className="relative mx-auto max-w-[1440px] px-4 pt-4 sm:px-6 sm:pt-5 lg:px-12 lg:pt-5">
        {/* Stage 2: Oversized Editorial Headline */}
        <AnimatedHeroHeading />

        {/* Desktop 3-Column Editorial Stage + Mobile Reordered Composition */}
        <div className="relative mt-2 grid grid-cols-1 items-end gap-5 lg:-mt-10 lg:grid-cols-12 lg:gap-4 xl:-mt-12">
          {/* Left-Side Promotional & Rotating Badge Cluster (Desktop Col 1-4, Mobile Order 2) */}
          <div className="order-2 flex flex-col justify-between gap-5 pb-2 sm:flex-row sm:items-center lg:order-1 lg:col-span-4 lg:flex-col lg:items-start lg:gap-6 lg:pb-6">
            <PromotionalBadge />

            {/* Circular Detail Thumbnail + Overlapping Rotating Fashion Badge */}
            <div className="flex items-center">
              <div
                data-hero-left
                className="relative h-22 w-22 shrink-0 overflow-hidden rounded-full border-2 border-gold/60 bg-ivory-muted shadow-md will-change-transform sm:h-24 sm:w-24"
              >
                <Image
                  src={ph.promoThumbnailImage}
                  alt={ph.promoThumbnailAlt}
                  fill
                  sizes="96px"
                  className="object-cover object-center"
                />
              </div>

              <div className="-ml-6 z-10">
                <RotatingTextBadge badgeSpinRef={badgeSpinRef} />
              </div>
            </div>

            <div data-hero-left className="hidden lg:block will-change-transform">
              <AnimatedSVGSquiggle />
            </div>
          </div>

          {/* Center Layered Model + Rounded Burgundy Panel (Desktop Col 5-8, Mobile Order 1) */}
          <div className="relative order-1 mx-auto flex w-full max-w-[340px] flex-col items-center justify-end pt-2 sm:max-w-[380px] sm:pt-3 lg:order-2 lg:col-span-4 lg:max-w-none lg:pt-0">
            <HeroBackgroundPanel />
            <HeroFashionModel />
          </div>

          {/* Right-Side Decorative Stars, Hand-Drawn Arrow & Collection CTA (Desktop Col 9-12, Mobile Order 3) */}
          <div className="order-3 flex flex-col items-start justify-between gap-4 pb-6 lg:col-span-4 lg:items-end lg:pb-8 lg:pl-8">
            <div
              data-hero-right
              className="hidden items-center gap-4 self-end lg:flex will-change-transform"
            >
              <OverrideSlotRenderer
                slot="HeroAnimation"
                fallback={
                  <>
                    <DecorativeStar variant="fourPoint" className="h-4 w-4 text-gold/85" />
                    <DecorativeStar variant="petalDual" className="h-12 w-12" />
                  </>
                }
              />
            </div>

            <div className="flex w-full flex-col items-start lg:max-w-xs">
              <div
                data-hero-right
                className="mb-1 hidden self-end pr-8 lg:block will-change-transform"
              >
                <AnimatedSVGArrow />
              </div>
              <HeroCollectionCTA />
            </div>
          </div>
        </div>
      </div>

      {/* Stage 6: Bottom Category Navigation Strip */}
      <AnimatedCategoryStrip />
    </section>
  );
}
