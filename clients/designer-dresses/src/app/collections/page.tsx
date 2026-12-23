"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import {
  CollectionCatalogClient,
  type SortOption,
} from "@/components/shared/product/CollectionCatalogClient";
import { CategoryImageFrame } from "@/components/shared/ui/CategoryImageFrame";
import { ProductCardSkeleton } from "@/components/shared/ui/Skeleton";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import {
  fetchPublicProducts,
  mapPublicProductToProduct,
  type PublicProductFacets,
} from "@/lib/storefront/public-api";
import type { Product } from "@/types";

const EMPTY_FACETS: PublicProductFacets = {
  fabrics: [],
  sizes: [],
  colors: [],
};

function RuntimeCollectionView() {
  const searchParams = useSearchParams();
  const slug = (searchParams.get("slug") ?? "all").trim() || "all";

  const { isDemoMode } = usePackage();
  const {
    tenantId,
    runtimeStatus,
    runtimeError,
    categories,
    products: demoProducts,
    registerRuntimeProducts,
  } = usePlatform();

  const isLoadingTenant = runtimeStatus === "loading";
  const tenantError = runtimeError;

  const [fetchState, setFetchState] = useState<{
    key: string;
    products: Product[];
    total: number;
    totalPages: number;
    facets: PublicProductFacets;
    error: string | null;
  } | null>(null);
  const [pageState, setPageState] = useState<{ slug: string; page: number }>({
    slug,
    page: 1,
  });
  const [retryTick, setRetryTick] = useState(0);

  const [sortBy, setSortBy] = useState<SortOption>("featured");
  const [keywordInput, setKeywordInput] = useState("");
  const [debouncedKeyword, setDebouncedKeyword] = useState("");
  const [fabricFilter, setFabricFilter] = useState("all");
  const [sizeFilter, setSizeFilter] = useState("all");
  const [colorFilter, setColorFilter] = useState("all");

  const page = pageState.slug === slug ? pageState.page : 1;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedKeyword(keywordInput.trim());
      setPageState({ slug, page: 1 });
    }, 300);
    return () => clearTimeout(timer);
  }, [keywordInput, slug]);

  const handleSortChange = useCallback(
    (next: SortOption) => {
      setSortBy(next);
      setPageState({ slug, page: 1 });
    },
    [slug]
  );

  const handleFabricChange = useCallback(
    (next: string) => {
      setFabricFilter(next);
      setPageState({ slug, page: 1 });
    },
    [slug]
  );

  const handleSizeChange = useCallback(
    (next: string) => {
      setSizeFilter(next);
      setPageState({ slug, page: 1 });
    },
    [slug]
  );

  const handleColorChange = useCallback(
    (next: string) => {
      setColorFilter(next);
      setPageState({ slug, page: 1 });
    },
    [slug]
  );

  const handleClearFilters = useCallback(() => {
    setSortBy("featured");
    setKeywordInput("");
    setDebouncedKeyword("");
    setFabricFilter("all");
    setSizeFilter("all");
    setColorFilter("all");
    setPageState({ slug, page: 1 });
  }, [slug]);

  const activeCategory = categories.find((c) => c.slug === slug);
  const isSpecialSlug = slug === "all" || slug === "new-arrivals" || slug === "best-sellers";
  const isUnknownLiveCategory =
    !isDemoMode && !isLoadingTenant && !tenantError && !isSpecialSlug && !activeCategory;

  const queryKey = `${tenantId}|${slug}|${debouncedKeyword}|${fabricFilter}|${sizeFilter}|${colorFilter}|${sortBy}|${page}|${retryTick}`;
  const shouldFetchLive =
    !isDemoMode && !isLoadingTenant && !tenantError && Boolean(tenantId) && !isUnknownLiveCategory;

  useEffect(() => {
    if (!shouldFetchLive || !tenantId) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    void (async () => {
      try {
        const mappedSort =
          sortBy === "featured"
            ? undefined
            : sortBy === "price-asc"
              ? "price_asc"
              : sortBy === "price-desc"
                ? "price_desc"
                : "newest";
        const res = await fetchPublicProducts(
          tenantId,
          {
            category: !isSpecialSlug ? slug : undefined,
            newArrival: slug === "new-arrivals" ? true : undefined,
            bestSeller: slug === "best-sellers" ? true : undefined,
            q: debouncedKeyword || undefined,
            fabric: fabricFilter !== "all" ? fabricFilter : undefined,
            size: sizeFilter !== "all" ? sizeFilter : undefined,
            color: colorFilter !== "all" ? colorFilter : undefined,
            sort: mappedSort,
            page,
            pageSize: 24,
          },
          controller.signal
        );
        if (!active) return;
        const mapped = res.items.map((p) => mapPublicProductToProduct(p, tenantId));
        if (mapped.length > 0) {
          registerRuntimeProducts(mapped);
        }
        setFetchState({
          key: queryKey,
          products: mapped,
          total: res.pagination.total,
          totalPages: Math.max(1, res.pagination.totalPages || 1),
          facets: res.facets ?? EMPTY_FACETS,
          error: null,
        });
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setFetchState({
          key: queryKey,
          products: [],
          total: 0,
          totalPages: 1,
          facets: EMPTY_FACETS,
          error: err instanceof Error ? err.message : "Failed to load collection products.",
        });
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    shouldFetchLive,
    queryKey,
    tenantId,
    slug,
    isSpecialSlug,
    debouncedKeyword,
    fabricFilter,
    sizeFilter,
    colorFilter,
    sortBy,
    page,
    registerRuntimeProducts,
  ]);

  const hasCurrentFetch = fetchState?.key === queryKey;
  const liveProducts = hasCurrentFetch ? fetchState.products : [];
  const total = hasCurrentFetch ? fetchState.total : 0;
  const facets = hasCurrentFetch ? fetchState.facets : EMPTY_FACETS;
  const totalPages = hasCurrentFetch ? fetchState.totalPages : 1;
  const loadingList = shouldFetchLive ? !hasCurrentFetch : !isDemoMode && isLoadingTenant;
  const listError = isDemoMode
    ? null
    : tenantError || !tenantId
      ? tenantError || "Store configuration unavailable."
      : isUnknownLiveCategory
        ? null
        : hasCurrentFetch
          ? fetchState.error
          : null;

  const title =
    slug === "new-arrivals"
      ? "New Arrivals"
      : slug === "best-sellers"
        ? "Best Sellers"
        : activeCategory?.title || (slug === "all" ? "All Collections" : slug.replace(/-/g, " "));

  const subtitle =
    slug === "new-arrivals"
      ? "Latest creations freshly crafted and published to the catalogue."
      : slug === "best-sellers"
        ? "Most loved signature silhouettes across festive, bridal and couture edits."
        : activeCategory?.subtitle || "Explore curated pieces crafted with timeless workmanship.";

  const sourceProducts = isDemoMode
    ? slug === "all"
      ? demoProducts
      : slug === "new-arrivals"
        ? demoProducts.filter((p) => p.isNewArrival)
        : slug === "best-sellers"
          ? demoProducts.filter((p) => p.isBestSeller || p.isTrending)
          : demoProducts.filter(
              (p) => p.categorySlug === slug || p.occasion.includes(slug)
            )
    : liveProducts;

  if (isLoadingTenant && !isDemoMode) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10">
        <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
          <ProductCardSkeleton />
          <ProductCardSkeleton />
          <ProductCardSkeleton />
          <ProductCardSkeleton />
        </div>
      </div>
    );
  }

  if (isUnknownLiveCategory) {
    return (
      <div className="mx-auto flex min-h-[55vh] max-w-lg flex-col items-center justify-center px-6 py-20 text-center">
        <h1 className="font-display text-2xl text-charcoal">Collection not found</h1>
        <p className="mt-2 text-sm text-muted-text">
          This collection may have been removed or is not currently active.
        </p>
        <Link
          href={buildCollectionHref("all", { isDemoMode })}
          className="mt-6 bg-burgundy px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-ivory hover:bg-deep-burgundy"
        >
          View All Collections
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <nav aria-label="Breadcrumb" className="text-muted-text mb-4 flex items-center gap-1.5 text-xs">
        <Link href="/" className="hover:text-burgundy">
          Home
        </Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <Link href={buildCollectionHref("all", { isDemoMode })} className="hover:text-burgundy">
          Collections
        </Link>
        {slug !== "all" ? (
          <>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="text-charcoal font-medium">{title}</span>
          </>
        ) : null}
      </nav>

      <header className="mb-8 flex flex-wrap items-center gap-5 border-b border-gold/25 pb-6">
        {activeCategory && !isSpecialSlug ? (
          <div className="relative h-20 w-24 shrink-0 overflow-hidden border border-gold/30 bg-ivory-muted sm:h-24 sm:w-28">
            <CategoryImageFrame
              src={activeCategory.image}
              alt={title}
              sizes="112px"
              className="object-cover object-top"
            />
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl font-normal text-charcoal sm:text-4xl">{title}</h1>
          <p className="text-muted-text mt-2 max-w-2xl text-sm">{subtitle}</p>
        </div>
      </header>

      {slug === "all" && categories.length > 0 ? (
        <section aria-label="Browse all categories" className="mb-10">
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <h2 className="font-display text-xl font-normal text-charcoal sm:text-2xl">
              Shop by Category
            </h2>
            <span className="text-muted-text text-xs">
              {categories.length} {categories.length === 1 ? "Category" : "Categories"}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-4">
            {categories.map((cat) => (
              <Link
                key={cat.slug}
                href={buildCollectionHref(cat.slug, { isDemoMode })}
                className="group border-gold/25 hover:border-burgundy flex flex-col overflow-hidden border bg-white transition-colors"
              >
                <div className="relative aspect-[4/5] w-full overflow-hidden bg-ivory-muted">
                  <CategoryImageFrame
                    src={cat.image}
                    alt={cat.title}
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                    className="object-cover object-top transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <h3 className="font-display text-charcoal group-hover:text-burgundy text-base font-medium transition-colors">
                      {cat.title}
                    </h3>
                    {cat.subtitle ? (
                      <p className="text-muted-text mt-0.5 line-clamp-1 text-xs">{cat.subtitle}</p>
                    ) : null}
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-[10px] font-medium tracking-[0.16em] uppercase">
                    <span className="text-muted-text">
                      {typeof cat.count === "number"
                        ? `${cat.count} ${cat.count === 1 ? "Style" : "Styles"}`
                        : "View Collection"}
                    </span>
                    <span className="text-burgundy">Explore →</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {listError ? (
        <div className="border border-rose-200 bg-rose-50 p-6 text-center">
          <p className="text-sm text-rose-800">{listError}</p>
          <button
            type="button"
            onClick={() => setRetryTick((n) => n + 1)}
            className="mt-4 cursor-pointer bg-burgundy px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ivory"
          >
            Retry
          </button>
        </div>
      ) : loadingList ? (
        <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
          <ProductCardSkeleton />
          <ProductCardSkeleton />
          <ProductCardSkeleton />
          <ProductCardSkeleton />
        </div>
      ) : (
        <>
          <CollectionCatalogClient
            currentSlug={slug}
            initialProducts={sourceProducts}
            serverMode={!isDemoMode}
            totalCount={isDemoMode ? sourceProducts.length : total}
            facets={facets}
            sortBy={sortBy}
            onSortChange={handleSortChange}
            keyword={keywordInput}
            onKeywordChange={setKeywordInput}
            fabricFilter={fabricFilter}
            onFabricChange={handleFabricChange}
            sizeFilter={sizeFilter}
            onSizeChange={handleSizeChange}
            colorFilter={colorFilter}
            onColorChange={handleColorChange}
            onClearServerFilters={handleClearFilters}
          />
          {!isDemoMode && totalPages > 1 ? (
            <div className="mt-10 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() =>
                  setPageState((prev) => ({
                    slug,
                    page: Math.max(1, (prev.slug === slug ? prev.page : 1) - 1),
                  }))
                }
                className="cursor-pointer border border-gold/40 px-4 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-45"
              >
                Previous
              </button>
              <span className="text-xs text-muted-text">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() =>
                  setPageState((prev) => ({
                    slug,
                    page: Math.min(totalPages, (prev.slug === slug ? prev.page : 1) + 1),
                  }))
                }
                className="cursor-pointer border border-gold/40 px-4 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-45"
              >
                Next
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export default function RuntimeCollectionsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10">
          <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
            <ProductCardSkeleton />
            <ProductCardSkeleton />
            <ProductCardSkeleton />
            <ProductCardSkeleton />
          </div>
        </div>
      }
    >
      <RuntimeCollectionView />
    </Suspense>
  );
}
