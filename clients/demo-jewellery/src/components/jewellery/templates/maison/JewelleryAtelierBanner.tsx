"use client";

import React, { useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useBrand, usePackage } from "@/components/shared/providers/PlatformProvider";
import { Button } from "@/components/shared/ui/Button";
import { EditorialReveal } from "@/components/shared/ui/MotionPrimitives";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { resolveJewelleryConfig } from "@/lib/storefront/jewellery-helpers";

export function JewelleryAtelierBanner() {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();
  const { brand } = useBrand();
  const { isDemoMode } = usePackage();
  const cfg = useMemo(() => resolveJewelleryConfig(brand), [brand]);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"],
  });

  const mainParallaxY = useTransform(scrollYProgress, [0, 1], [-22, 22]);
  const insetParallaxY = useTransform(scrollYProgress, [0, 1], [24, -24]);

  return (
    <section
      ref={sectionRef}
      id="jewellery-atelier"
      aria-label="Master Karigar Atelier Showcase"
      className="relative overflow-hidden border-y border-gold/30 bg-deep-burgundy py-16 text-ivory sm:py-24 lg:py-28"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 hidden h-full w-1/3 bg-gold/[0.06] lg:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/55 to-transparent"
      />

      <div className="relative mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Layered Jewellery Visuals */}
          <div className="relative lg:col-span-7">
            <div className="relative grid grid-cols-12 items-end gap-4 sm:gap-6">
              <motion.div
                style={prefersReduced ? undefined : { y: mainParallaxY }}
                className="col-span-10 sm:col-span-9"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden border border-gold/45 bg-burgundy shadow-2xl">
                  <Image
                    src={cfg.atelierBannerImage}
                    alt={cfg.atelierBannerImageAlt}
                    fill
                    sizes="(max-width: 1024px) 90vw, 48vw"
                    className="object-cover object-center"
                  />
                </div>
              </motion.div>

              <motion.div
                style={prefersReduced ? undefined : { y: insetParallaxY }}
                className="col-span-5 -ml-20 mb-4 border border-gold/55 bg-ivory p-2 shadow-2xl sm:col-span-4 sm:-ml-16 sm:mb-8 sm:p-2.5"
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-ivory-muted">
                  <Image
                    src="/images/jewellery/cat-diamond-jewellery.jpg"
                    alt="Hand-cut diamond and emerald stone setting detail"
                    fill
                    sizes="(max-width: 1024px) 36vw, 18vw"
                    className="object-cover object-center"
                  />
                </div>
                <p className="mt-2 px-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-deep-burgundy sm:text-[10px]">
                  Syndicate Polki &amp; VVS
                </p>
              </motion.div>
            </div>
          </div>

          {/* Atelier Editorial Narrative */}
          <EditorialReveal className="lg:col-span-5 lg:pl-6">
            <div className="flex items-center gap-3">
              <span className="h-px w-10 bg-gold" aria-hidden="true" />
              <p className="text-[11px] font-medium uppercase tracking-[0.3em] text-gold-light">
                {cfg.atelierBannerEyebrow}
              </p>
            </div>

            <h2 className="font-display mt-5 text-4xl leading-[1.08] font-normal tracking-[-0.015em] text-ivory sm:text-5xl lg:text-[3.25rem]">
              {cfg.atelierBannerTitle}
              <span className="font-editorial mt-1 block italic text-gold-light">
                {cfg.atelierBannerSubtitle}
              </span>
            </h2>

            <p className="font-editorial mt-5 text-xl leading-relaxed italic text-ivory/90 sm:text-2xl">
              Pure precious provenance paired with lightweight modern poise.
            </p>

            <p className="mt-4 max-w-md text-xs leading-relaxed text-ivory/80 sm:text-sm">
              {cfg.atelierBannerDescription}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              {cfg.styleMode !== "fashion" ? (
                <Button asChild variant="gold" size="lg">
                  <Link href={buildCollectionHref("bridal-jewellery", { isDemoMode })}>
                    <span>Explore Bridal Vault</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              ) : null}
              {cfg.styleMode !== "luxury" ? (
                <Button asChild variant="ivoryOutline" size="lg">
                  <Link href={buildCollectionHref("western-jewellery", { isDemoMode })}>
                    <span>Shop Fashion Edit</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              ) : null}
            </div>
          </EditorialReveal>
        </div>
      </div>
    </section>
  );
}
