"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useBrand, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { ProductCard } from "@/components/shared/product/ProductCard";
import { SectionHeader } from "@/components/shared/ui/MotionPrimitives";

export function TrendingSection() {
  const { products } = usePlatform();
  const { brand } = useBrand();
  const trending = products.filter((p) => p.isTrending);
  const trendingProducts = (trending.length > 0 ? trending : products).slice(0, 8);
  const subtitle = `Discover the styles everyone is loving at ${brand.businessName}.`;

  return (
    <section
      id="trending"
      aria-label="The Most Desired"
      className="border-gold/20 border-t bg-white/55 py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <SectionHeader
            eyebrow="Trending Now"
            title="The Most Desired"
            subtitle={subtitle}
            align="left"
          />
          <div className="flex flex-col items-start gap-2 md:items-end">
            <Link
              href="/collections/best-sellers"
              className="editorial-link text-burgundy text-xs font-medium tracking-[0.2em] uppercase"
            >
              <span>View All Best Sellers</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <p className="text-muted-text text-[11px]">
              Sample demonstration prices in INR · Custom sizing via WhatsApp
            </p>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-2 gap-x-3.5 gap-y-10 sm:gap-x-6 lg:grid-cols-4 lg:gap-y-12">
          {trendingProducts.map((product, idx) => (
            <ProductCard key={product.id} product={product} index={idx} />
          ))}
        </div>
      </div>
    </section>
  );
}
