"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useBrand, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { ProductCard } from "@/components/shared/product/ProductCard";
import { SectionHeader } from "@/components/shared/ui/MotionPrimitives";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import {
  resolveJewelleryConfig,
  resolveProductJewelleryLine,
} from "@/lib/storefront/jewellery-helpers";
import { cn } from "@/lib/utils";

type ShowcaseFilter = "all" | "luxury" | "fashion";

interface JewelleryProductShowcaseProps {
  preferredLine?: "luxury" | "fashion";
}

export function JewelleryProductShowcase({ preferredLine }: JewelleryProductShowcaseProps) {
  const {
    products,
    homepageProducts,
    homepageProductsStatus,
    homepageProductsError,
    ensureHomepageProducts,
  } = usePlatform();
  const { isDemoMode } = usePackage();
  const { brand } = useBrand();
  const jCfg = useMemo(() => resolveJewelleryConfig(brand), [brand]);

  useEffect(() => {
    if (isDemoMode) return;
    void ensureHomepageProducts();
  }, [isDemoMode, ensureHomepageProducts]);

  const sourceProducts = isDemoMode ? products : homepageProducts;

  const initialTab: ShowcaseFilter =
    jCfg.styleMode === "luxury"
      ? "luxury"
      : jCfg.styleMode === "fashion"
        ? "fashion"
        : "all";

  const [selectedFilter, setSelectedFilter] = useState<ShowcaseFilter>(initialTab);

  const effectiveFilter: ShowcaseFilter =
    jCfg.styleMode === "luxury"
      ? "luxury"
      : jCfg.styleMode === "fashion"
        ? "fashion"
        : selectedFilter;

  const displayedProducts = useMemo(() => {
    const filtered =
      effectiveFilter === "all"
        ? sourceProducts
        : sourceProducts.filter((p) => resolveProductJewelleryLine(p) === effectiveFilter);

    if (effectiveFilter === "all" && preferredLine) {
      return [...filtered]
        .sort((a, b) => {
          const aMatch = resolveProductJewelleryLine(a) === preferredLine ? 0 : 1;
          const bMatch = resolveProductJewelleryLine(b) === preferredLine ? 0 : 1;
          return aMatch - bMatch;
        })
        .slice(0, 8);
    }

    return filtered.slice(0, 8);
  }, [sourceProducts, effectiveFilter, preferredLine]);

  return (
    <section
      id="jewellery-showcase"
      aria-label="Signature Jewellery Collection"
      className="border-t border-gold/25 bg-white/65 py-14 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <SectionHeader
            eyebrow="Atelier Selection"
            title="Curated Signature Pieces"
            subtitle="Explore pieces crafted in certified 22K gold, VVS diamonds, AD kundan, oxidised silver and 18K vermeil."
            align="left"
          />

          <div className="flex flex-col items-start gap-3 md:items-end">
            {jCfg.styleMode === "both" ? (
              <div
                role="tablist"
                aria-label="Filter jewellery by line"
                className="inline-flex flex-wrap gap-1 rounded-full border border-gold/35 bg-ivory p-1"
              >
                {[
                  { id: "all" as const, label: "All Creations" },
                  { id: "luxury" as const, label: "Luxury (Gold · Diamond · Bridal)" },
                  { id: "fashion" as const, label: "Fashion (Artificial · Oxidised · Western)" },
                ].map((tab) => {
                  const active = effectiveFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedFilter(tab.id)}
                      className={cn(
                        "cursor-pointer rounded-full px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors",
                        active
                          ? "bg-burgundy text-ivory"
                          : "text-charcoal/80 hover:text-burgundy"
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            ) : null}

            <Link
              href={buildCollectionHref("all", { isDemoMode })}
              className="editorial-link text-xs font-medium uppercase tracking-[0.2em] text-burgundy"
            >
              <span>Browse All {sourceProducts.length} Pieces</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {!isDemoMode && homepageProductsStatus === "loading" && displayedProducts.length === 0 ? (
          <div className="mt-10 grid grid-cols-2 gap-x-3.5 gap-y-10 sm:gap-x-6 lg:grid-cols-4 lg:gap-y-12">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="aspect-[3/4] animate-pulse rounded-xl bg-ivory-muted" />
            ))}
          </div>
        ) : !isDemoMode && homepageProductsStatus === "error" && displayedProducts.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-burgundy/40 bg-white/70 py-14 text-center text-sm text-muted-text">
            <p>{homepageProductsError || "Unable to load signature pieces."}</p>
            <button
              type="button"
              onClick={() => void ensureHomepageProducts(true)}
              className="mt-4 cursor-pointer rounded-full bg-burgundy px-5 py-2 text-xs font-semibold text-ivory hover:bg-deep-burgundy"
            >
              Retry
            </button>
          </div>
        ) : displayedProducts.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-gold/50 bg-white/60 py-14 text-center text-sm text-muted-text">
            No products available in this selection yet.
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-2 gap-x-3.5 gap-y-10 sm:gap-x-6 lg:grid-cols-4 lg:gap-y-12">
            {displayedProducts.map((product, idx) => (
              <ProductCard
                key={product.id}
                product={product}
                index={idx}
                showNewBadge={Boolean(product.isNewArrival)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
