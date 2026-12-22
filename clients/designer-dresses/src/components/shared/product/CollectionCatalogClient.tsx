"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpDown, Search, X } from "lucide-react";
import { ProductCard } from "@/components/shared/product/ProductCard";
import {
  useBrand,
  useFeatures,
  usePackage,
  usePlatform,
} from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { resolveProductJewelleryLine } from "@/lib/storefront/jewellery-helpers";
import type { PublicProductFacets } from "@/lib/storefront/public-api";
import { cn } from "@/lib/utils";
import type { OccasionSlug, Product } from "@/types";

export type SortOption = "featured" | "newest" | "price-asc" | "price-desc";
type PriceBand = "all" | "under-5k" | "5k-30k" | "30k-45k" | "above-45k" | "above-100k";
type LineFilter = "all" | "luxury" | "fashion";

interface CollectionCatalogClientProps {
  currentSlug: string;
  initialProducts: Product[];
  serverMode?: boolean;
  totalCount?: number;
  facets?: PublicProductFacets;
  sortBy?: SortOption;
  onSortChange?: (sort: SortOption) => void;
  keyword?: string;
  onKeywordChange?: (value: string) => void;
  fabricFilter?: string;
  onFabricChange?: (value: string) => void;
  sizeFilter?: string;
  onSizeChange?: (value: string) => void;
  colorFilter?: string;
  onColorChange?: (value: string) => void;
  onClearServerFilters?: () => void;
}

const FASHION_OCCASION_LABELS: Array<{ slug: OccasionSlug | "all"; label: string }> = [
  { slug: "all", label: "All Occasions" },
  { slug: "wedding-celebrations", label: "Wedding" },
  { slug: "festive-moments", label: "Festive" },
  { slug: "engagement", label: "Engagement" },
  { slug: "reception", label: "Reception" },
  { slug: "party-evening-wear", label: "Party & Evening" },
];

const JEWELLERY_OCCASION_LABELS: Array<{ slug: OccasionSlug | "all"; label: string }> = [
  { slug: "all", label: "All Collections" },
  { slug: "royal-bridal-collection", label: "Royal Bridal Collection" },
  { slug: "maharashtrian-heritage", label: "Maharashtrian Heritage" },
  { slug: "muhurat-collection", label: "Muhurat Collection" },
  { slug: "haldi-mehendi-jewellery", label: "Haldi & Mehendi Jewellery" },
  { slug: "festive-jewellery", label: "Festive Jewellery" },
  { slug: "reception-jewellery", label: "Reception Jewellery" },
];

