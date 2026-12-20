import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { activeClientConfig } from "@/config/active-client";
import { APP_CONFIG } from "@/config/app.config";
import { demoJewelleryProducts } from "@/client/products";
import type { Product } from "@/types";
import { LegacyRouteRedirect } from "@/components/shared/LegacyRouteRedirect";
import {
  assertStorefrontFeature,
  getStorefrontForCurrentRequest,
  getStorefrontProductBySlug,
} from "@/lib/storefront/tenant-data";
import { ProductDetailClient } from "@/components/shared/product/ProductDetailClient";
import { ProductCard } from "@/components/shared/product/ProductCard";
import { ProductCardSkeleton } from "@/components/shared/ui/Skeleton";

export function generateStaticParams() { return activeClientConfig.products.map((p) => ({ slug: p.slug })); }

function resolveProductData(
  storefront: NonNullable<Awaited<ReturnType<typeof getStorefrontForCurrentRequest>>>,
  slug: string
) {
  const direct = getStorefrontProductBySlug(storefront, slug);
  if (direct) {
    return { product: direct, isDemoJewellery: false };
  }
  if (storefront.mode === "demo") {
    const fallback = demoJewelleryProducts.find((p: Product) => p.slug === slug);
    if (fallback) {
      return { product: fallback, isDemoJewellery: true };
    }
  }
  return null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  if (APP_CONFIG.mode === "production") {
    return { title: "Product" };
  }
  const { slug } = await params;
  const storefront = await getStorefrontForCurrentRequest();
  if (!storefront) {
    return { title: "Product Not Found" };
  }
  const resolved = resolveProductData(storefront, slug);
  if (!resolved) {
    return { title: "Product Not Found" };
  }
  const { product } = resolved;
  return {
    title: product.name,
    description: product.shortDescription,
    openGraph: {
      images: [{ url: product.images[0] }],
    },
  };
}

async function ProductContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (APP_CONFIG.mode === "production") {
    return <LegacyRouteRedirect targetBase="/products" slug={slug} />;
  }
  const storefront = await getStorefrontForCurrentRequest();
  if (!storefront) {
    notFound();
  }

  const featureCheck = assertStorefrontFeature(storefront, "productDetails");
  if (!featureCheck.ok) {
    notFound();
  }

  const resolved = resolveProductData(storefront, slug);
  if (!resolved) {
    notFound();
  }
  const { product, isDemoJewellery } = resolved;
  const relatedPool = isDemoJewellery ? demoJewelleryProducts : storefront.products;
  const related = relatedPool.filter((p: Product) => p.id !== product.id).slice(0, 4);

  return (
    <>
      <nav
        aria-label="Breadcrumb"
        className="text-muted-text mb-8 flex flex-wrap items-center gap-1.5 text-xs"
      >
        <Link href="/" className="hover:text-burgundy">
          Home
        </Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <Link href={`/collections/${product.categorySlug}`} className="hover:text-burgundy">
          {product.category}
        </Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="text-charcoal font-medium">{product.name}</span>
      </nav>

      <ProductDetailClient product={product} />

      <section aria-label="You May Also Love" className="border-gold/25 mt-20 border-t pt-14">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <p className="text-burgundy text-[11px] font-medium tracking-[0.26em] uppercase">
              Curated Pairings
            </p>
            <h2 className="font-display text-charcoal mt-1 text-2xl sm:text-3xl">
              You May Also Love
            </h2>
          </div>
          <Link
            href="/collections/all"
            className="editorial-link text-burgundy text-xs font-medium tracking-[0.18em] uppercase"
          >
            View All
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
          {related.map((item: Product, idx: number) => (
            <ProductCard key={item.id} product={item} index={idx} />
          ))}
        </div>
      </section>
    </>
  );
}

export default function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <div className="py-10 sm:py-14 lg:py-16">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <Suspense
          fallback={
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <ProductCardSkeleton />
              </div>
              <div className="lg:col-span-5">
                <ProductCardSkeleton />
              </div>
            </div>
          }
        >
          <ProductContent params={params} />
        </Suspense>
      </div>
    </div>
  );
}
