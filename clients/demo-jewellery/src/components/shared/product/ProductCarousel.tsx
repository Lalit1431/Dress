"use client";

import React, { useCallback, useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { ProductCard } from "@/components/shared/product/ProductCard";
import type { Product } from "@/types";

interface ProductCarouselProps {
  products: Product[];
  showNewBadges?: boolean;
  ariaLabel?: string;
}

export function ProductCarousel({
  products,
  showNewBadges = false,
  ariaLabel = "Product collection carousel",
}: ProductCarouselProps) {
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: "start",
    slidesToScroll: 1,
    dragFree: false,
    containScroll: "trimSnaps",
  });

  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(true);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setCanScrollPrev(emblaApi.canScrollPrev());
    setCanScrollNext(emblaApi.canScrollNext());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    emblaApi.on("init", onSelect);
    emblaApi.on("select", onSelect);
    emblaApi.on("reInit", onSelect);
    queueMicrotask(onSelect);
    return () => {
      emblaApi.off("init", onSelect);
      emblaApi.off("select", onSelect);
      emblaApi.off("reInit", onSelect);
    };
  }, [emblaApi, onSelect]);

  return (
    <div className="relative" role="region" aria-label={ariaLabel}>
      <div className="mb-6 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => emblaApi?.scrollPrev()}
          disabled={!canScrollPrev}
          aria-label="Scroll previous products"
          className="border-charcoal/20 text-charcoal hover:border-burgundy hover:text-burgundy flex h-10 w-10 cursor-pointer items-center justify-center border bg-white transition-colors disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => emblaApi?.scrollNext()}
          disabled={!canScrollNext}
          aria-label="Scroll next products"
          className="border-charcoal/20 text-charcoal hover:border-burgundy hover:text-burgundy flex h-10 w-10 cursor-pointer items-center justify-center border bg-white transition-colors disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      <div ref={emblaRef} className="overflow-hidden">
        <div className="-ml-4 flex sm:-ml-6">
          {products.map((product, idx) => (
            <div
              key={product.id}
              className="min-w-0 flex-[0_0_68%] pl-4 sm:flex-[0_0_42%] sm:pl-6 md:flex-[0_0_32%] lg:flex-[0_0_25%]"
            >
              <ProductCard product={product} showNewBadge={showNewBadges} index={idx} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
