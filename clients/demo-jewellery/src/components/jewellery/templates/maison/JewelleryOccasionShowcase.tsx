"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { usePlatform } from "@/components/shared/providers/PlatformProvider";
import { EditorialReveal, SectionHeader } from "@/components/shared/ui/MotionPrimitives";

export function JewelleryOccasionShowcase() {
  const { occasions } = usePlatform();
  if (occasions.length === 0) return null;

  return (
    <section
      id="occasions"
      aria-label="Shop Jewellery by Occasion"
      className="border-t border-gold/25 bg-ivory-muted/65 py-14 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <SectionHeader
          eyebrow="Styled for the Moment"
          title="Adornments by Occasion"
          subtitle="From grand phera vaults to sculptural cocktail and festive statements."
        />

        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {occasions.map((occ, idx) => (
            <EditorialReveal key={occ.slug} delay={idx * 0.06}>
              <Link
                href={occ.href}
                className="group relative block aspect-[3/4] overflow-hidden border border-gold/35 bg-ivory"
              >
                <Image
                  src={occ.image}
                  alt={occ.title}
                  fill
                  sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 19vw"
                  className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-deep-burgundy/90 via-charcoal/25 to-transparent transition-opacity duration-500"
                />
                <div className="absolute inset-x-0 bottom-0 p-5 text-ivory">
                  <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-gold-light">
                    {occ.eyebrow}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg leading-snug">{occ.title}</h3>
                    <ArrowUpRight
                      className="h-4 w-4 shrink-0 text-gold-light transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-ivory/80">
                    {occ.description}
                  </p>
                </div>
              </Link>
            </EditorialReveal>
          ))}
        </div>
      </div>
    </section>
  );
}
