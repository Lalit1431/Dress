"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { ProductDetailClient } from "@/components/shared/product/ProductDetailClient";
import { ProductCard } from "@/components/shared/product/ProductCard";
import { ProductCardSkeleton } from "@/components/shared/ui/Skeleton";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import {
  PublicApiError,
  fetchPublicProductBySlug,
  fetchPublicProducts,
  mapPublicProductToProduct,
} from "@/lib/storefront/public-api";
import type { Product } from "@/types";

function RuntimeProductView() {
  const searchParams = useSearchParams();
  const slug = (searchParams.get("slug") ?? "").trim();

  const { isDemoMode } = usePackage();
  const {
    tenantId,
    runtimeStatus,
    runtimeError,
    products: platformProducts,
    registerRuntimeProducts,
    evictRuntimeProduct,
  } = usePlatform();

  const isLoadingTenant = runtimeStatus === "loading";
  const tenantError = runtimeError;

  const [asyncState, setAsyncState] = useState<{
    key: string;
    status: "ready" | "not_found" | "error";
    product: Product | null;
    related: Product[];
    errorMsg: string | null;
  } | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const fetchKey = `${tenantId}|${slug}|${retryTick}`;
  const shouldFetchLive =
    Boolean(slug) && !isDemoMode && !isLoadingTenant && !tenantError && Boolean(tenantId);

  useEffect(() => {
    if (!shouldFetchLive || !tenantId || !slug) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    void (async () => {
      try {
        const res = await fetchPublicProductBySlug(tenantId, slug, controller.signal);
        if (!active) return;
        const mapped = mapPublicProductToProduct(res.product, tenantId);
        registerRuntimeProducts([mapped]);
        let relatedMapped: Product[] = [];

        if (mapped.categorySlug && mapped.categorySlug !== "uncategorized") {
          try {
            const relRes = await fetchPublicProducts(
              tenantId,
              {
                category: mapped.categorySlug,
                page: 1,
                pageSize: 5,
              },
              controller.signal
            );
            if (!active) return;
            relatedMapped = relRes.items
              .map((p) => mapPublicProductToProduct(p, tenantId))
              .filter((p) => p.slug !== mapped.slug)
              .slice(0, 4);
            if (relatedMapped.length > 0) {
              registerRuntimeProducts(relatedMapped);
            }
          } catch {
            // Related suggestions are best-effort
          }
        }

        if (!active) return;
        setAsyncState({
          key: fetchKey,
          status: "ready",
          product: mapped,
          related: relatedMapped,
          errorMsg: null,
        });
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        const isNotFound =
          (err instanceof PublicApiError && err.status === 404) ||
          (typeof (err as { status?: unknown })?.status === "number" &&
            (err as { status: number }).status === 404);
        if (isNotFound) {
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
            errorMsg: err instanceof Error ? err.message : "Failed to load product.",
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
    isDemoMode && slug ? platformProducts.find((p) => p.slug === slug) ?? null : null;

  const status: "loading" | "ready" | "not_found" | "error" = !slug
    ? "not_found"
    : isDemoMode
      ? demoProduct
        ? "ready"
        : "not_found"
      : isLoadingTenant
        ? "loading"
        : tenantError || !tenantId
          ? "error"
          : asyncState?.key === fetchKey
            ? asyncState.status
            : "loading";

  const product = isDemoMode ? demoProduct : asyncState?.key === fetchKey ? asyncState.product : null;
  const relatedLive =
    !isDemoMode && asyncState?.key === fetchKey ? asyncState.related : [];
  const errorMsg = isDemoMode
    ? null
    : tenantError || !tenantId
      ? tenantError || "Store configuration unavailable."
      : asyncState?.key === fetchKey
        ? asyncState.errorMsg
        : null;

  const collectionsHref = buildCollectionHref("all", { isDemoMode });

  if (status === "loading") {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 sm:py-14 lg:px-10">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="aspect-[3/4] animate-pulse bg-ivory-muted lg:col-span-7" />
          <div className="space-y-4 lg:col-span-5">
            <div className="h-4 w-32 animate-pulse bg-ivory-muted" />
            <div className="h-9 w-3/4 animate-pulse bg-ivory-muted" />
            <div className="h-6 w-40 animate-pulse bg-ivory-muted" />
            <div className="h-24 w-full animate-pulse bg-ivory-muted" />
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
            className="cursor-pointer bg-burgundy px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-ivory hover:bg-deep-burgundy"
          >
            Retry
          </button>
          <Link
            href={collectionsHref}
            className="border border-gold/40 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-charcoal hover:border-burgundy"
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
          className="mt-6 bg-burgundy px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-ivory hover:bg-deep-burgundy"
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

      <ProductDetailClient key={product.id} product={product} />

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
