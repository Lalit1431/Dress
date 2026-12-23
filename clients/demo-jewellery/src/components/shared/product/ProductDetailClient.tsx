"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, Heart, MessageCircle, ShoppingBag, Globe, Sparkles } from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import {
  useBrand,
  useFeatures,
  usePackage,
  usePlatform,
} from "@/components/shared/providers/PlatformProvider";
import {
  fetchPublicProductBySlug,
  mapPublicProductToProduct,
  type RuntimeProduct,
} from "@/lib/storefront/public-api";
import { JewelleryPdpV2 } from "@/components/jewellery/templates/maison/v2/JewelleryPdpV2";
import { buildProductWhatsAppUrl, cn, formatINR } from "@/lib/utils";
import { Button } from "@/components/shared/ui/Button";
import { OverrideSlotRenderer } from "@/lib/templates/component-registry";
import { buildCareHref } from "@/lib/routing/storefront-routes";
import type { Product } from "@/types";

export function ProductDetailClient({ product: initialProduct }: { product: Product }) {
  const { addToCart, isInWishlist, toggleWishlist, isHydrated } = useStore();
  const { tenantId, isProductionMode, isDemoMode, registerRuntimeProducts } = usePlatform();
  const { brand } = useBrand();
  const { hasFeature } = useFeatures();
  const { resolvedTemplate } = usePackage();

  const fetchKey = `${tenantId ?? ""}:${initialProduct.id}:${initialProduct.slug}`;
  const [hydratedState, setHydratedState] = useState<{
    key: string;
    product: RuntimeProduct;
  } | null>(null);

  useEffect(() => {
    const hasFullDetails =
      (initialProduct as RuntimeProduct).variants !== undefined;
    if (!isProductionMode || !tenantId || !initialProduct.slug || hasFullDetails) return;
    const controller = new AbortController();
    fetchPublicProductBySlug(tenantId, initialProduct.slug, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted && res.product) {
          const mapped = mapPublicProductToProduct(res.product, tenantId);
          setHydratedState({ key: fetchKey, product: mapped });
          registerRuntimeProducts([mapped]);
        }
      })
      .catch(() => {
        // Preserve current state if single-item refresh fails
      });
    return () => controller.abort();
  }, [fetchKey, initialProduct, isProductionMode, tenantId, registerRuntimeProducts]);

  const product =
    hydratedState?.key === fetchKey
      ? hydratedState.product
      : (initialProduct as RuntimeProduct);

  const canCart = hasFeature("shoppingCart");
  const canWishlist = hasFeature("wishlist");

  const [activeImage, setActiveImage] = useState(0);
  const [selectedColor, setSelectedColor] = useState(product.colors[0]);
  const [selectedSize, setSelectedSize] = useState(product.sizes[0]);

  if (
    resolvedTemplate?.templateId === "jewellery-maison" &&
    resolvedTemplate?.templateVersion === "2.0.0"
  ) {
    return (
      <OverrideSlotRenderer
        slot="ProductDetailLayout"
        slotProps={{ product }}
        fallback={<JewelleryPdpV2 product={product} />}
      />
    );
  }

  const wishlisted = isHydrated && canWishlist && isInWishlist(product.id);
  const origin = isHydrated ? window.location.origin : brand.seo.baseUrl;

  const whatsappUrl = buildProductWhatsAppUrl({
    productName: product.name,
    productCode: product.code,
    productSlug: product.slug,
    selectedSize,
    selectedColor: selectedColor.name,
    origin,
    brandName: brand.businessName,
    whatsappDigits: brand.contact.whatsappDigits,
  });

  return (
    <OverrideSlotRenderer
      slot="ProductDetailLayout"
      slotProps={{ product }}
      fallback={
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-14">
      {/* Left Gallery */}
      <div className="lg:col-span-7">
        <div className="grid gap-4 sm:grid-cols-12">
          <div className="order-2 flex gap-3 sm:order-1 sm:col-span-2 sm:flex-col">
            {product.images.map((img, idx) => (
              <button
                key={`${img}-${idx}`}
                type="button"
                onClick={() => setActiveImage(idx)}
                aria-label={`View photograph ${idx + 1} of ${product.name}`}
                className={cn(
                  "relative aspect-[3/4] w-20 cursor-pointer overflow-hidden border transition-all sm:w-full",
                  activeImage === idx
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

          <div className="order-1 sm:order-2 sm:col-span-10">
            <div className="border-gold/30 bg-ivory-muted relative aspect-[3/4] w-full overflow-hidden border">
              <Image
                src={product.images[activeImage] ?? product.images[0]}
                alt={product.name}
                fill
                preload
                fetchPriority="high"
                sizes="(max-width: 1024px) 95vw, 48vw"
                className="object-cover object-top"
              />
              {product.isNewArrival ? (
                <span className="bg-deep-burgundy text-ivory absolute top-4 left-4 px-3 py-1 text-[10px] font-medium tracking-[0.22em] uppercase">
                  New Arrival
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Right Purchase & Enquiry Panel */}
      <div className="lg:col-span-5">
        <div className="border-gold/25 sticky top-28 border bg-white p-6 sm:p-8">
          <p className="text-burgundy text-[11px] font-medium tracking-[0.26em] uppercase">
            {product.category} · Code {product.code}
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
            <span className="font-display text-charcoal text-2xl">
              {formatINR(product.price, brand.currency)}
            </span>
            {product.originalPrice ? (
              <span className="text-muted-text text-sm line-through">
                {formatINR(product.originalPrice, brand.currency)}
              </span>
            ) : null}
            <span className="text-muted-text text-[10px] tracking-[0.18em] uppercase">
              Sample Demonstration Price ({brand.currency.code})
            </span>
          </div>

          <p className="text-muted-text mt-5 text-sm leading-relaxed">{product.shortDescription}</p>

          {/* Colour Selection */}
          <div className="mt-6">
            <p className="text-charcoal text-[11px] font-semibold tracking-[0.18em] uppercase">
              Colour: <span className="text-muted-text font-normal">{selectedColor.name}</span>
            </p>
            <div className="mt-3 flex items-center gap-3">
              {product.colors.map((color) => {
                const isSelected = selectedColor.name === color.name;
                return (
                  <button
                    key={color.name}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    aria-label={`Select colour ${color.name}`}
                    className={cn(
                      "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border transition-all",
                      isSelected
                        ? "border-burgundy ring-burgundy/30 ring-2 ring-offset-2"
                        : "border-charcoal/25"
                    )}
                    style={{ backgroundColor: color.hex }}
                  >
                    {isSelected ? <Check className="h-4 w-4 text-white drop-shadow" /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Size Selection */}
          <div className="mt-6">
            <div className="flex items-center justify-between">
              <p className="text-charcoal text-[11px] font-semibold tracking-[0.18em] uppercase">
                Select Size: <span className="text-muted-text font-normal">{selectedSize}</span>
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
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(size)}
                    className={cn(
                      "min-w-12 cursor-pointer border px-3.5 py-2 text-xs font-medium tracking-wider transition-colors",
                      active
                        ? "border-burgundy bg-burgundy text-ivory"
                        : "border-charcoal/20 bg-ivory/40 text-charcoal hover:border-burgundy"
                    )}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Actions (Basic: WhatsApp Enquiry only; Premium/Advanced: Add to Bag + Wishlist + WhatsApp) */}
          <div className="mt-8 space-y-3">
            {canCart || canWishlist ? (
              <div className="flex gap-3">
                {canCart ? (
                  <Button
                    type="button"
                    size="lg"
                    className="flex-1"
                    onClick={() =>
                      addToCart(product, { size: selectedSize, color: selectedColor })
                    }
                  >
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    <span>Add to Bag</span>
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
          </div>

          {/* Craft & Fabric Details */}
          <div className="border-gold/20 text-muted-text mt-8 space-y-4 border-t pt-6 text-xs leading-relaxed">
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

            <div className="border-gold/15 flex items-start gap-2.5 border-t pt-4">
              <Globe className="text-burgundy mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-charcoal font-medium">
                  {brand.industry === "jewellery" || product.jewelleryLine
                    ? `Craft & Metal: ${product.fabric}`
                    : `Fabric: ${product.fabric}`}
                </p>
                <p className="mt-0.5">{product.deliveryNote}</p>
              </div>
            </div>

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
        </div>
      </div>
    </div>
      }
    />
  );
}
