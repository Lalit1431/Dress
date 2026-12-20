"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { usePlatform } from "@/components/shared/providers/PlatformProvider";
import { ProductCarousel } from "@/components/shared/product/ProductCarousel";
import { SectionHeader } from "@/components/shared/ui/MotionPrimitives";
import { Button } from "@/components/shared/ui/Button";

export function NewArrivalsSection() {
  const { products } = usePlatform();
  const arrivals = products.filter((p) => p.isNewArrival);
  const newArrivals = arrivals.length > 0 ? arrivals : products.slice(0, 8);

  return (
    <section
      id="new-arrivals"
      aria-label="Just Landed New Arrivals"
      className="py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <SectionHeader
            eyebrow="New Season"
            title="Just Landed"
            subtitle="Your next favourite outfit awaits."
            align="left"
          />
          <Button asChild variant="secondary" className="hidden md:inline-flex">
            <Link href="/collections/new-arrivals">
              <span>View All New Arrivals</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>

        <div className="mt-6">
          <ProductCarousel
            products={newArrivals}
            showNewBadges
            ariaLabel="Just Landed New Arrivals Carousel"
          />
        </div>

        <div className="mt-8 text-center md:hidden">
          <Button asChild variant="secondary" className="w-full sm:w-auto">
            <Link href="/collections/new-arrivals">
              <span>View All New Arrivals</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
