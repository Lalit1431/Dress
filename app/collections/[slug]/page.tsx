import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { categories } from "@/data/categories";
import { getProductsByCollectionSlug } from "@/data/products";
import { CollectionCatalogClient } from "@/components/product/CollectionCatalogClient";
import { ProductCardSkeleton } from "@/components/ui/Skeleton";

const STATIC_COLLECTION_SLUGS = [
  "all",
  "new-arrivals",
  "best-sellers",
  ...categories.map((c) => c.slug),
];

export function generateStaticParams() {
  return STATIC_COLLECTION_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const collection = getProductsByCollectionSlug(slug);
  return {
    title: collection.title,
    description: collection.subtitle,
  };
}

async function CollectionContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const collection = getProductsByCollectionSlug(slug);

  return (
    <>
      <nav
        aria-label="Breadcrumb"
        className="text-muted-text mb-6 flex items-center gap-1.5 text-xs"
      >
        <Link href="/" className="hover:text-burgundy">
          Home
        </Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="text-charcoal font-medium">{collection.title}</span>
      </nav>

      <header className="mb-10 max-w-2xl">
        <p className="text-burgundy text-[11px] font-medium tracking-[0.28em] uppercase">
          Designer Dresses Official
        </p>
        <h1 className="font-display text-charcoal mt-2 text-3xl font-normal sm:text-4xl lg:text-5xl">
          {collection.title}
        </h1>
        <p className="font-editorial text-muted-text mt-3 text-lg italic sm:text-xl">
          {collection.subtitle}
        </p>
        <p className="text-muted-text mt-2 text-[11px] tracking-[0.16em] uppercase">
          Sample demonstration pricing in INR · Worldwide Shipping Available
        </p>
      </header>

      <CollectionCatalogClient currentSlug={slug} initialProducts={collection.items} />
    </>
  );
}

export default function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <div className="py-10 sm:py-14 lg:py-16">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <Suspense
          fallback={
            <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
              <ProductCardSkeleton />
              <ProductCardSkeleton />
              <ProductCardSkeleton />
              <ProductCardSkeleton />
            </div>
          }
        >
          <CollectionContent params={params} />
        </Suspense>
      </div>
    </div>
  );
}
