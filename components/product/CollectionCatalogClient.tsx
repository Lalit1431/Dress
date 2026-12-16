"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpDown } from "lucide-react";
import { ProductCard } from "@/components/product/ProductCard";
import { categories } from "@/data/categories";
import { cn } from "@/lib/utils";
import type { Product } from "@/types";

interface CollectionCatalogClientProps {
  currentSlug: string;
  initialProducts: Product[];
}

type SortOption = "featured" | "price-asc" | "price-desc";

const quickFilterTabs = [
  { slug: "all", label: "All Styles" },
  { slug: "new-arrivals", label: "New Arrivals" },
  { slug: "best-sellers", label: "Best Sellers" },
  ...categories.map((c) => ({ slug: c.slug, label: c.title })),
];

export function CollectionCatalogClient({
  currentSlug,
  initialProducts,
}: CollectionCatalogClientProps) {
  const [sortBy, setSortBy] = useState<SortOption>("featured");

  const sortedProducts = useMemo(() => {
    const list = [...initialProducts];
    if (sortBy === "price-asc") {
      return list.sort((a, b) => a.price - b.price);
    }
    if (sortBy === "price-desc") {
      return list.sort((a, b) => b.price - a.price);
    }
    return list;
  }, [initialProducts, sortBy]);

  return (
    <div>
      {/* Horizontal Category Filter Bar */}
      <div className="border-gold/25 flex flex-col justify-between gap-4 border-y py-4 lg:flex-row lg:items-center">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
          {quickFilterTabs.map((tab) => {
            const isActive = tab.slug === currentSlug;
            return (
              <Link
                key={tab.slug}
                href={`/collections/${tab.slug}`}
                className={cn(
                  "shrink-0 border px-4 py-2 text-[11px] font-medium tracking-[0.18em] uppercase transition-colors",
                  isActive
                    ? "border-burgundy bg-burgundy text-ivory"
                    : "border-charcoal/20 text-charcoal hover:border-burgundy hover:text-burgundy bg-white"
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-4 lg:justify-end">
          <span className="text-muted-text text-xs">
            {sortedProducts.length} {sortedProducts.length === 1 ? "Ensemble" : "Ensembles"}
          </span>
          <div className="border-charcoal/20 flex items-center gap-2 border bg-white px-3 py-1.5">
            <ArrowUpDown className="text-burgundy h-3.5 w-3.5" aria-hidden="true" />
            <label htmlFor="collection-sort" className="sr-only">
              Sort products
            </label>
            <select
              id="collection-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="text-charcoal cursor-pointer bg-transparent text-xs font-medium focus:outline-none"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Product Grid */}
      {sortedProducts.length === 0 ? (
        <div className="border-gold/30 my-14 border bg-white p-12 text-center">
          <p className="font-display text-charcoal text-2xl">
            Curating New Pieces for This Collection
          </p>
          <p className="text-muted-text mt-2 text-sm">
            Explore our complete designer catalogue or message us on WhatsApp for bespoke requests.
          </p>
          <Link
            href="/collections/all"
            className="bg-burgundy text-ivory mt-6 inline-block px-7 py-3 text-xs font-medium tracking-[0.18em] uppercase"
          >
            View All Collections
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4 lg:gap-y-12">
          {sortedProducts.map((product, idx) => (
            <ProductCard key={product.id} product={product} index={idx} />
          ))}
        </div>
      )}
    </div>
  );
}
