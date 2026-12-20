"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Heart, MessageCircle, Play, ShoppingBag } from "lucide-react";
import { useBrand, useFeatures, usePackage } from "@/components/shared/providers/PlatformProvider";
import { buildProductHref } from "@/lib/routing/storefront-routes";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useJewelleryLocale } from "@/components/jewellery/shared/JewelleryLocaleContext";
import { buildProductWhatsAppUrl, cn, formatINR } from "@/lib/utils";
import type { RuntimeProduct } from "@/lib/storefront/public-api";
import type { Product } from "@/types";

export function JewelleryProductCardV2({ product }: { product: Product }) {
  const { brand } = useBrand();
  const { hasFeature } = useFeatures();
  const { isDemoMode } = usePackage();
  const { addToCart, isInWishlist, toggleWishlist, isHydrated } = useStore();
  const { locale, copy } = useJewelleryLocale();
  const [selectedColor] = useState(product.colors[0]);

  const canCart = hasFeature("shoppingCart");
  const canWishlist = hasFeature("wishlist");
  const wishlisted = isHydrated && canWishlist && isInWishlist(product.id);

  const showPricesGlobal = brand.homepage.jewelleryTemplate?.showPrices !== false;
  const shouldShowPrice = showPricesGlobal && !product.hidePrice && product.price > 0;

  const displayName = locale === "mr" && product.nameMr ? product.nameMr : product.name;
  const displayCategory =
    locale === "mr" && product.categoryMr ? product.categoryMr : product.category;

  const whatsappUrl = buildProductWhatsAppUrl({
    productName: product.name,
    productCode: product.code,
    productSlug: product.slug,
    selectedSize: product.sizes[0],
    selectedColor: selectedColor?.name,
    origin: isHydrated ? window.location.origin : brand.seo.baseUrl,
    brandName: brand.businessName,
    whatsappDigits: brand.contact.whatsappDigits,
  });

  return (
    <article
      data-product-card-mode="jewellery-v2"
      className="group flex flex-col overflow-hidden rounded-xl border border-gold/35 bg-white transition-all duration-300 hover:-translate-y-1 hover:border-burgundy hover:shadow-lg"
    >
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#F5EBDD]">
        <Link href={buildProductHref(product.slug, { isDemoMode })} className="block h-full w-full">
          <Image
            src={product.images[0]}
            alt={displayName}
            fill
            sizes="(max-width: 640px) 48vw, (max-width: 1024px) 31vw, 23vw"
            className="object-cover object-center transition-transform duration-500 group-hover:scale-105"
          />
        </Link>

        <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
          <span className="rounded bg-burgundy/90 px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider text-ivory">
            {product.code}
          </span>
          {product.isDemoAsset ? (
            <span className="rounded bg-charcoal/75 px-2 py-0.5 text-[10px] font-medium text-gold-light">
              {copy.catalogue.demoBadge}
            </span>
          ) : null}
        </div>

        {product.videoUrl ? (
          <span className="pointer-events-none absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-burgundy/90 px-2 py-0.5 text-[10px] font-semibold text-ivory">
            <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
            <span>{copy.catalogue.videoBadge}</span>
          </span>
        ) : null}

        {canWishlist ? (
          <button
            type="button"
            onClick={() => toggleWishlist(product.id)}
            aria-label={wishlisted ? "Remove from wishlist" : "Add to wishlist"}
            className={cn(
              "absolute right-2.5 bottom-2.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border transition-colors",
              wishlisted
                ? "border-burgundy bg-burgundy text-ivory"
                : "border-gold/45 bg-white/90 text-charcoal hover:border-burgundy"
            )}
          >
            <Heart className={cn("h-3.5 w-3.5", wishlisted && "fill-current")} />
          </button>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.2em] text-burgundy uppercase">
            {displayCategory}
          </p>
          <Link href={buildProductHref(product.slug, { isDemoMode })} className="mt-1 block">
            <h3 className="font-display line-clamp-2 text-base leading-snug font-medium text-charcoal group-hover:text-burgundy">
              {displayName}
            </h3>
          </Link>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-burgundy">
              {shouldShowPrice
                ? formatINR(product.price, brand.currency)
                : copy.catalogue.priceOnEnquiry}
            </p>
            {(product as RuntimeProduct).inStock === false ? (
              <span className="text-[10px] font-semibold text-rose-700">Out of stock</span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-burgundy px-3 py-2 text-[11px] font-semibold tracking-[0.12em] text-ivory uppercase transition-colors hover:bg-burgundy"
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.catalogue.enquireBtn}</span>
          </a>

          {canCart ? (
            <button
              type="button"
              onClick={() =>
                addToCart(product, {
                  size: product.sizes[0] ?? "Standard",
                  color: selectedColor ?? { name: "Default", hex: "#C5A059" },
                })
              }
              className="inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-md border border-gold px-3 py-1.5 text-[11px] font-semibold tracking-[0.12em] text-burgundy uppercase hover:bg-ivory"
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add to Bag</span>
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
