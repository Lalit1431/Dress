import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { activeClientConfig } from "@/config/active-client";
import { APP_CONFIG } from "@/config/app.config";
import {
  demoJewelleryCategories,
  demoJewelleryOccasions,
} from "@/client/categories";
import type { CategoryItem, OccasionItem } from "@/types";
import { LegacyRouteRedirect } from "@/components/shared/LegacyRouteRedirect";
import {
  assertStorefrontFeature,
  getStorefrontForCurrentRequest,
  queryStorefrontCollection,
} from "@/lib/storefront/tenant-data";
import { CollectionCatalogClient } from "@/components/shared/product/CollectionCatalogClient";
import { ProductCardSkeleton } from "@/components/shared/ui/Skeleton";

const STATIC_COLLECTION_SLUGS = Array.from(new Set(["all", "new-arrivals", "best-sellers", ...activeClientConfig.categories.map((c) => c.slug), ...activeClientConfig.occasions.map((o) => o.slug)]));

export function generateStaticParams() {
  return STATIC_COLLECTION_SLUGS.map((slug) => ({ slug }));
}

function resolveCollectionData(
  storefront: NonNullable<Awaited<ReturnType<typeof getStorefrontForCurrentRequest>>>,
  slug: string
) {
  const demoJewelleryCat =
    storefront.mode === "demo"
      ? demoJewelleryCategories.find((c: CategoryItem) => c.slug === slug)
      : undefined;

  if (demoJewelleryCat) {
    return {
      title: demoJewelleryCat.title,
      subtitle: demoJewelleryCat.subtitle,
      items: activeClientConfig.products.filter((p) => p.categorySlug === slug),
      filtersApplied: false,
      isDemoJewelleryCollection: true,
    };
  }

  const demoJewelleryOcc =
    storefront.mode === "demo"
      ? demoJewelleryOccasions.find((o: OccasionItem) => o.slug === slug)
      : undefined;

  if (demoJewelleryOcc) {
    return {
      title: demoJewelleryOcc.title,
      subtitle: demoJewelleryOcc.description,
      items: activeClientConfig.products.filter((p) => p.occasion.includes(slug)),
      filtersApplied: false,
      isDemoJewelleryCollection: true,
    };
  }

  return {
    ...queryStorefrontCollection(storefront, { slug }),
    isDemoJewelleryCollection: false,
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  if (APP_CONFIG.mode === "production") {
    return { title: "Collections" };
  }
  const { slug } = await params;
  const storefront = await getStorefrontForCurrentRequest();
  if (!storefront) {
    return { title: "Collection Not Found" };
  }
  const collection = resolveCollectionData(storefront, slug);
  return {
    title: collection.title,
    description: collection.subtitle,
  };
}

async function CollectionContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (APP_CONFIG.mode === "production") {
    return <LegacyRouteRedirect targetBase="/collections" slug={slug} />;
  }
  const storefront = await getStorefrontForCurrentRequest();
  if (!storefront) {
    notFound();
  }

  const featureCheck = assertStorefrontFeature(storefront, "productCatalogue");
  if (!featureCheck.ok) {
    notFound();
  }

  const collection = resolveCollectionData(storefront, slug);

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
          {collection.isDemoJewelleryCollection
            ? activeClientConfig.brand.businessName
            : storefront.brand.businessName}
        </p>
        <h1 className="font-display text-charcoal mt-2 text-3xl font-normal sm:text-4xl lg:text-5xl">
          {collection.title}
        </h1>
        <p className="font-editorial text-muted-text mt-3 text-lg italic sm:text-xl">
          {collection.subtitle}
        </p>
        <p className="text-muted-text mt-2 text-[11px] tracking-[0.16em] uppercase">
          {collection.isDemoJewelleryCollection ||
          storefront.brand.industry === "jewellery"
            ? storefront.mode === "demo"
              ? "Sample bridal catalogue · Direct WhatsApp enquiry"
              : "Curated bridal catalogue · Direct WhatsApp enquiry"
            : storefront.mode === "demo"
              ? "Sample demonstration pricing in INR · Worldwide Shipping Available"
              : `Prices in ${storefront.brand.currency.code} · Concierge Assistance Available`}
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
