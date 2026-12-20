"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { usePlatform } from "@/components/shared/providers/PlatformProvider";
import { EditorialReveal, SectionHeader } from "@/components/shared/ui/MotionPrimitives";

export function OccasionSection() {
  const { occasions } = usePlatform();
  if (occasions.length === 0) return null;

  return (
    <section
      id="occasions"
      aria-label="Shop by Occasion"
      className="border-gold/20 bg-ivory-muted/55 border-t py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <SectionHeader
          eyebrow="Curated Celebrations"
          title="Shop by Occasion"
          subtitle="Thoughtfully styled silhouettes for every ceremony on your calendar."
        />

        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {occasions.map((occ, idx) => (
            <EditorialReveal key={occ.slug} delay={idx * 0.06}>
              <Link
                href={occ.href}
                className="group border-gold/30 bg-ivory-muted relative block aspect-[3/4] overflow-hidden border"
              >
                <Image
                  src={occ.image}
                  alt={occ.title}
                  fill
                  sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 19vw"
                  className="object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                />
                <div
                  className="from-charcoal/90 via-charcoal/30 group-hover:from-deep-burgundy/90 absolute inset-0 bg-gradient-to-t to-transparent transition-opacity duration-500"
                  aria-hidden="true"
                />

                <div className="text-ivory absolute inset-x-0 bottom-0 p-5">
                  <p className="text-gold-light text-[10px] font-medium tracking-[0.24em] uppercase">
                    {occ.eyebrow}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg leading-snug lg:text-xl">{occ.title}</h3>
                    <ArrowUpRight
                      className="text-gold-light h-4 w-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-ivory/80 mt-2 line-clamp-2 text-[11px] leading-relaxed">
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
