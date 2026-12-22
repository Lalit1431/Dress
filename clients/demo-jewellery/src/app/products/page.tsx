"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { ProductCard } from "@/components/shared/product/ProductCard";
import { ProductDetailClient } from "@/components/shared/product/ProductDetailClient";
import { ProductCardSkeleton } from "@/components/shared/ui/Skeleton";
import { useBrand, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import {
  fetchPublicProductBySlug,
  fetchPublicProducts,
  mapPublicProductToProduct,
  type RuntimeProduct,
} from "@/lib/storefront/public-api";

function RuntimeProductView() {
  const searchParams = useSearchParams();
  const slug = searchParams.get("slug")?.trim() ?? "";

  const {
    tenantId,
    isDemoMode,
    products: platformProducts,
    registerRuntimeProducts,
    evictRuntimeProduct,
  } = usePlatform();
  const { brand } = useBrand();

  const [asyncState, setAsyncState] = useState<{
    key: string;
    status: "ready" | "not_found" | "error";
    product: RuntimeProduct | null;
    related: RuntimeProduct[];
    errorMsg: string | null;
  } | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const fetchKey = `${tenantId ?? ""}|${slug}|${retryTick}`;
  const shouldFetchLive = Boolean(slug) && !isDemoMode && Boolean(tenantId);

  useEffect(() => {
    if (!shouldFetchLive || !tenantId || !slug) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    void (async () => {
      try {
        const res = await fetchPublicProductBySlug(tenantId, slug, controller.signal);
        if (!active || controller.signal.aborted) return;
        const mapped = mapPublicProductToProduct(res.product, tenantId);
        registerRuntimeProducts([mapped]);
        let relMapped: RuntimeProduct[] = [];

        if (mapped.categorySlug && mapped.categorySlug !== "all") {
          try {
            const relRes = await fetchPublicProducts(
              tenantId,
              { category: mapped.categorySlug, page: 1, pageSize: 5 },
              controller.signal
            );
            if (!active || controller.signal.aborted) return;
            relMapped = relRes.items
              .map((p) => mapPublicProductToProduct(p, tenantId))
              .filter((p) => p.slug !== mapped.slug)
              .slice(0, 4);
            if (relMapped.length > 0) {
              registerRuntimeProducts(relMapped);
            }
          } catch {
            // Related products are non-critical
          }
        }

        if (!active || controller.signal.aborted) return;
        setAsyncState({
          key: fetchKey,
          status: "ready",
          product: mapped,
          related: relMapped,
          errorMsg: null,
        });
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        const message = err instanceof Error ? err.message : "Failed to load product.";
        if (message.toLowerCase().includes("not found") || message.includes("404")) {
          evictRuntimeProduct(slug);
          setAsyncState({
            key: fetchKey,
            status: "not_found",
            product: null,
            related: [],
            errorMsg: null,
          });
        } else {
          setAsyncState({
            key: fetchKey,
            status: "error",
            product: null,
            related: [],
            errorMsg: message,
          });
        }
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    shouldFetchLive,
    fetchKey,
    slug,
    tenantId,
    registerRuntimeProducts,
    evictRuntimeProduct,
  ]);

  const demoProduct =
    (isDemoMode || !tenantId) && slug
      ? platformProducts.find((p) => p.slug === slug) ?? null
      : null;

  const status: "loading" | "ready" | "not_found" | "error" = !slug
    ? "not_found"
    : isDemoMode || !tenantId
      ? demoProduct
        ? "ready"
        : "not_found"
      : asyncState?.key === fetchKey
        ? asyncState.status
        : "loading";

  const product =
    isDemoMode || !tenantId
      ? demoProduct
      : asyncState?.key === fetchKey
        ? asyncState.product
        : null;
  const relatedLive =
    !isDemoMode && tenantId && asyncState?.key === fetchKey ? asyncState.related : [];
  const errorMsg =
    !isDemoMode && tenantId && asyncState?.key === fetchKey ? asyncState.errorMsg : null;

  useEffect(() => {
    if (product) {
      document.title = `${product.name} | ${brand.businessName}`;
    }
  }, [product, brand.businessName]);

  const collectionsHref = buildCollectionHref("all", { isDemoMode });

  if (status === "loading") {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="aspect-[4/5] animate-pulse rounded-2xl bg-ivory-muted lg:col-span-7" />
          <div className="space-y-4 lg:col-span-5">
            <div className="h-4 w-32 animate-pulse rounded bg-ivory-muted" />
            <div className="h-9 w-3/4 animate-pulse rounded bg-ivory-muted" />
            <div className="h-6 w-40 animate-pulse rounded bg-ivory-muted" />
            <div className="h-24 w-full animate-pulse rounded bg-ivory-muted" />
          </div>
        </div>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="mx-auto flex min-h-[55vh] max-w-lg flex-col items-center justify-center px-6 py-20 text-center">
        <h1 className="font-display text-2xl text-charcoal">Unable to load product</h1>
        <p className="mt-2 text-sm text-muted-text">{errorMsg}</p>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={() => setRetryTick((n) => n + 1)}
            className="cursor-pointer rounded-md bg-burgundy px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-ivory hover:bg-deep-burgundy"
          >
            Retry
          </button>
          <Link
            href={collectionsHref}
            className="rounded-md border border-gold/40 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-charcoal hover:border-burgundy"
          >
            Browse Catalogue
          </Link>
        </div>
      </div>
    );
  }

  if (status === "not_found" || !product) {
    return (
      <div className="mx-auto flex min-h-[55vh] max-w-lg flex-col items-center justify-center px-6 py-20 text-center">
        <h1 className="font-display text-2xl text-charcoal">Product not found</h1>
        <p className="mt-2 text-sm text-muted-text">
          This piece may have been unpublished or the link is no longer active.
        </p>
        <Link
          href={collectionsHref}
          className="mt-6 rounded-md bg-burgundy px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-ivory hover:bg-deep-burgundy"
        >
          View All Collections
        </Link>
      </div>
    );
  }

  const related = isDemoMode
    ? platformProducts
        .filter((p) => p.slug !== product.slug && p.categorySlug === product.categorySlug)
        .slice(0, 4)
    : relatedLive;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <nav aria-label="Breadcrumb" className="text-muted-text mb-6 flex items-center gap-1.5 text-xs">
        <Link href="/" className="hover:text-burgundy">
          Home
        </Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <Link
          href={buildCollectionHref(product.categorySlug, { isDemoMode })}
          className="hover:text-burgundy"
        >
          {product.category}
        </Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="text-charcoal truncate font-medium">{product.name}</span>
      </nav>

      <ProductDetailClient product={product} />

      {related.length > 0 ? (
        <section className="border-gold/25 mt-16 border-t pt-12">
          <h2 className="font-display text-2xl font-normal text-charcoal">You May Also Like</h2>
          <div className="mt-6 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export default function RuntimeProductPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10">
          <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
            <ProductCardSkeleton />
            <ProductCardSkeleton />
          </div>
        </div>
      }
    >
      <RuntimeProductView />
    </Suspense>
  );
}
