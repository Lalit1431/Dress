"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Loader2, Search, X } from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand, useFeatures, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref, buildProductHref } from "@/lib/routing/storefront-routes";
import {
  DEFAULT_FALLBACK_IMAGE,
  fetchPublicProducts,
  mapPublicProductToProduct,
} from "@/lib/storefront/public-api";
import { formatINR } from "@/lib/utils";
import type { Product } from "@/types";

const FASHION_QUICK_TERMS = [
  "Lehenga",
  "Saree",
  "Anarkali",
  "Gown",
  "Festive",
  "Silk",
];

const JEWELLERY_QUICK_TERMS = [
  "Nath",
  "Thushi",
  "Tanmani",
  "Kolhapuri Saaj",
  "Laxmi Haar",
  "Bangles",
];

export function SearchOverlay() {
  const { isSearchOpen, closeSearch, openQuickView } = useStore();
  const { brand } = useBrand();
  const { hasFeature } = useFeatures();
  const { isDemoMode, businessMode } = usePackage();
  const { tenantId, products, homepageProducts, registerRuntimeProducts } = usePlatform();

  const [query, setQuery] = useState("");
  const [liveResults, setLiveResults] = useState<Product[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const prefersReduced = useReducedMotion();

  const canQuickView = hasFeature("productQuickView");
  const hidePrices = businessMode === "catalogue_only" || brand.homepage.jewelleryTemplate?.showPrices === false;
  const isJewellery = brand.industry === "jewellery";
  const quickTerms = isJewellery ? JEWELLERY_QUICK_TERMS : FASHION_QUICK_TERMS;

  useEffect(() => {
    if (!isSearchOpen) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 100);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeSearch();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isSearchOpen, closeSearch]);

  useEffect(() => {
    if (isDemoMode || !isSearchOpen) return;
    const trimmed = query.trim();
    if (!trimmed || !tenantId) {
      return;
    }

    const controller = new AbortController();
    const debounce = setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const res = await fetchPublicProducts(
          tenantId,
          { q: trimmed, page: 1, pageSize: 8 },
          controller.signal
        );
        if (controller.signal.aborted) return;
        const mapped = res.items.map((p) => mapPublicProductToProduct(p, tenantId));
        setLiveResults(mapped);
        if (mapped.length > 0) {
          registerRuntimeProducts(mapped);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setSearchError(err instanceof Error ? err.message : "Failed to search products.");
        setLiveResults([]);
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(debounce);
      controller.abort();
    };
  }, [isDemoMode, isSearchOpen, query, tenantId, registerRuntimeProducts]);

  const effectiveLiveResults = query.trim() ? liveResults : [];
  const effectiveIsSearching = query.trim() && tenantId ? isSearching : false;
  const effectiveSearchError = query.trim() ? searchError : null;

  const handleQueryChange = (nextValue: string) => {
    setQuery(nextValue);
    if (!nextValue.trim()) {
      setLiveResults([]);
      setIsSearching(false);
      setSearchError(null);
    }
  };

  const demoFilteredProducts = query.trim()
    ? products.filter((p) => {
        const q = query.trim().toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.fabric.toLowerCase().includes(q) ||
          p.colors.some((c) => c.name.toLowerCase().includes(q))
        );
      })
    : products.slice(0, 4);

  const displayedProducts = isDemoMode
    ? demoFilteredProducts
    : query.trim()
      ? effectiveLiveResults
      : homepageProducts.slice(0, 4);

  return (
    <AnimatePresence>
      {isSearchOpen ? (
        <motion.div
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
          className="bg-charcoal/60 fixed inset-0 z-50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Search store collections"
          onClick={closeSearch}
        >
          <motion.div
            initial={prefersReduced ? { y: 0 } : { y: -24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { y: -24, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="border-gold/30 bg-ivory border-b px-4 py-8 shadow-2xl sm:px-6 lg:px-12"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto max-w-[1200px]">
              <div className="border-charcoal/20 flex items-center justify-between border-b pb-3">
                <div className="flex flex-1 items-center gap-3">
                  <Search className="text-burgundy h-5 w-5" aria-hidden="true" />
                  <input
                    ref={inputRef}
                    type="search"
                    value={query}
                    onChange={(e) => handleQueryChange(e.target.value)}
                    placeholder={
                      isJewellery
                        ? "Search Nath, Thushi, Tanmani, Kolhapuri Saaj or codes..."
                        : "Search lehengas, sarees, anarkalis, fabrics or codes..."
                    }
                    aria-label="Search products"
                    className="text-charcoal placeholder:text-muted-text/75 w-full bg-transparent text-base focus:outline-none sm:text-lg"
                  />
                </div>
                <button
                  type="button"
                  onClick={closeSearch}
                  aria-label="Close search"
                  className="border-charcoal/15 text-charcoal hover:border-burgundy hover:text-burgundy ml-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {(isDemoMode || homepageProducts.length > 0 || query.trim().length > 0) && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="text-muted-text text-[10px] font-medium tracking-[0.22em] uppercase">
                    Popular:
                  </span>
                  {quickTerms.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => handleQueryChange(term)}
                      className="border-gold/30 text-charcoal hover:border-burgundy hover:text-burgundy cursor-pointer border bg-white/70 px-3 py-1 text-[11px] tracking-wider transition-colors"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-6">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-muted-text flex items-center gap-2 text-[11px] font-medium tracking-[0.22em] uppercase">
                    {effectiveIsSearching ? (
                      <>
                        <Loader2 className="text-burgundy h-3.5 w-3.5 animate-spin" />
                        <span>Searching catalogue...</span>
                      </>
                    ) : query.trim() ? (
                      <span>
                        {displayedProducts.length} Result{displayedProducts.length === 1 ? "" : "s"}
                      </span>
                    ) : (
                      <span>Featured Pieces</span>
                    )}
                  </p>
                  <Link
                    href={buildCollectionHref("all", { isDemoMode })}
                    onClick={closeSearch}
                    className="editorial-link text-burgundy text-[11px] font-medium tracking-[0.2em] uppercase"
                  >
                    <span>Browse All</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {effectiveSearchError ? (
                  <div className="border-burgundy/30 border bg-white/70 px-6 py-8 text-center">
                    <p className="text-muted-text text-sm">{effectiveSearchError}</p>
                  </div>
                ) : effectiveIsSearching ? (
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:gap-6">
                    {Array.from({ length: 4 }).map((_, idx) => (
                      <div key={idx} className="bg-ivory-muted aspect-[3/4] animate-pulse" />
                    ))}
                  </div>
                ) : displayedProducts.length === 0 ? (
                  <div className="border-gold/25 border bg-white/60 px-6 py-10 text-center">
                    <p className="font-display text-charcoal text-lg">
                      {query.trim()
                        ? `No matching ${isJewellery ? "jewellery pieces" : "ensembles"} found for "${query}"`
                        : "No featured products available yet."}
                    </p>
                    {query.trim() ? (
                      <p className="text-muted-text mt-1 text-xs">
                        Try searching by product name, fabric, colour, or SKU code.
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:gap-6">
                    {displayedProducts.slice(0, 4).map((product) => (
                      <div key={product.id} className="group flex flex-col">
                        <Link
                          href={buildProductHref(product.slug, { isDemoMode })}
                          onClick={closeSearch}
                          className="bg-ivory-muted relative aspect-[3/4] w-full overflow-hidden"
                        >
                          <Image
                            src={product.images[0] || DEFAULT_FALLBACK_IMAGE}
                            alt={product.name}
                            fill
                            sizes="(max-width: 640px) 45vw, 240px"
                            className="object-cover object-top transition-transform duration-500 group-hover:scale-105"
                          />
                        </Link>
                        <div className="mt-2.5 flex flex-1 flex-col justify-between">
                          <div>
                            <p className="text-muted-text text-[10px] tracking-[0.18em] uppercase">
                              {product.category}
                            </p>
                            <Link
                              href={buildProductHref(product.slug, { isDemoMode })}
                              onClick={closeSearch}
                              className="font-display text-charcoal hover:text-burgundy mt-0.5 block text-sm transition-colors"
                            >
                              {product.name}
                            </Link>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between">
                            <span className="text-burgundy text-xs font-medium">
                              {hidePrices || product.hidePrice || product.price <= 0
                                ? "Price on WhatsApp Enquiry"
                                : formatINR(product.price, brand.currency)}
                            </span>
                            {canQuickView ? (
                              <button
                                type="button"
                                onClick={() => {
                                  closeSearch();
                                  openQuickView(product);
                                }}
                                className="text-charcoal/70 hover:text-burgundy cursor-pointer text-[10px] font-medium tracking-[0.18em] uppercase underline-offset-4 hover:underline"
                              >
                                Quick View
                              </button>
                            ) : (
                              <Link
                                href={buildProductHref(product.slug, { isDemoMode })}
                                onClick={closeSearch}
                                className="text-charcoal/70 hover:text-burgundy text-[10px] font-medium tracking-[0.18em] uppercase underline-offset-4 hover:underline"
                              >
                                View Piece
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
