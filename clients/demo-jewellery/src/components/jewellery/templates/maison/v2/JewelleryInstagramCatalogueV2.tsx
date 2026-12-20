"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useBrand, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { InstagramIcon } from "@/components/shared/ui/Icons";
import { useJewelleryLocale } from "@/components/jewellery/shared/JewelleryLocaleContext";
import { OverrideSlotRenderer } from "@/lib/templates/component-registry";
import { cn } from "@/lib/utils";
import { JewelleryProductCardV2 } from "./JewelleryProductCardV2";

export function JewelleryInstagramCatalogueV2() {
  const { brand } = useBrand();
  const {
    products,
    categories,
    isDemoMode,
    homepageProducts,
    homepageProductsStatus,
    homepageProductsError,
    ensureHomepageProducts,
  } = usePlatform();
  const { locale, copy } = useJewelleryLocale();

  const [selectedSlug, setSelectedSlug] = useState<string>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (isDemoMode) return;
    void ensureHomepageProducts();
  }, [isDemoMode, ensureHomepageProducts]);

  const sourceProducts = isDemoMode ? products : homepageProducts;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sourceProducts.filter((p) => {
      if (selectedSlug !== "all" && p.categorySlug !== selectedSlug) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.nameMr ?? "").toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [sourceProducts, selectedSlug, query]);

  return (
    <section
      id="jewellery-catalogue"
      aria-label={copy.catalogue.title}
      className="border-b border-gold/30 bg-ivory py-16 sm:py-20"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        {/* Header & Instagram Link */}
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.28em] text-burgundy uppercase">
              {copy.catalogue.eyebrow}
            </p>
            <h2 className="font-display mt-2 text-3xl font-normal text-charcoal sm:text-4xl">
              {copy.catalogue.title}
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-[#5C4B4E]">{copy.catalogue.subtitle}</p>
          </div>

          <a
            href={brand.social.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex self-start items-center gap-2 rounded-full border border-burgundy/30 bg-white px-4 py-2 text-xs font-semibold text-burgundy transition-colors hover:border-burgundy hover:bg-burgundy hover:text-ivory"
          >
            <InstagramIcon className="h-4 w-4" />
            <span>{brand.social.instagramHandle}</span>
          </a>
        </div>

        {/* Search + Category Filter Pills */}
        <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedSlug("all")}
              className={cn(
                "shrink-0 cursor-pointer rounded-full px-4 py-2 text-xs font-semibold tracking-wide transition-colors",
                selectedSlug === "all"
                  ? "bg-burgundy text-ivory"
                  : "border border-gold/45 bg-white text-charcoal hover:border-burgundy"
              )}
            >
              {copy.catalogue.allFilter}
            </button>
            {categories.map((cat) => (
              <button
                key={cat.slug}
                type="button"
                onClick={() => setSelectedSlug(cat.slug)}
                className={cn(
                  "shrink-0 cursor-pointer rounded-full px-4 py-2 text-xs font-semibold tracking-wide transition-colors",
                  selectedSlug === cat.slug
                    ? "bg-burgundy text-ivory"
                    : "border border-gold/45 bg-white text-charcoal hover:border-burgundy"
                )}
              >
                {locale === "mr" && cat.titleMr ? cat.titleMr : cat.title}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5C4B4E]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={copy.catalogue.searchPlaceholder}
              aria-label={copy.catalogue.searchPlaceholder}
              className="w-full rounded-full border border-gold/45 bg-white py-2 pr-4 pl-9 text-xs text-charcoal placeholder:text-[#5C4B4E] focus:border-burgundy focus:outline-none"
            />
          </div>
        </div>

        {/* Product Grid */}
        {!isDemoMode && homepageProductsStatus === "loading" && filtered.length === 0 ? (
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-[3/4] animate-pulse rounded-xl bg-ivory-muted"
              />
            ))}
          </div>
        ) : !isDemoMode && homepageProductsStatus === "error" && filtered.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-burgundy/40 bg-white/70 py-14 text-center text-sm text-[#5C4B4E]">
            <p>{homepageProductsError || "Unable to load products right now."}</p>
            <button
              type="button"
              onClick={() => void ensureHomepageProducts(true)}
              className="mt-4 cursor-pointer rounded-full bg-burgundy px-5 py-2 text-xs font-semibold text-ivory hover:bg-deep-burgundy"
            >
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-gold/50 bg-white/60 py-14 text-center text-sm text-[#5C4B4E]">
            {copy.catalogue.noResults}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">
            {filtered.map((product) => (
              <OverrideSlotRenderer
                key={product.id}
                slot="ProductCard"
                slotProps={{ product }}
                fallback={<JewelleryProductCardV2 product={product} />}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
