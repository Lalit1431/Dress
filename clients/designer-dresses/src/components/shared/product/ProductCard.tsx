"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Eye, Heart, MessageCircle, ShoppingBag } from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand, useFeatures, usePackage } from "@/components/shared/providers/PlatformProvider";
import { OverrideSlotRenderer } from "@/lib/templates/component-registry";
import { buildProductHref } from "@/lib/routing/storefront-routes";
import { DEFAULT_FALLBACK_IMAGE, type RuntimeProduct } from "@/lib/storefront/public-api";
import {
  resolveListingCardImages,
  resolveProductPriceDisplay,
  resolveProductVariantState,
} from "@/lib/storefront/variant-selection";
import { buildProductWhatsAppUrl, cn, formatINR } from "@/lib/utils";
import type { Product, ProductColorSwatch } from "@/types";

interface ProductCardProps {
  product: Product;
  showNewBadge?: boolean;
  index?: number;
}

export function ProductCard({ product, showNewBadge = false, index = 0 }: ProductCardProps) {
  const { addToCart, openQuickView, isInWishlist, toggleWishlist, isHydrated } = useStore();
  const { brand } = useBrand();
  const { hasFeature } = useFeatures();
  const { isDemoMode, businessMode } = usePackage();
  const [selectedColor, setSelectedColor] = useState<ProductColorSwatch | null>(
    product.colors[0] ?? null
  );
  const [hasExplicitColorChoice, setHasExplicitColorChoice] = useState(false);
  const prefersReduced = useReducedMotion();

  const canCart = hasFeature("shoppingCart");
  const canWishlist = hasFeature("wishlist");
  const canQuickView = hasFeature("productQuickView");
  const canMotion = hasFeature("gsapAnimations");
  const showPrices =
    businessMode !== "catalogue_only" &&
    brand.homepage.jewelleryTemplate?.showPrices !== false;

  const runtimeProduct = product as RuntimeProduct;
  const hidePrice = !showPrices || Boolean(runtimeProduct.hidePrice) || product.price <= 0;
  const { matchedVariant, isOutOfStock } = resolveProductVariantState(
    product,
    product.sizes[0] ?? null,
    selectedColor
  );
  const { price: effectivePrice, originalPrice: effectiveOriginalPrice, minPrice, maxPrice, hasPriceRange } =
    resolveProductPriceDisplay(product, matchedVariant);

  const wishlisted = isHydrated && canWishlist && isInWishlist(product.id);
  const displayImages = resolveListingCardImages(
    product,
    hasExplicitColorChoice ? selectedColor : null,
    matchedVariant,
    DEFAULT_FALLBACK_IMAGE
  );
  const secondaryImage = displayImages[1] ?? displayImages[0];

  const hasWhatsapp = Boolean(brand.contact.whatsappDigits?.trim());
  const canWhatsapp =
    (hasFeature("whatsappOrdering") || hasFeature("whatsappEnquiry")) && hasWhatsapp;
  const whatsappUrl = canWhatsapp
    ? buildProductWhatsAppUrl({
        productName: product.name,
        productCode: product.code,
        variantSku: matchedVariant?.sku,
        productSlug: product.slug,
        selectedSize: product.sizes[0],
        selectedColor: selectedColor?.name,
        origin: isHydrated ? window.location.origin : brand.seo.baseUrl,
        brandName: brand.businessName,
        whatsappDigits: brand.contact.whatsappDigits,
        isDemoMode,
      })
    : null;

  const productHref = buildProductHref(product.slug, { isDemoMode });

  // Clean, lightweight Basic Package Card
  if (!canCart && !canWishlist && !canQuickView) {
    return (
      <OverrideSlotRenderer
        slot="ProductCard"
        slotProps={{ product, showNewBadge, index }}
        fallback={
          <article
            data-product-card-mode="basic"
            className="group flex flex-col border border-gold/25 bg-white transition-shadow duration-200 hover:shadow-sm"
          >
            <Link
              href={productHref}
              className="relative aspect-[3/4] w-full overflow-hidden bg-ivory-muted"
              aria-label={`View ${product.name}`}
            >
              <Image
                src={displayImages[0]}
                alt={product.name}
                fill
                sizes="(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 24vw"
                className="object-cover object-top transition-transform duration-300 group-hover:scale-105"
              />
              {isOutOfStock ? (
                <span className="bg-charcoal/90 text-ivory absolute top-3 left-3 px-2 py-0.5 text-[9px] font-medium tracking-[0.16em] uppercase">
                  Out of Stock
                </span>
              ) : null}
            </Link>

            <div className="flex flex-1 flex-col justify-between p-3.5 sm:p-4">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-text">
                  {product.category}
                </p>
                <h3 className="mt-1 font-display text-sm leading-snug text-charcoal group-hover:text-burgundy sm:text-base">
                  <Link href={productHref}>{product.name}</Link>
                </h3>
                <p className="mt-1.5 text-sm font-medium text-charcoal">
                  {hidePrice ? "Price on Request" : formatINR(product.price, brand.currency)}
                </p>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Link
                  href={productHref}
                  className="inline-flex items-center justify-center border border-charcoal/25 px-2.5 py-2 text-[10px] font-medium uppercase tracking-[0.14em] text-charcoal transition-colors hover:border-burgundy hover:text-burgundy"
                >
                  View Details
                </Link>
                {whatsappUrl ? (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 bg-burgundy px-2.5 py-2 text-[10px] font-medium uppercase tracking-[0.14em] text-ivory transition-colors hover:bg-deep-burgundy"
                  >
                    <MessageCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>
                ) : null}
              </div>
            </div>
          </article>
        }
      />
    );
  }

  // Premium / Advanced Luxury Card
  const CardWrapper = canMotion ? motion.article : "article";
  const motionProps = canMotion
    ? {
        initial: prefersReduced ? { opacity: 1 } : { opacity: 0, y: 20 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.12 },
        transition: {
          duration: 0.55,
          delay: Math.min(index * 0.06, 0.3),
          ease: [0.22, 1, 0.36, 1] as const,
        },
      }
    : {};

  return (
    <OverrideSlotRenderer
      slot="ProductCard"
      slotProps={{ product, showNewBadge, index }}
      fallback={
        <CardWrapper
          {...motionProps}
          data-product-card-mode="premium"
          className="group flex flex-col"
        >
          {/* Image Frame */}
          <div className="border-gold/20 bg-ivory-muted relative aspect-[3/4] w-full overflow-hidden border">
            <Link
              href={productHref}
              className="relative block h-full w-full"
              aria-label={`View ${product.name}`}
            >
              {/* Primary Image */}
              <Image
                src={displayImages[0]}
                alt={product.name}
                fill
                sizes="(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 24vw"
                className="object-cover object-top transition-all duration-700 ease-out group-hover:scale-105 group-hover:opacity-0"
              />
              {/* Secondary Hover Image */}
              <Image
                src={secondaryImage}
                alt={`${product.name} alternate view`}
                fill
                sizes="(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 24vw"
                className="object-cover object-top opacity-0 transition-all duration-700 ease-out group-hover:scale-105 group-hover:opacity-100"
              />
            </Link>

            {/* Top Badges & Wishlist */}
            <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(showNewBadge || product.isNewArrival) && (
                  <span className="bg-deep-burgundy/95 text-ivory inline-block px-2.5 py-1 text-[9px] font-medium tracking-[0.2em] uppercase">
                    New Arrival
                  </span>
                )}
                {isOutOfStock ? (
                  <span className="bg-charcoal/90 text-ivory inline-block px-2.5 py-1 text-[9px] font-medium tracking-[0.18em] uppercase">
                    Out of Stock
                  </span>
                ) : null}
                {product.jewelleryLine ? (
                  <span className="border-gold/50 bg-ivory/90 text-burgundy inline-block border px-2 py-1 text-[9px] font-semibold tracking-[0.16em] uppercase backdrop-blur-xs">
                    {product.jewelleryLine === "luxury" ? "Luxury" : "Fashion"}
                  </span>
                ) : null}
              </div>

              {canWishlist ? (
                <motion.button
                  type="button"
                  whileTap={prefersReduced ? undefined : { scale: 0.85 }}
                  onClick={() => toggleWishlist(product.id)}
                  aria-label={
                    wishlisted
                      ? `Remove ${product.name} from wishlist`
                      : `Add ${product.name} to wishlist`
                  }
                  className={cn(
                    "pointer-events-auto flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border backdrop-blur-xs transition-colors sm:h-9 sm:w-9",
                    wishlisted
                      ? "border-burgundy bg-burgundy text-ivory"
                      : "border-gold/40 bg-ivory/85 text-charcoal hover:border-burgundy hover:text-burgundy"
                  )}
                >
                  <Heart
                    className={cn("h-3.5 w-3.5 sm:h-4 sm:w-4", wishlisted && "fill-current")}
                    strokeWidth={1.6}
                  />
                </motion.button>
              ) : null}
            </div>

            {/* Desktop Hover Quick Action Bar */}
            <div className="pointer-events-none absolute inset-x-3 bottom-3 hidden translate-y-2 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 lg:flex lg:gap-2">
              {canQuickView ? (
                <button
                  type="button"
                  onClick={() => openQuickView(product)}
                  className="border-gold/35 bg-ivory/95 text-charcoal hover:text-burgundy pointer-events-auto flex flex-1 cursor-pointer items-center justify-center gap-1.5 border px-3 py-2.5 text-[10px] font-medium tracking-[0.18em] uppercase backdrop-blur-xs transition-colors hover:bg-white"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Quick View</span>
                </button>
              ) : null}
              {canCart ? (
                <button
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => {
                    if (isOutOfStock) return;
                    addToCart(product, {
                      size: product.sizes[0] ?? undefined,
                      color: selectedColor ?? undefined,
                    });
                  }}
                  className={cn(
                    "pointer-events-auto flex flex-1 items-center justify-center gap-1.5 px-3 py-2.5 text-[10px] font-medium tracking-[0.18em] uppercase transition-colors",
                    isOutOfStock
                      ? "bg-charcoal/70 text-ivory/85 cursor-not-allowed"
                      : "bg-burgundy/95 text-ivory hover:bg-deep-burgundy cursor-pointer"
                  )}
                >
                  <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isOutOfStock ? "Out of Stock" : "Add to Bag"}</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Product Meta */}
          <div className="mt-3.5 flex flex-1 flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-muted-text text-[10px] font-medium tracking-[0.2em] uppercase">
                  {product.category}
                </p>
                {whatsappUrl ? (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Enquire about ${product.name} on WhatsApp`}
                    title="Enquire on WhatsApp"
                    className="text-burgundy inline-flex items-center gap-1 text-[10px] font-medium tracking-[0.14em] uppercase transition-opacity hover:opacity-75"
                  >
                    <MessageCircle className="h-3 w-3" aria-hidden="true" />
                    <span className="hidden sm:inline">WhatsApp</span>
                  </a>
                ) : null}
              </div>

              <h3 className="font-display text-charcoal group-hover:text-burgundy mt-1 text-sm leading-snug transition-colors sm:text-base">
                <Link href={productHref}>{product.name}</Link>
              </h3>
              {product.metalPurity ? (
                <p className="text-muted-text mt-0.5 line-clamp-1 text-[11px]">{product.metalPurity}</p>
              ) : null}

              <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                {hidePrice ? (
                  <span className="text-burgundy text-xs font-medium tracking-[0.06em] uppercase">
                    Price on Request
                  </span>
                ) : (
                  <>
                    <span className="text-charcoal text-sm font-medium">
                      {hasPriceRange
                        ? `${formatINR(minPrice, brand.currency)} – ${formatINR(maxPrice, brand.currency)}`
                        : formatINR(effectivePrice, brand.currency)}
                    </span>
                    {!hasPriceRange && effectiveOriginalPrice && effectiveOriginalPrice > effectivePrice ? (
                      <span className="text-muted-text text-xs line-through">
                        {formatINR(effectiveOriginalPrice, brand.currency)}
                      </span>
                    ) : null}
                    {product.isDemoPrice ? (
                      <span className="text-muted-text text-[9px] tracking-[0.14em] uppercase">
                        · Sample
                      </span>
                    ) : null}
                  </>
                )}
              </div>
            </div>

            {/* Swatches + Mobile Quick Actions */}
            <div className="mt-3 flex flex-col gap-2.5">
              {product.colors.length > 0 && selectedColor ? (
                <div className="flex items-center gap-2">
                  {product.colors.slice(0, 5).map((color) => {
                    const active = selectedColor.name === color.name;
                    return (
                      <button
                        key={color.name}
                        type="button"
                        onClick={() => {
                          setHasExplicitColorChoice(true);
                          setSelectedColor(color);
                        }}
                        aria-label={`Select ${color.name} colour for ${product.name}`}
                        title={color.name}
                        className={cn(
                          "h-4 w-4 cursor-pointer rounded-full border transition-transform",
                          active
                            ? "border-burgundy ring-burgundy ring-offset-ivory scale-110 ring-1 ring-offset-2"
                            : "border-charcoal/25 hover:scale-105"
                        )}
                        style={{ backgroundColor: color.hex }}
                      />
                    );
                  })}
                  {product.colors.length > 5 ? (
                    <span className="text-muted-text text-[10px] font-medium">
                      +{product.colors.length - 5}
                    </span>
                  ) : null}
                </div>
              ) : null}

              {/* Mobile / Tablet direct buttons */}
              <div className="grid grid-cols-2 gap-1.5 lg:hidden">
                {canQuickView ? (
                  <button
                    type="button"
                    onClick={() => openQuickView(product)}
                    className="border-charcoal/20 text-charcoal cursor-pointer border bg-white px-1.5 py-2 text-[9px] font-medium tracking-[0.06em] whitespace-nowrap uppercase sm:px-2 sm:text-[10px] sm:tracking-[0.12em]"
                  >
                    Quick View
                  </button>
                ) : null}
                {canCart ? (
                  <button
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => {
                      if (isOutOfStock) return;
                      addToCart(product, {
                        size: product.sizes[0] ?? undefined,
                        color: selectedColor ?? undefined,
                      });
                    }}
                    className={cn(
                      "px-1.5 py-2 text-[9px] font-medium tracking-[0.06em] whitespace-nowrap uppercase sm:px-2 sm:text-[10px] sm:tracking-[0.12em]",
                      isOutOfStock
                        ? "bg-charcoal/70 text-ivory/85 cursor-not-allowed"
                        : "bg-burgundy text-ivory cursor-pointer"
                    )}
                  >
                    {isOutOfStock ? "Out of Stock" : "Add to Bag"}
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </CardWrapper>
      }
    />
  );
}
