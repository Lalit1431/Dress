"use client";

import React, { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/shared/ui/Button";
import { EditorialReveal } from "@/components/shared/ui/MotionPrimitives";
import { usePlatform } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";

export function EditorialBanner() {
  const { isDemoMode, categories } = usePlatform();
  const weddingCategory = categories.find((c) => c.slug === "wedding-wear");
  const ctaHref = buildCollectionHref(weddingCategory ? "wedding-wear" : "all", { isDemoMode });
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"],
  });

  const largeY = useTransform(scrollYProgress, [0, 1], [-24, 24]);
  const detailY = useTransform(scrollYProgress, [0, 1], [28, -28]);

  return (
    <section
      ref={sectionRef}
      id="wedding-edit"
      aria-label="The Wedding Edit Luxury Campaign"
      className="bg-deep-burgundy text-ivory relative overflow-hidden py-16 sm:py-24 lg:py-28"
    >
      {/* Subtle architectural ivory side band */}
      <div
        className="bg-ivory/[0.04] pointer-events-none absolute top-0 right-0 hidden h-full w-1/4 lg:block"
        aria-hidden="true"
      />
      <div
        className="via-gold/50 pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Asymmetrical Imagery */}
          <div className="relative lg:col-span-7">
            <div className="relative grid grid-cols-12 items-end gap-4 sm:gap-6">
              <motion.div
                style={prefersReduced ? undefined : { y: largeY }}
                className="col-span-9 sm:col-span-8"
              >
                <div className="border-gold/40 bg-burgundy relative aspect-[4/3] w-full overflow-hidden border shadow-2xl sm:aspect-[4/5]">
                  <Image
                    src="/images/editorial/wedding-edit-main.jpg"
                    alt="Indian bridal couture lehenga in deep burgundy and gold inside heritage palace colonnade"
                    fill
                    sizes="(max-width: 1024px) 75vw, 40vw"
                    className="object-cover object-top"
                  />
                </div>
              </motion.div>

              <motion.div
                style={prefersReduced ? undefined : { y: detailY }}
                className="border-gold/50 bg-ivory col-span-5 mb-4 -ml-14 border p-2 shadow-2xl sm:col-span-4 sm:mb-8 sm:-ml-8 sm:p-2.5"
              >
                <div className="bg-ivory-muted relative aspect-[3/4] w-full overflow-hidden">
                  <Image
                    src="/images/editorial/wedding-edit-detail.jpg"
                    alt="Close-up antique gold zardozi embroidery and pearl edging on bridal silk"
                    fill
                    sizes="(max-width: 1024px) 35vw, 18vw"
                    className="object-cover object-center"
                  />
                </div>
                <p className="text-deep-burgundy mt-2 px-1 text-[9px] font-medium tracking-[0.2em] uppercase sm:text-[10px]">
                  Intricate Zardozi Craft
                </p>
              </motion.div>
            </div>
          </div>

          {/* Editorial Magazine Typography */}
          <EditorialReveal className="lg:col-span-5 lg:pl-6">
            <div className="flex items-center gap-3">
              <span className="bg-gold h-px w-10" aria-hidden="true" />
              <p className="text-gold-light text-[11px] font-medium tracking-[0.3em] uppercase">
                Couture Campaign
              </p>
            </div>

            <h2 className="font-display text-ivory mt-5 text-4xl leading-[1.1] font-normal tracking-[-0.015em] sm:text-5xl lg:text-[3.4rem]">
              The Wedding
              <span className="font-editorial text-gold-light mt-1 block italic">Edit</span>
            </h2>

            <p className="font-editorial text-ivory/90 mt-6 text-xl leading-relaxed italic sm:text-2xl">
              Timeless silhouettes. Intricate craftsmanship. Unforgettable celebrations.
            </p>

            <p className="text-ivory/75 mt-4 max-w-md text-xs leading-relaxed sm:text-sm">
              From heirloom crimson and royal burgundy bridal lehengas to luminous champagne
              reception ensembles, each look is curated to anchor your most cherished ceremonies.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Button asChild variant="gold" size="lg">
                <Link href={ctaHref}>
                  <span>Discover The Wedding Collection</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </EditorialReveal>
        </div>
      </div>
    </section>
  );
}
