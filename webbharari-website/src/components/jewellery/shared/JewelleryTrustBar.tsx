"use client";

import React, { useMemo } from "react";
import { ShieldCheck, Sparkles, Video, Gem } from "lucide-react";
import { useBrand } from "@/components/shared/providers/PlatformProvider";
import { EditorialReveal } from "@/components/shared/ui/MotionPrimitives";
import { resolveJewelleryConfig } from "@/lib/storefront/jewellery-helpers";

const PILLAR_ICONS = [Gem, Sparkles, Video, ShieldCheck] as const;

export function JewelleryTrustBar() {
  const { brand } = useBrand();
  const cfg = useMemo(() => resolveJewelleryConfig(brand), [brand]);

  return (
    <section
      aria-label="Jewellery Craftsmanship and Certification"
      className="border-b border-gold/25 bg-white/80 py-9 sm:py-10"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-gold/25">
          {cfg.craftsmanshipPillars.map((pillar, idx) => {
            const Icon = PILLAR_ICONS[idx % PILLAR_ICONS.length];
            return (
              <EditorialReveal
                key={pillar.badge}
                delay={idx * 0.06}
                y={16}
                className="flex items-start gap-3.5 lg:px-7 first:lg:pl-0 last:lg:pr-0"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gold/45 bg-ivory text-burgundy">
                  <Icon className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                </div>
                <div>
                  <span className="inline-block text-[9px] font-semibold uppercase tracking-[0.22em] text-burgundy">
                    {pillar.badge}
                  </span>
                  <h2 className="font-display mt-0.5 text-sm font-medium text-charcoal sm:text-base">
                    {pillar.title}
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-text">{pillar.detail}</p>
                </div>
              </EditorialReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