export function CollectionCatalogClient({
  currentSlug,
  initialProducts,
  serverMode = false,
  totalCount,
  facets,
  sortBy: controlledSortBy,
  onSortChange,
  keyword: controlledKeyword,
  onKeywordChange,
  fabricFilter = "all",
  onFabricChange,
  sizeFilter = "all",
  onSizeChange,
  colorFilter = "all",
  onColorChange,
  onClearServerFilters,
}: CollectionCatalogClientProps) {
  const { categories, products: platformProducts } = usePlatform();
  const { brand } = useBrand();
  const { isDemoMode, businessMode, demoTemplate, resolvedTemplate } = usePackage();
  const { hasFeature } = useFeatures();
  const canFilter = hasFeature("productFilters");

  const isJewelleryContext = brand.industry === "jewellery" || demoTemplate === "jewellery";
  const isJewelleryV2 = isJewelleryContext && resolvedTemplate?.templateVersion !== "1.0.0";
  const showPrices =
    businessMode !== "catalogue_only" &&
    brand.homepage.jewelleryTemplate?.showPrices !== false;
  const occasionOptions = isJewelleryContext ? JEWELLERY_OCCASION_LABELS : FASHION_OCCASION_LABELS;

  const [localSortBy, setLocalSortBy] = useState<SortOption>("featured");
  const [occasionFilter, setOccasionFilter] = useState<OccasionSlug | "all">("all");
  const [priceBand, setPriceBand] = useState<PriceBand>("all");
  const [lineFilter, setLineFilter] = useState<LineFilter>("all");
  const [localKeyword, setLocalKeyword] = useState("");

  const activeSortBy = serverMode && controlledSortBy ? controlledSortBy : localSortBy;
  const activeKeyword =
    serverMode && typeof controlledKeyword === "string" ? controlledKeyword : localKeyword;

  const effectiveSourceProducts = useMemo(() => {
    if (!isDemoMode || demoTemplate !== "jewellery") {
      return initialProducts;
    }
    if (currentSlug === "all") return platformProducts;
    if (currentSlug === "new-arrivals") return platformProducts.filter((p) => p.isNewArrival);
    if (currentSlug === "best-sellers") {
      return platformProducts.filter((p) => p.isBestSeller || p.isTrending);
    }
    return platformProducts.filter(
      (p) => p.categorySlug === currentSlug || p.occasion.includes(currentSlug)
    );
  }, [isDemoMode, demoTemplate, currentSlug, initialProducts, platformProducts]);

  const quickFilterTabs = useMemo(
    () => [
      { slug: "all", label: isJewelleryContext ? "All Pieces" : "All Styles" },
      ...(canFilter
        ? [
            { slug: "new-arrivals", label: "New Arrivals" },
            { slug: "best-sellers", label: "Best Sellers" },
          ]
        : []),
      ...categories.map((c) => ({ slug: c.slug, label: c.title })),
    ],
    [categories, canFilter, isJewelleryContext]
  );

  const filteredAndSortedProducts = useMemo(() => {
    if (serverMode) {
      return effectiveSourceProducts;
    }

    let list = [...effectiveSourceProducts];

    if (canFilter) {
      if (isJewelleryContext && !isJewelleryV2 && lineFilter !== "all") {
        list = list.filter((p) => resolveProductJewelleryLine(p) === lineFilter);
      }
      if (occasionFilter !== "all") {
        list = list.filter((p) => p.occasion.includes(occasionFilter));
      }
      if (showPrices) {
        if (priceBand === "under-5k") {
          list = list.filter((p) => p.price < 5000);
        } else if (priceBand === "5k-30k") {
          list = list.filter((p) => p.price >= 5000 && p.price <= 30000);
        } else if (priceBand === "30k-45k") {
          list = list.filter((p) => p.price >= 30000 && p.price <= 45000);
        } else if (priceBand === "above-45k") {
          list = list.filter((p) => p.price > 45000);
        } else if (priceBand === "above-100k") {
          list = list.filter((p) => p.price >= 100000);
        }
      }
      const q = activeKeyword.trim().toLowerCase();
      if (q) {
        list = list.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.fabric.toLowerCase().includes(q) ||
            (p.metalPurity ?? "").toLowerCase().includes(q) ||
            p.code.toLowerCase().includes(q) ||
            p.colors.some((c) => c.name.toLowerCase().includes(q))
        );
      }
      if (activeSortBy === "price-asc") {
        list.sort((a, b) => a.price - b.price);
      } else if (activeSortBy === "price-desc") {
        list.sort((a, b) => b.price - a.price);
      }
    }

    return list;
  }, [
    serverMode,
    effectiveSourceProducts,
    canFilter,
    isJewelleryContext,
    isJewelleryV2,
    lineFilter,
    occasionFilter,
    showPrices,
    priceBand,
    activeKeyword,
    activeSortBy,
  ]);

  const displayedCount =
    serverMode && typeof totalCount === "number"
      ? totalCount
      : filteredAndSortedProducts.length;

  const hasActiveFilters = serverMode
    ? fabricFilter !== "all" ||
      sizeFilter !== "all" ||
      colorFilter !== "all" ||
      activeKeyword.trim() !== "" ||
      activeSortBy !== "featured"
    : occasionFilter !== "all" ||
      priceBand !== "all" ||
      lineFilter !== "all" ||
      activeKeyword.trim() !== "" ||
      activeSortBy !== "featured";

  return (
    <div>
      {/* Horizontal Category Bar */}
      <div className="border-gold/25 flex flex-col justify-between gap-4 border-y py-4 lg:flex-row lg:items-center">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
          {quickFilterTabs.map((tab) => {
            const isActive = tab.slug === currentSlug;
            return (
              <Link
                key={tab.slug}
                href={buildCollectionHref(tab.slug, { isDemoMode })}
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
            {displayedCount}{" "}
            {isJewelleryContext
              ? displayedCount === 1
                ? "Piece"
                : "Pieces"
              : displayedCount === 1
                ? "Ensemble"
                : "Ensembles"}
          </span>

          {canFilter ? (
            <div className="border-charcoal/20 flex items-center gap-2 border bg-white px-3 py-1.5">
              <ArrowUpDown className="text-burgundy h-3.5 w-3.5" aria-hidden="true" />
              <label htmlFor="collection-sort" className="sr-only">
                Sort products
              </label>
              <select
                id="collection-sort"
                value={activeSortBy}
                onChange={(e) => {
                  const next = e.target.value as SortOption;
                  if (serverMode && onSortChange) {
                    onSortChange(next);
                  } else {
                    setLocalSortBy(next);
                  }
                }}
                className="text-charcoal cursor-pointer bg-transparent text-xs font-medium focus:outline-none"
              >
                <option value="featured">Sort: Featured</option>
                {serverMode ? <option value="newest">Sort: Newest</option> : null}
                {showPrices ? <option value="price-asc">Price: Low to High</option> : null}
                {showPrices ? <option value="price-desc">Price: High to Low</option> : null}
              </select>
            </div>
          ) : null}
        </div>
      </div>

      {/* Filter Toolbar */}
      {canFilter ? (
        <div
          data-collection-advanced-filters
          className="border-gold/20 flex flex-wrap items-center justify-between gap-3 border-b bg-white/70 px-3 py-3 sm:px-4"
        >
          <div className="flex flex-wrap items-center gap-2">
            {serverMode ? (
              <>
                {facets && facets.fabrics.length > 0 ? (
                  <select
                    aria-label="Filter by fabric"
                    value={fabricFilter}
                    onChange={(e) => onFabricChange?.(e.target.value)}
                    className="border-charcoal/20 text-charcoal cursor-pointer border bg-white px-3 py-1.5 text-xs focus:border-burgundy focus:outline-none"
                  >
                    <option value="all">All Fabrics</option>
                    {facets.fabrics.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                ) : null}

                {facets && facets.sizes.length > 0 ? (
                  <select
                    aria-label="Filter by size"
                    value={sizeFilter}
                    onChange={(e) => onSizeChange?.(e.target.value)}
                    className="border-charcoal/20 text-charcoal cursor-pointer border bg-white px-3 py-1.5 text-xs focus:border-burgundy focus:outline-none"
                  >
                    <option value="all">All Sizes</option>
                    {facets.sizes.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                ) : null}

                {facets && facets.colors.length > 0 ? (
                  <select
                    aria-label="Filter by colour"
                    value={colorFilter}
                    onChange={(e) => onColorChange?.(e.target.value)}
                    className="border-charcoal/20 text-charcoal cursor-pointer border bg-white px-3 py-1.5 text-xs focus:border-burgundy focus:outline-none"
                  >
                    <option value="all">All Colours</option>
                    {facets.colors.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                ) : null}
              </>
            ) : (
              <>
                {isJewelleryContext && !isJewelleryV2 ? (
                  <select
                    aria-label="Filter by jewellery line"
                    value={lineFilter}
                    onChange={(e) => setLineFilter(e.target.value as LineFilter)}
                    className="border-charcoal/20 text-charcoal cursor-pointer border bg-white px-3 py-1.5 text-xs focus:border-burgundy focus:outline-none"
                  >
                    <option value="all">All Jewellery Lines</option>
                    <option value="luxury">Luxury (Gold · Diamond · Bridal)</option>
                    <option value="fashion">Fashion (Artificial · Oxidised · Western)</option>
                  </select>
                ) : null}

                <select
                  aria-label="Filter by occasion"
                  value={occasionFilter}
                  onChange={(e) => setOccasionFilter(e.target.value as OccasionSlug | "all")}
                  className="border-charcoal/20 text-charcoal cursor-pointer border bg-white px-3 py-1.5 text-xs focus:border-burgundy focus:outline-none"
                >
                  {occasionOptions.map((occ) => (
                    <option key={occ.slug} value={occ.slug}>
                      {occ.label}
                    </option>
                  ))}
                </select>

                {showPrices ? (
                  <select
                    aria-label="Filter by price range"
                    value={priceBand}
                    onChange={(e) => setPriceBand(e.target.value as PriceBand)}
                    className="border-charcoal/20 text-charcoal cursor-pointer border bg-white px-3 py-1.5 text-xs focus:border-burgundy focus:outline-none"
                  >
                    <option value="all">All Prices</option>
                    {isJewelleryContext ? (
                      <>
                        <option value="under-5k">Under ₹5,000 (Fashion)</option>
                        <option value="5k-30k">₹5,000 – ₹30,000</option>
                        <option value="above-100k">₹1,00,000+ (Luxury)</option>
                      </>
                    ) : (
                      <>
                        <option value="5k-30k">Under ₹30,000</option>
                        <option value="30k-45k">₹30,000 – ₹45,000</option>
                        <option value="above-45k">Above ₹45,000</option>
                      </>
                    )}
                  </select>
                ) : null}
              </>
            )}

            <div className="relative flex items-center">
              <Search className="text-muted-text pointer-events-none absolute left-2.5 h-3.5 w-3.5" aria-hidden="true" />
              <input
                type="search"
                aria-label="Filter within collection"
                value={activeKeyword}
                onChange={(e) => {
                  const value = e.target.value;
                  if (serverMode && onKeywordChange) {
                    onKeywordChange(value);
                  } else {
                    setLocalKeyword(value);
                  }
                }}
                placeholder={isJewelleryContext ? "Filter by metal, purity..." : "Filter by name, fabric, SKU..."}
                className="border-charcoal/20 text-charcoal placeholder:text-muted-text/70 w-44 border bg-white py-1.5 pr-3 pl-8 text-xs focus:border-burgundy focus:outline-none sm:w-56"
              />
            </div>
          </div>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={() => {
                if (serverMode && onClearServerFilters) {
                  onClearServerFilters();
                } else {
                  setLocalSortBy("featured");
                  setOccasionFilter("all");
                  setPriceBand("all");
                  setLineFilter("all");
                  setLocalKeyword("");
                }
              }}
              className="text-burgundy inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium uppercase tracking-[0.14em] hover:underline"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Filters</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Product Grid */}
      {filteredAndSortedProducts.length === 0 ? (
        <div className="border-gold/30 my-14 border bg-white p-12 text-center">
          <p className="font-display text-charcoal text-2xl">
            No Ensembles Match Your Current Selection
          </p>
          <p className="text-muted-text mt-2 text-sm">
            {hasActiveFilters
              ? "Try clearing your active filters or browsing the full collection."
              : "Explore our complete designer catalogue or message us on WhatsApp for assistance."}
          </p>
          {hasActiveFilters && serverMode && onClearServerFilters ? (
            <button
              type="button"
              onClick={onClearServerFilters}
              className="bg-burgundy text-ivory mt-6 inline-block cursor-pointer px-7 py-3 text-xs font-medium tracking-[0.18em] uppercase"
            >
              Clear Filters
            </button>
          ) : (
            <Link
              href={buildCollectionHref("all", { isDemoMode })}
              className="bg-burgundy text-ivory mt-6 inline-block px-7 py-3 text-xs font-medium tracking-[0.18em] uppercase"
            >
              View All Collections
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4 lg:gap-y-12">
          {filteredAndSortedProducts.map((product, idx) => (
            <ProductCard key={product.id} product={product} index={idx} />
          ))}
        </div>
      )}
    </div>
  );
}
