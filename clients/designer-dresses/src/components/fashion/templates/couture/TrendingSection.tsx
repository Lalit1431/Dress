"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useBrand, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { ProductCard } from "@/components/shared/product/ProductCard";
import { SectionHeader } from "@/components/shared/ui/MotionPrimitives";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";

export function TrendingSection() {
  const { isDemoMode } = usePackage();
  const {
    products,
    homepageProducts,
    homepageProductsStatus,
    homepageProductsError,
    ensureHomepageProducts,
  } = usePlatform();
  const { brand } = useBrand();

  useEffect(() => {
    if (isDemoMode) return;
    void ensureHomepageProducts();
  }, [isDemoMode, ensureHomepageProducts]);

  const sourceProducts = isDemoMode ? products : homepageProducts;
  const trending = sourceProducts.filter((p) => p.isTrending);
  const trendingProducts = (trending.length > 0 ? trending : sourceProducts).slice(0, 8);
  const subtitle = `Discover the styles everyone is loving at ${brand.businessName}.`;
  const hasWhatsapp = Boolean(brand.contact.whatsappDigits?.trim());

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
              href={buildCollectionHref("best-sellers", { isDemoMode })}
              className="editorial-link text-burgundy text-xs font-medium tracking-[0.2em] uppercase"
            >
              <span>View All Best Sellers</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <p className="text-muted-text text-[11px]">
              {isDemoMode
                ? "Sample demonstration prices in INR · Custom sizing via WhatsApp"
                : hasWhatsapp
                  ? "Live storefront pricing in INR · Custom sizing via WhatsApp"
                  : "Live storefront catalogue"}
            </p>
          </div>
        </div>

        {!isDemoMode && homepageProductsStatus === "loading" && trendingProducts.length === 0 ? (
          <div className="mt-12 grid grid-cols-2 gap-x-3.5 gap-y-10 sm:gap-x-6 lg:grid-cols-4 lg:gap-y-12">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="aspect-[3/4] animate-pulse bg-ivory-muted" />
            ))}
          </div>
        ) : !isDemoMode && homepageProductsStatus === "error" && trendingProducts.length === 0 ? (
          <div className="border-burgundy/30 mt-12 border border-dashed bg-white p-8 text-center">
            <p className="text-muted-text text-sm">
              {homepageProductsError || "Unable to load storefront products."}
            </p>
            <button
              type="button"
              onClick={() => void ensureHomepageProducts(true)}
              className="bg-burgundy text-ivory hover:bg-deep-burgundy mt-4 cursor-pointer px-5 py-2.5 text-xs font-medium tracking-[0.18em] uppercase transition-colors"
            >
              Retry
            </button>
          </div>
        ) : trendingProducts.length === 0 ? (
          <div className="border-gold/30 mt-12 border border-dashed bg-white p-10 text-center">
            <p className="font-display text-charcoal text-lg">
              Catalogue Coming Soon
            </p>
            <p className="text-muted-text mt-1 text-sm">
              No products have been published for {brand.businessName} yet.
            </p>
          </div>
        ) : (
          <div className="mt-12 grid grid-cols-2 gap-x-3.5 gap-y-10 sm:gap-x-6 lg:grid-cols-4 lg:gap-y-12">
            {trendingProducts.map((product, idx) => (
              <ProductCard key={product.id} product={product} index={idx} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
