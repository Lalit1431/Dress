"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { CollectionCatalogClient } from "@/components/shared/product/CollectionCatalogClient";
import { ProductCardSkeleton } from "@/components/shared/ui/Skeleton";
import { useBrand, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import {
  fetchPublicProducts,
  mapPublicProductToProduct,
  type RuntimeProduct,
} from "@/lib/storefront/public-api";

function RuntimeCollectionView() {
  const searchParams = useSearchParams();
  const slug = searchParams.get("slug")?.trim() || "all";

  const {
    tenantId,
    isDemoMode,
    categories,
    products: platformProducts,
    runtimeStatus,
    registerRuntimeProducts,
  } = usePlatform();
  const { brand } = useBrand();

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [apiProducts, setApiProducts] = useState<RuntimeProduct[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    setPage(1);
  }, [slug]);

  useEffect(() => {
    if (isDemoMode || !tenantId) return;
    const controller = new AbortController();
    setLoadingList(true);
    setListError(null);

    const query: Parameters<typeof fetchPublicProducts>[1] = {
      page,
      pageSize: 24,
    };
    if (slug === "new-arrivals") {
      query.newArrival = true;
    } else if (slug === "best-sellers") {
      query.bestSeller = true;
    } else if (slug !== "all") {
      query.category = slug;
    }

    fetchPublicProducts(tenantId, query, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        const mapped = res.items.map((p) => mapPublicProductToProduct(p, tenantId));
        setApiProducts(mapped);
        setTotalPages(res.pagination.totalPages);
        setLoadingList(false);
        registerRuntimeProducts(mapped);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setListError(err instanceof Error ? err.message : "Failed to load products.");
        setApiProducts([]);
        setLoadingList(false);
      });

    return () => controller.abort();
  }, [slug, page, isDemoMode, tenantId, retryTick, registerRuntimeProducts]);

  const activeCategory = categories.find((c) => c.slug === slug);
  const isSpecialSlug = slug === "all" || slug === "new-arrivals" || slug === "best-sellers";
  const isUnknownCategory =
    !isDemoMode && runtimeStatus === "ready" && !isSpecialSlug && !activeCategory;

  const title =
    slug === "all"
      ? "All Jewellery"
      : slug === "new-arrivals"
        ? "New Arrivals"
        : slug === "best-sellers"
          ? "Best Sellers"
          : activeCategory?.title || slug;

  const subtitle =
    activeCategory?.subtitle ||
    (slug === "new-arrivals"
      ? "Freshly crafted pieces added to our collection."
      : slug === "best-sellers"
        ? "Most sought-after bridal & festive designs."
        : `Explore curated pieces from ${brand.businessName}.`);

  useEffect(() => {
    document.title = `${title} | ${brand.businessName}`;
  }, [title, brand.businessName]);

  const sourceProducts = isDemoMode ? platformProducts : apiProducts;

  if (isUnknownCategory) {
    return (
      <div className="mx-auto flex min-h-[55vh] max-w-lg flex-col items-center justify-center px-6 py-20 text-center">
        <h1 className="font-display text-2xl text-charcoal">Collection not found</h1>
        <p className="mt-2 text-sm text-muted-text">
          This collection is unavailable or has been archived.
        </p>
        <Link
          href={buildCollectionHref("all", { isDemoMode })}
          className="mt-6 rounded-md bg-burgundy px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-ivory hover:bg-deep-burgundy"
        >
          Browse All Jewellery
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

      <header className="mb-8 border-b border-gold/25 pb-6">
        <h1 className="font-display text-3xl font-normal text-charcoal sm:text-4xl">{title}</h1>
        <p className="text-muted-text mt-2 max-w-2xl text-sm">{subtitle}</p>
      </header>

      {listError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-6 text-center">
          <p className="text-sm text-rose-800">{listError}</p>
          <button
            type="button"
            onClick={() => setRetryTick((n) => n + 1)}
            className="mt-4 cursor-pointer rounded-md bg-burgundy px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ivory"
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
          <CollectionCatalogClient currentSlug={slug} initialProducts={sourceProducts} />
          {!isDemoMode && totalPages > 1 ? (
            <div className="mt-10 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="cursor-pointer rounded border border-gold/40 px-4 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-45"
              >
                Previous
              </button>
              <span className="text-xs text-muted-text">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="cursor-pointer rounded border border-gold/40 px-4 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-45"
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
