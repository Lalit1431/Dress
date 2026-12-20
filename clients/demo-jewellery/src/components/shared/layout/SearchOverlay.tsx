"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Search, X, ArrowRight } from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand, useFeatures, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref, buildProductHref } from "@/lib/routing/storefront-routes";
import {
  fetchPublicProducts,
  mapPublicProductToProduct,
  type RuntimeProduct,
} from "@/lib/storefront/public-api";
import { formatINR } from "@/lib/utils";

const FASHION_QUICK_TERMS = [
  "Lehenga",
  "Saree",
  "Anarkali",
  "Velvet",
  "Ivory",
  "Emerald",
  "Wedding",
];

const JEWELLERY_QUICK_TERMS = [
  "Nath",
  "Thushi",
  "Tanmani",
  "Kolhapuri Saaj",
  "Mangalsutra",
  "Bangles",
  "Bridal",
];

export function SearchOverlay() {
  const { isSearchOpen, closeSearch, openQuickView } = useStore();
  const { isDemoMode, tenantId, registerRuntimeProducts } = usePlatform();
  const { brand } = useBrand();
  const { hasFeature } = useFeatures();
  const { products } = usePlatform();
  const [query, setQuery] = useState("");
  const [apiResults, setApiResults] = useState<RuntimeProduct[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const prefersReduced = useReducedMotion();
  const isJewellery = brand.industry === "jewellery";
  const hidePrices = brand.homepage.jewelleryTemplate?.showPrices === false;
  const canQuickView = hasFeature("productQuickView");
  const quickTerms = isJewellery ? JEWELLERY_QUICK_TERMS : FASHION_QUICK_TERMS;

  useEffect(() => {
    if (isSearchOpen) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") closeSearch();
      };
      window.addEventListener("keydown", onKeyDown);
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener("keydown", onKeyDown);
      };
    }
  }, [isSearchOpen, closeSearch]);

  useEffect(() => {
    if (isDemoMode || !tenantId || !isSearchOpen) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const trimmed = query.trim();
      fetchPublicProducts(
        tenantId,
        { q: trimmed || undefined, page: 1, pageSize: 8 },
        controller.signal
      )
        .then((res) => {
          if (controller.signal.aborted) return;
          const mapped = res.items.map((p) => mapPublicProductToProduct(p, tenantId));
          setApiResults(mapped);
          registerRuntimeProducts(mapped);
        })
        .catch(() => {
          // Keep current search results on transient failure
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isDemoMode, tenantId, isSearchOpen, query, registerRuntimeProducts]);

  const filteredProducts = useMemo(() => {
    if (!isDemoMode) {
      return apiResults;
    }
    const q = query.trim().toLowerCase();
    if (!q) return products.slice(0, 4);
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.fabric.toLowerCase().includes(q) ||
        p.colors.some((c) => c.name.toLowerCase().includes(q)) ||
        p.occasion.some((o) => o.toLowerCase().includes(q))
    );
  }, [isDemoMode, apiResults, query, products]);

  return (
    <AnimatePresence>
      {isSearchOpen ? (
        <motion.div
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="bg-charcoal/55 fixed inset-0 z-50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Search ${brand.businessName}`}
          onClick={closeSearch}
        >
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { y: -24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { y: -24, opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="border-gold/25 bg-ivory border-b px-4 py-6 shadow-2xl sm:px-8 lg:px-12 lg:py-10"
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
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      isJewellery
                        ? "Search Nath, Thushi, Tanmani, Kolhapuri Saaj or codes..."
                        : "Search lehengas, sarees, anarkalis, colours or codes..."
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

              {/* Popular suggestions */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-muted-text text-[10px] font-medium tracking-[0.22em] uppercase">
                  Popular:
                </span>
                {quickTerms.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="border-gold/30 text-charcoal hover:border-burgundy hover:text-burgundy cursor-pointer border bg-white/70 px-3 py-1 text-[11px] tracking-wider transition-colors"
                  >
                    {term}
                  </button>
                ))}
              </div>

              {/* Search results */}
              <div className="mt-6">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-muted-text text-[11px] font-medium tracking-[0.22em] uppercase">
                    {query.trim()
                      ? `${filteredProducts.length} Result${filteredProducts.length === 1 ? "" : "s"}`
                      : "Featured Pieces"}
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

                {filteredProducts.length === 0 ? (
                  <div className="border-gold/25 border bg-white/60 px-6 py-10 text-center">
                    <p className="font-display text-charcoal text-lg">
                      No matching {isJewellery ? "jewellery pieces" : "ensembles"} found for &ldquo;{query}&rdquo;
                    </p>
                    <p className="text-muted-text mt-1 text-xs">
                      {isJewellery
                        ? "Try searching by piece (Nath, Thushi, Tanmani, Kolhapuri Saaj) or product code."
                        : "Try searching by silhouette (Lehenga, Saree, Anarkali, Gown) or colour."}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:gap-6">
                    {filteredProducts.slice(0, 4).map((product) => (
                      <div key={product.id} className="group flex flex-col">
                        <Link
                          href={buildProductHref(product.slug, { isDemoMode })}
                          onClick={closeSearch}
                          className="bg-ivory-muted relative aspect-[3/4] w-full overflow-hidden"
                        >
                          <Image
                            src={product.images[0]}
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
