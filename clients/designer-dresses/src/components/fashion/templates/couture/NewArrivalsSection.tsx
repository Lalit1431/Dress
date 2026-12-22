"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { ProductCarousel } from "@/components/shared/product/ProductCarousel";
import { SectionHeader } from "@/components/shared/ui/MotionPrimitives";
import { Button } from "@/components/shared/ui/Button";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";

export function NewArrivalsSection() {
  const { isDemoMode } = usePackage();
  const {
    products,
    homepageProducts,
    homepageProductsStatus,
    ensureHomepageProducts,
  } = usePlatform();

  useEffect(() => {
    if (isDemoMode) return;
    void ensureHomepageProducts();
  }, [isDemoMode, ensureHomepageProducts]);

  const sourceProducts = isDemoMode ? products : homepageProducts;
  const arrivals = sourceProducts.filter((p) => p.isNewArrival);
  const newArrivals = arrivals.length > 0 ? arrivals : sourceProducts.slice(0, 8);

  if (!isDemoMode && homepageProductsStatus === "loading" && newArrivals.length === 0) {
    return (
      <section
        id="new-arrivals"
        aria-label="Just Landed New Arrivals"
        className="py-16 sm:py-20 lg:py-24"
      >
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
          <SectionHeader
            eyebrow="New Season"
            title="Just Landed"
            subtitle="Loading latest arrivals..."
            align="left"
          />
          <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="aspect-[3/4] animate-pulse bg-ivory-muted" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (!isDemoMode && newArrivals.length === 0) {
    return null;
  }

  const newArrivalsHref = buildCollectionHref("new-arrivals", { isDemoMode });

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
            <Link href={newArrivalsHref}>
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
            <Link href={newArrivalsHref}>
              <span>View All New Arrivals</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
