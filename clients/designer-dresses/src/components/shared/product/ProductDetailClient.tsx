"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, Heart, MessageCircle, Minus, Plus, ShoppingBag, Globe, Sparkles, ZoomIn } from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand, useFeatures, usePackage } from "@/components/shared/providers/PlatformProvider";
import { buildCareHref } from "@/lib/routing/storefront-routes";
import { buildProductWhatsAppUrl, cn, formatINR } from "@/lib/utils";
import { Button } from "@/components/shared/ui/Button";
import { OverrideSlotRenderer } from "@/lib/templates/component-registry";
import { DEFAULT_FALLBACK_IMAGE, type RuntimeProduct } from "@/lib/storefront/public-api";
import {
  resolveColorGalleryImages,
  resolveProductPriceDisplay,
  resolveProductVariantState,
} from "@/lib/storefront/variant-selection";
import type { Product, ProductColorSwatch } from "@/types";

function isLightHexColor(hex: string): boolean {
  const cleaned = hex.trim().replace(/^#/, "");
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return false;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 180;
}

export function ProductDetailClient({ product }: { product: Product }) {
  const { addToCart, isInWishlist, toggleWishlist, isHydrated } = useStore();
  const { brand } = useBrand();
  const { hasFeature } = useFeatures();
  const { isDemoMode, businessMode } = usePackage();

  const canCart = hasFeature("shoppingCart");
  const canWishlist = hasFeature("wishlist");
  const showPrices =
    businessMode !== "catalogue_only" &&
    brand.homepage.jewelleryTemplate?.showPrices !== false;
  const runtimeProduct = product as RuntimeProduct;
  const hidePrice = !showPrices || Boolean(runtimeProduct.hidePrice) || product.price <= 0;
  const hasWhatsapp = Boolean(brand.contact.whatsappDigits?.trim());
  const canWhatsapp = (hasFeature("whatsappOrdering") || hasFeature("whatsappEnquiry")) && hasWhatsapp;

  const [activeImage, setActiveImage] = useState(0);
  const [selectedColor, setSelectedColor] = useState<ProductColorSwatch | null>(
    product.colors[0] ?? null
  );
  const [selectedSize, setSelectedSize] = useState<string | null>(product.sizes[0] ?? null);
  const [quantity, setQuantity] = useState(1);
  const [isZoomActive, setIsZoomActive] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number }>({ x: 50, y: 50 });

  const { matchedVariant, availableQuantity, isOutOfStock, isSizeAvailable, variants } =
    resolveProductVariantState(product, selectedSize, selectedColor);

  const { price: effectivePrice, originalPrice: effectiveOriginalPrice, discountPct: discountPercentage } =
    resolveProductPriceDisplay(product, matchedVariant);

  const maxQuantity = availableQuantity !== null ? Math.max(1, availableQuantity) : 99;
  const displayQuantity = Math.min(Math.max(1, quantity), maxQuantity);

  const wishlisted = isHydrated && canWishlist && isInWishlist(product.id);
  const origin = isHydrated ? window.location.origin : brand.seo.baseUrl;
  const displayImages = resolveColorGalleryImages(
    product,
    selectedColor,
    matchedVariant,
    DEFAULT_FALLBACK_IMAGE
  );
  const safeActiveImage = activeImage < displayImages.length ? activeImage : 0;

  const handleSelectColor = (color: ProductColorSwatch) => {
    setSelectedColor(color);
    setActiveImage(0);
    // Keep selectedSize only if valid for the newly chosen colour when variants exist
    if (variants.length > 0 && selectedSize) {
      const stillValid = variants.some(
        (v) =>
          v.colorName.trim().toLowerCase() === color.name.trim().toLowerCase() &&
          v.size.trim().toLowerCase() === selectedSize.trim().toLowerCase() &&
          v.inStock &&
          v.availableQuantity > 0
      );
      if (!stillValid) {
        setSelectedSize(null);
      }
    }
  };

  const whatsappUrl = canWhatsapp
    ? buildProductWhatsAppUrl({
        productName: product.name,
        productCode: product.code,
        variantSku: matchedVariant?.sku,
        productSlug: product.slug,
        selectedSize: selectedSize ?? undefined,
        selectedColor: selectedColor?.name,
        origin,
        brandName: brand.businessName,
        whatsappDigits: brand.contact.whatsappDigits,
        isDemoMode,
      })
    : null;

  const hideEffectivePrice = hidePrice;
  const canAddVariant =
    !isOutOfStock && (product.sizes.length === 0 || Boolean(selectedSize));

  return (
    <OverrideSlotRenderer
      slot="ProductDetailLayout"
      slotProps={{ product }}
      fallback={
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-14">
          {/* Left Gallery */}
          <div className="lg:col-span-7">
            <div className="grid gap-4 sm:grid-cols-12">
              {displayImages.length > 1 ? (
                <div className="order-2 flex gap-3 sm:order-1 sm:col-span-2 sm:flex-col">
                  {displayImages.map((img, idx) => (
                    <button
                      key={`${img}-${idx}`}
                      type="button"
                      onClick={() => setActiveImage(idx)}
                      aria-label={`View photograph ${idx + 1} of ${product.name}`}
                      className={cn(
                        "relative aspect-[3/4] w-20 cursor-pointer overflow-hidden border transition-all sm:w-full",
                        activeImage === idx || safeActiveImage === idx
                          ? "border-burgundy ring-burgundy ring-1"
                          : "border-gold/25 opacity-75 hover:opacity-100"
                      )}
                    >
                      <Image
                        src={img}
                        alt={`${product.name} thumbnail ${idx + 1}`}
                        fill
                        sizes="120px"
                        className="object-cover object-top"
                      />
                    </button>
                  ))}
                </div>
              ) : null}

              <div className={cn("order-1 sm:order-2", displayImages.length > 1 ? "sm:col-span-10" : "sm:col-span-12")}>
                <div
                  className="border-gold/30 bg-ivory-muted relative aspect-[3/4] w-full overflow-hidden border"
                  onMouseMove={(e) => {
                    if (!isZoomActive) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
                    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
                    setZoomOrigin({ x, y });
                  }}
                  onMouseLeave={() => setIsZoomActive(false)}
                >
                  <Image
                    src={displayImages[safeActiveImage] ?? displayImages[0]}
                    alt={product.name}
                    fill
                    preload
                    fetchPriority="high"
                    sizes="(max-width: 1024px) 95vw, 48vw"
                    style={
                      isZoomActive
                        ? { transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`, transform: "scale(1.65)" }
                        : undefined
                    }
                    className="object-cover object-top transition-transform duration-200"
                  />
                  {product.isNewArrival ? (
                    <span className="bg-deep-burgundy text-ivory absolute top-4 left-4 px-3 py-1 text-[10px] font-medium tracking-[0.22em] uppercase">
                      New Arrival
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setIsZoomActive((z) => !z)}
                    aria-label={isZoomActive ? "Disable image zoom" : "Zoom product image"}
                    className="border-gold/40 bg-ivory/90 text-charcoal hover:border-burgundy hover:text-burgundy absolute right-4 bottom-4 flex h-9 w-9 cursor-pointer items-center justify-center border backdrop-blur-xs"
                  >
                    <ZoomIn className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Purchase & Enquiry Panel */}
          <div className="lg:col-span-5">
            <div className="border-gold/25 sticky top-28 border bg-white p-6 sm:p-8">
              <p className="text-burgundy text-[11px] font-medium tracking-[0.26em] uppercase">
                {product.category}
                {matchedVariant?.sku
                  ? ` · SKU ${matchedVariant.sku}`
                  : product.code
                    ? ` · Code ${product.code}`
                    : ""}
              </p>

              <h1 className="font-display text-charcoal mt-2 text-3xl leading-tight font-normal sm:text-4xl">
                {product.name}
              </h1>
              {product.metalPurity ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {product.jewelleryLine ? (
                    <span className="border-gold/45 bg-ivory text-burgundy border px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.18em] uppercase">
                      {product.jewelleryLine === "luxury" ? "Luxury Line" : "Fashion Line"}
                    </span>
                  ) : null}
                  <span className="text-muted-text text-xs font-medium">{product.metalPurity}</span>
                </div>
              ) : null}

              <div className="border-gold/20 mt-4 flex flex-wrap items-baseline gap-3 border-b pb-5">
                {hideEffectivePrice ? (
                  <span className="font-display text-burgundy text-xl">
                    Price on Request
                  </span>
                ) : (
                  <>
                    <span className="font-display text-charcoal text-2xl">
                      {formatINR(effectivePrice, brand.currency)}
                    </span>
                    {effectiveOriginalPrice && effectiveOriginalPrice > effectivePrice ? (
                      <span className="text-muted-text text-sm line-through">
                        {formatINR(effectiveOriginalPrice, brand.currency)}
                      </span>
                    ) : null}
                    {discountPercentage > 0 ? (
                      <span className="bg-burgundy/10 text-burgundy px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] uppercase">
                        Save {discountPercentage}%
                      </span>
                    ) : null}
                    {product.isDemoPrice ? (
                      <span className="text-muted-text text-[10px] tracking-[0.18em] uppercase">
                        Sample Demonstration Price ({brand.currency.code})
                      </span>
                    ) : null}
                  </>
                )}
              </div>

              {/* Live stock status */}
              <div className="mt-4">
                {isOutOfStock ? (
                  <span className="inline-block border border-rose-300 bg-rose-50 px-3 py-1 text-[10px] font-semibold tracking-[0.18em] text-rose-700 uppercase">
                    Out of Stock
                  </span>
                ) : availableQuantity !== null ? (
                  <span className="inline-block border border-emerald-300 bg-emerald-50 px-3 py-1 text-[10px] font-semibold tracking-[0.18em] text-emerald-800 uppercase">
                    In Stock · {availableQuantity} available
                  </span>
                ) : null}
              </div>

              {product.shortDescription ? (
                <p className="text-muted-text mt-4 text-sm leading-relaxed">
                  {product.shortDescription}
                </p>
              ) : null}

              {/* Colour Selection */}
              {product.colors.length > 0 && selectedColor ? (
                <div className="mt-6">
                  <p className="text-charcoal text-[11px] font-semibold tracking-[0.18em] uppercase">
                    Colour: <span className="text-muted-text font-normal">{selectedColor.name}</span>
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    {product.colors.map((color) => {
                      const isSelected =
                        selectedColor.name.trim().toLowerCase() === color.name.trim().toLowerCase();
                      const isLight = isLightHexColor(color.hex);
                      return (
                        <button
                          key={color.name}
                          type="button"
                          onClick={() => handleSelectColor(color)}
                          aria-label={`Select colour ${color.name}`}
                          aria-pressed={isSelected}
                          title={color.name}
                          className={cn(
                            "relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition-all",
                            isSelected
                              ? "border-burgundy ring-burgundy/30 ring-2 ring-offset-2"
                              : "border-charcoal/25 hover:border-burgundy/60"
                          )}
                          style={{ backgroundColor: color.hex }}
                        >
                          {isSelected ? (
                            <Check
                              className={cn(
                                "h-4 w-4",
                                isLight ? "text-charcoal" : "text-white drop-shadow"
                              )}
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Size Selection */}
              {product.sizes.length > 0 ? (
                <div className="mt-6">
                  <div className="flex items-center justify-between">
                    <p className="text-charcoal text-[11px] font-semibold tracking-[0.18em] uppercase">
                      Select Size:{" "}
                      <span className="text-muted-text font-normal">{selectedSize ?? "Select"}</span>
                    </p>
                    <Link
                      href={buildCareHref("size-guide", { isDemoMode })}
                      className="text-burgundy text-[11px] tracking-[0.16em] uppercase underline-offset-4 hover:underline"
                    >
                      Size Guide
                    </Link>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {product.sizes.map((size) => {
                      const active = selectedSize === size;
                      const sizeInStock = isSizeAvailable(size);
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setSelectedSize(size)}
                          className={cn(
                            "min-w-12 cursor-pointer border px-3.5 py-2 text-xs font-medium tracking-wider transition-colors",
                            active
                              ? "border-burgundy bg-burgundy text-ivory"
                              : sizeInStock
                                ? "border-charcoal/20 bg-ivory/40 text-charcoal hover:border-burgundy"
                                : "border-charcoal/15 bg-ivory/20 text-muted-text line-through opacity-70 hover:border-burgundy"
                          )}
                        >
                          {size}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Quantity Selector */}
              {canCart && !isOutOfStock ? (
                <div className="mt-6 flex items-center gap-4">
                  <p className="text-charcoal text-[11px] font-semibold tracking-[0.18em] uppercase">
                    Quantity
                  </p>
                  <div className="border-charcoal/25 inline-flex items-center border">
                    <button
                      type="button"
                      onClick={() => setQuantity(Math.max(1, displayQuantity - 1))}
                      disabled={displayQuantity <= 1}
                      aria-label="Decrease quantity"
                      className="text-charcoal hover:text-burgundy flex h-9 w-9 cursor-pointer items-center justify-center disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-8 text-center text-xs font-semibold text-charcoal">
                      {displayQuantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity(Math.min(maxQuantity, displayQuantity + 1))}
                      disabled={displayQuantity >= maxQuantity}
                      aria-label="Increase quantity"
                      className="text-charcoal hover:text-burgundy flex h-9 w-9 cursor-pointer items-center justify-center disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Primary Actions */}
              <div className="mt-8 space-y-3">
                {canCart || canWishlist ? (
                  <div className="flex gap-3">
                    {canCart ? (
                      <Button
                        type="button"
                        size="lg"
                        className="flex-1"
                        disabled={!canAddVariant}
                        onClick={() => {
                          if (!canAddVariant) return;
                          addToCart(
                            {
                              ...product,
                              price: effectivePrice,
                              originalPrice: effectiveOriginalPrice,
                              images: [displayImages[0], ...displayImages.slice(1)],
                            },
                            {
                              size: selectedSize ?? undefined,
                              color: selectedColor ?? undefined,
                              quantity: displayQuantity,
                            }
                          );
                        }}
                      >
                        <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {isOutOfStock
                            ? "Out of Stock"
                            : product.sizes.length > 0 && !selectedSize
                              ? "Select Size"
                              : "Add to Bag"}
                        </span>
                      </Button>
                    ) : null}
                    {canWishlist ? (
                      <button
                        type="button"
                        onClick={() => toggleWishlist(product.id)}
                        aria-label={wishlisted ? "Remove from wishlist" : "Save to wishlist"}
                        className={cn(
                          "flex h-12 w-12 cursor-pointer items-center justify-center border transition-colors",
                          wishlisted
                            ? "border-burgundy bg-burgundy/10 text-burgundy"
                            : "border-charcoal/25 text-charcoal hover:border-burgundy hover:text-burgundy"
                        )}
                      >
                        <Heart className={cn("h-5 w-5", wishlisted && "fill-current")} />
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {whatsappUrl ? (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      "flex h-12 w-full items-center justify-center gap-2 px-6 text-xs font-medium tracking-[0.18em] uppercase transition-colors",
                      canCart
                        ? "border-burgundy/40 bg-ivory/60 text-burgundy hover:bg-burgundy hover:text-ivory border"
                        : "bg-burgundy text-ivory hover:bg-deep-burgundy"
                    )}
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Enquire on WhatsApp</span>
                  </a>
                ) : null}
              </div>

              {/* Craft & Fabric Details */}
              {(product.craftDetails.length > 0 || product.fabric || product.deliveryNote) ? (
                <div className="border-gold/20 text-muted-text mt-8 space-y-4 border-t pt-6 text-xs leading-relaxed">
                  {product.craftDetails.length > 0 ? (
                    <div>
                      <h2 className="text-charcoal text-[11px] font-semibold tracking-[0.2em] uppercase">
                        {brand.industry === "jewellery" || product.jewelleryLine
                          ? "Piece & Purity Highlights"
                          : "Ensemble Highlights"}
                      </h2>
                      <ul className="mt-2.5 space-y-1.5">
                        {product.craftDetails.map((detail) => (
                          <li key={detail} className="flex items-start gap-2">
                            <Sparkles
                              className="text-gold mt-0.5 h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{detail}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {(product.fabric || product.deliveryNote) ? (
                    <div className="border-gold/15 flex items-start gap-2.5 border-t pt-4">
                      <Globe className="text-burgundy mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <div>
                        {product.fabric ? (
                          <p className="text-charcoal font-medium">
                            {brand.industry === "jewellery" || product.jewelleryLine
                              ? `Craft & Metal: ${product.fabric}`
                              : `Fabric: ${product.fabric}`}
                          </p>
                        ) : null}
                        {product.deliveryNote ? <p className="mt-0.5">{product.deliveryNote}</p> : null}
                      </div>
                    </div>
                  ) : null}

                  {product.publicCustomFields && product.publicCustomFields.length > 0 ? (
                    <div className="border-gold/15 border-t pt-4">
                      <h2 className="text-charcoal text-[11px] font-semibold tracking-[0.2em] uppercase">
                        Additional Product Details
                      </h2>
                      <dl className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {product.publicCustomFields.map((cf) => (
                          <div key={cf.fieldKey} className="border-gold/20 rounded border bg-white/60 px-3 py-2">
                            <dt className="text-[10px] font-semibold tracking-[0.14em] text-muted-text uppercase">
                              {cf.label}
                            </dt>
                            <dd className="text-charcoal mt-0.5 text-xs font-medium">
                              {Array.isArray(cf.value)
                                ? cf.value.join(", ")
                                : typeof cf.value === "boolean"
                                  ? cf.value
                                    ? "Yes"
                                    : "No"
                                  : String(cf.value)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      }
    />
  );
}
