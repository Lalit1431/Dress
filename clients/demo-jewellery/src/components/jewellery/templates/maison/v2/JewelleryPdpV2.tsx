"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Heart, MessageCircle, ShoppingBag } from "lucide-react";
import { useBrand, useFeatures, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useJewelleryLocale } from "@/components/jewellery/shared/JewelleryLocaleContext";
import { buildProductWhatsAppUrl, cn, formatINR } from "@/lib/utils";
import type { RuntimeProduct } from "@/lib/storefront/public-api";
import type { Product } from "@/types";

export function JewelleryPdpV2({ product }: { product: Product }) {
  const { isDemoMode } = usePlatform();
  const { brand } = useBrand();
  const { hasFeature } = useFeatures();
  const { addToCart, isInWishlist, toggleWishlist, isHydrated } = useStore();
  const { locale, copy } = useJewelleryLocale();

  const canCart = hasFeature("shoppingCart");
  const canWishlist = hasFeature("wishlist");
  const wishlisted = isHydrated && canWishlist && isInWishlist(product.id);

  const [activeImage, setActiveImage] = useState(0);
  const [selectedColor, setSelectedColor] = useState(product.colors[0]);
  const [selectedSize, setSelectedSize] = useState(product.sizes[0]);

  const showPricesGlobal = brand.homepage.jewelleryTemplate?.showPrices !== false;
  const shouldShowPrice = showPricesGlobal && !product.hidePrice && product.price > 0;

  const displayName = locale === "mr" && product.nameMr ? product.nameMr : product.name;
  const displayCategory =
    locale === "mr" && product.categoryMr ? product.categoryMr : product.category;
  const displayDesc =
    locale === "mr" && product.shortDescriptionMr
      ? product.shortDescriptionMr
      : product.shortDescription;

  const whatsappUrl = buildProductWhatsAppUrl({
    productName: product.name,
    productCode: product.code,
    productSlug: product.slug,
    selectedSize,
    selectedColor: selectedColor?.name,
    origin: isHydrated ? window.location.origin : brand.seo.baseUrl,
    brandName: brand.businessName,
    whatsappDigits: brand.contact.whatsappDigits,
  });

  return (
    <div className="grid gap-10 lg:grid-cols-12 lg:gap-14">
      {/* Left Gallery & Video Support */}
      <div className="lg:col-span-7">
        <div className="grid gap-4 sm:grid-cols-12">
          <div className="order-2 flex gap-3 sm:order-1 sm:col-span-2 sm:flex-col">
            {product.images.map((img, idx) => (
              <button
                key={`${img}-${idx}`}
                type="button"
                onClick={() => setActiveImage(idx)}
                className={cn(
                  "relative aspect-square w-20 cursor-pointer overflow-hidden rounded-lg border transition-all sm:w-full",
                  activeImage === idx
                    ? "border-burgundy ring-1 ring-burgundy"
                    : "border-gold/35 opacity-75 hover:opacity-100"
                )}
              >
                <Image
                  src={img}
                  alt={`${displayName} thumbnail ${idx + 1}`}
                  fill
                  sizes="120px"
                  className="object-cover object-center"
                />
              </button>
            ))}
          </div>

          <div className="order-1 sm:order-2 sm:col-span-10">
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl border border-gold/45 bg-[#F5EBDD]">
              {product.videoUrl && activeImage === 0 ? (
                <video
                  src={product.videoUrl}
                  controls
                  playsInline
                  poster={product.images[0]}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Image
                  src={product.images[activeImage] ?? product.images[0]}
                  alt={displayName}
                  fill
                  priority
                  sizes="(max-width: 1024px) 92vw, 50vw"
                  className="object-cover object-center"
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right Consultation & Piece Info */}
      <div className="flex flex-col gap-5 lg:col-span-5">
        <Link
          href={buildCollectionHref("all", { isDemoMode })}
          className="inline-flex self-start items-center gap-1.5 text-xs font-semibold tracking-wider text-burgundy uppercase hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{copy.pdp.backToCollection}</span>
        </Link>

        <div>
          <p className="text-[11px] font-semibold tracking-[0.26em] text-burgundy uppercase">
            {displayCategory} · {copy.pdp.codeLabel}: {product.code}
          </p>
          <h1 className="font-display mt-2 text-3xl font-normal text-charcoal sm:text-4xl">
            {displayName}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="text-lg font-medium text-burgundy">
              {shouldShowPrice
                ? formatINR(product.price, brand.currency)
                : copy.pdp.priceOnEnquiry}
            </p>
            {(product as RuntimeProduct).inStock !== undefined ? (
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                  (product as RuntimeProduct).inStock
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-rose-50 text-rose-800"
                )}
              >
                {(product as RuntimeProduct).inStock
                  ? `In Stock (${(product as RuntimeProduct).availableQuantity ?? 0})`
                  : "Out of Stock"}
              </span>
            ) : null}
          </div>
        </div>

        <p className="text-sm leading-relaxed text-[#5C4B4E] sm:text-base">{displayDesc}</p>

        {product.isDemoAsset ? (
          <div className="rounded-lg border border-gold/45 bg-ivory p-3.5 text-xs text-[#5C4B4E]">
            {copy.pdp.demoNotice}
          </div>
        ) : null}

        {/* Finish / Color */}
        {product.colors.length > 0 ? (
          <div>
            <p className="text-xs font-semibold tracking-wider text-charcoal uppercase">
              {copy.pdp.finishLabel}:{" "}
              <span className="font-normal text-[#5C4B4E]">{selectedColor?.name}</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {product.colors.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setSelectedColor(c)}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs",
                    selectedColor?.name === c.name
                      ? "border-burgundy bg-burgundy text-ivory"
                      : "border-gold/45 bg-white text-charcoal"
                  )}
                >
                  <span
                    className="h-3 w-3 rounded-full border border-black/15"
                    style={{ backgroundColor: c.hex }}
                  />
                  <span>{c.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* Fit / Size */}
        {product.sizes.length > 0 ? (
          <div>
            <p className="text-xs font-semibold tracking-wider text-charcoal uppercase">
              {copy.pdp.variantLabel}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {product.sizes.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSelectedSize(s)}
                  className={cn(
                    "cursor-pointer rounded-md border px-3.5 py-1.5 text-xs font-medium",
                    selectedSize === s
                      ? "border-burgundy bg-burgundy text-ivory"
                      : "border-gold/45 bg-white text-charcoal"
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* Primary WhatsApp CTA */}
        <div className="flex flex-wrap gap-3 pt-2">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-md bg-burgundy px-6 py-3 text-xs font-semibold tracking-[0.16em] text-ivory uppercase transition-colors hover:bg-burgundy"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>{copy.pdp.enquireBtn}</span>
          </a>

          {canCart ? (
            <button
              type="button"
              onClick={() =>
                addToCart(product, {
                  size: selectedSize ?? "Standard",
                  color: selectedColor ?? { name: "Default", hex: "#C5A059" },
                })
              }
              className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-md border border-gold bg-gold px-5 py-3 text-xs font-semibold tracking-[0.14em] text-charcoal uppercase"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>Add to Bag</span>
            </button>
          ) : null}

          {canWishlist ? (
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-label="Toggle wishlist"
              className="inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-md border border-gold/50 bg-white text-burgundy"
            >
              <Heart className={cn("h-4 w-4", wishlisted && "fill-current")} />
            </button>
          ) : null}
        </div>

        {/* Details List */}
        {product.craftDetails.length > 0 ? (
          <div className="border-t border-gold/30 pt-4">
            <h2 className="text-xs font-semibold tracking-[0.18em] text-burgundy uppercase">
              {copy.pdp.craftTitle}
            </h2>
            <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#5C4B4E]">
              {product.craftDetails.map((line) => (
                <li key={line}>• {line}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
