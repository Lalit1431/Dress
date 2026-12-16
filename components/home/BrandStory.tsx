"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EditorialReveal } from "@/components/ui/MotionPrimitives";

export function BrandStory() {
  return (
    <section
      id="brand-story"
      aria-label="Our Brand Story"
      className="border-gold/20 bg-ivory border-b py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-16">
          {/* Left Editorial Image */}
          <EditorialReveal className="lg:col-span-6">
            <div className="relative mx-auto max-w-lg lg:ml-0">
              <div className="border-gold/30 bg-ivory-muted relative aspect-[3/4] w-full overflow-hidden border shadow-[0_24px_60px_-24px_rgba(36,33,36,0.2)]">
                <Image
                  src="/images/editorial/brand-story.jpg"
                  alt="Blush rose organza dupatta with fine gota patti and micro-sequin border detail"
                  fill
                  sizes="(max-width: 1024px) 92vw, 42vw"
                  className="object-cover object-center"
                />
              </div>
              <div
                className="border-gold/50 pointer-events-none absolute -right-4 -bottom-4 hidden h-28 w-28 border-r border-b sm:block"
                aria-hidden="true"
              />
            </div>
          </EditorialReveal>

          {/* Right Brand Philosophy */}
          <EditorialReveal delay={0.1} className="lg:col-span-6 lg:pl-6">
            <div className="flex items-center gap-3">
              <span className="bg-gold h-px w-8" aria-hidden="true" />
              <p className="text-burgundy text-[11px] font-medium tracking-[0.28em] uppercase">
                Our Brand Story
              </p>
            </div>

            <h2 className="font-display text-charcoal mt-4 text-3xl leading-[1.15] font-normal sm:text-4xl lg:text-[2.85rem]">
              Celebrating Elegance in{" "}
              <span className="font-editorial text-burgundy italic">Every Detail</span>
            </h2>

            <div className="text-muted-text mt-6 space-y-4 text-sm leading-relaxed sm:text-base">
              <p>
                Designer Dresses Official is an Indian ethnic fashion destination dedicated to
                designer clothing, celebratory dressing and expressive personal style.
              </p>
              <p>
                From bridal lehengas and draped sarees to graceful Anarkalis, festive gowns and
                sharara sets, our curated collections bring together rich Indian silhouettes,
                delicate embellishments and contemporary colour stories for wardrobes and boutiques
                worldwide.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Button asChild size="lg">
                <Link href="/collections/all">
                  <span>Discover Our Story</span>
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
