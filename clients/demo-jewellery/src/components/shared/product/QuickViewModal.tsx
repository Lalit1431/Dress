"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Heart, MessageCircle, ShoppingBag, X, Check } from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand } from "@/components/shared/providers/PlatformProvider";
import { buildCareHref, buildProductHref } from "@/lib/routing/storefront-routes";
import { buildProductWhatsAppUrl, cn, formatINR } from "@/lib/utils";
import { Button } from "@/components/shared/ui/Button";
import type { Product } from "@/types";

function QuickViewContent({ product, onClose }: { product: Product; onClose: () => void }) {
  const { addToCart, isInWishlist, toggleWishlist, isHydrated } = useStore();
  const { brand, isDemoMode } = useBrand();
  const [selectedColor, setSelectedColor] = useState(product.colors[0]);
  const [selectedSize, setSelectedSize] = useState(product.sizes[0]);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const wishlisted = isInWishlist(product.id);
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
    <div className="bg-ivory grid max-h-[88vh] overflow-y-auto sm:grid-cols-12">
      {/* Left: Image showcase */}
      <div className="bg-ivory-muted relative sm:col-span-6">
        <div className="relative aspect-[3/4] w-full overflow-hidden">
          <Image
            src={product.images[activeImageIndex] ?? product.images[0]}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 100vw, 480px"
            className="object-cover object-top"
          />
          {product.isNewArrival ? (
            <span className="bg-burgundy text-ivory absolute top-4 left-4 px-3 py-1 text-[10px] font-medium tracking-[0.2em] uppercase">
              New Arrival
            </span>
          ) : null}
        </div>
        {product.images.length > 1 ? (
          <div className="flex gap-2 p-3">
            {product.images.map((img, idx) => (
              <button
                key={`${img}-${idx}`}
                type="button"
                onClick={() => setActiveImageIndex(idx)}
                aria-label={`View image ${idx + 1} of ${product.name}`}
                className={cn(
                  "relative h-16 w-12 cursor-pointer overflow-hidden border transition-all",
                  activeImageIndex === idx
                    ? "border-burgundy ring-burgundy ring-1"
                    : "border-transparent opacity-70 hover:opacity-100"
                )}
              >
                <Image
                  src={img}
                  alt={`${product.name} view ${idx + 1}`}
                  fill
                  sizes="48px"
                  className="object-cover object-top"
                />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Right: Details & Actions */}
      <div className="flex flex-col justify-between p-6 sm:col-span-6 sm:p-8">
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-burgundy text-[10px] font-medium tracking-[0.26em] uppercase">
              {product.category} · {product.code}
            </p>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quick view"
              className="border-charcoal/15 text-charcoal hover:border-burgundy hover:text-burgundy hidden h-8 w-8 cursor-pointer items-center justify-center border sm:inline-flex"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <h2 className="font-display text-charcoal mt-2 text-2xl leading-snug sm:text-[1.75rem]">
            {product.name}
          </h2>

          <div className="mt-3 flex flex-wrap items-baseline gap-3">
            <span className="text-charcoal text-lg font-medium">
              {formatINR(product.price, brand.currency)}
            </span>
            {product.originalPrice ? (
              <span className="text-muted-text text-sm line-through">
                {formatINR(product.originalPrice, brand.currency)}
              </span>
            ) : null}
            <span className="text-muted-text text-[10px] tracking-[0.16em] uppercase">
              Sample Demo Price
            </span>
          </div>

          <p className="text-muted-text mt-4 text-xs leading-relaxed sm:text-sm">
            {product.shortDescription}
          </p>

          {/* Colour Selection */}
          <div className="mt-5">
            <p className="text-charcoal text-[11px] font-medium tracking-[0.18em] uppercase">
              Colour: <span className="text-muted-text font-normal">{selectedColor.name}</span>
            </p>
            <div className="mt-2.5 flex items-center gap-2.5">
              {product.colors.map((color) => {
                const isSelected = selectedColor.name === color.name;
                return (
                  <button
                    key={color.name}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    aria-label={`Select colour ${color.name}`}
                    title={color.name}
                    className={cn(
                      "relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border transition-all",
                      isSelected
                        ? "border-burgundy ring-burgundy/30 ring-offset-ivory ring-2 ring-offset-2"
                        : "border-charcoal/25"
                    )}
                    style={{ backgroundColor: color.hex }}
                  >
                    {isSelected ? <Check className="h-3.5 w-3.5 text-white drop-shadow" /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Size Selection */}
          <div className="mt-5">
            <div className="flex items-center justify-between">
              <p className="text-charcoal text-[11px] font-medium tracking-[0.18em] uppercase">
                Size: <span className="text-muted-text font-normal">{selectedSize}</span>
              </p>
              <Link
                href={buildCareHref("size-guide", { isDemoMode })}
                onClick={onClose}
                className="text-burgundy text-[10px] tracking-[0.18em] uppercase underline-offset-4 hover:underline"
              >
                Size Guide
              </Link>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {product.sizes.map((size) => {
                const isSelected = selectedSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(size)}
                    className={cn(
                      "min-w-11 cursor-pointer border px-3 py-1.5 text-xs font-medium tracking-wider transition-colors",
                      isSelected
                        ? "border-burgundy bg-burgundy text-ivory"
                        : "border-charcoal/20 text-charcoal hover:border-burgundy bg-white"
                    )}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-gold/20 text-muted-text mt-5 border-t pt-4 text-[11px]">
            <p>
              <strong className="text-charcoal font-medium">Fabric:</strong> {product.fabric}
            </p>
            <p className="mt-1">{product.deliveryNote}</p>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-6 space-y-2.5">
          <div className="flex gap-2.5">
            <Button
              type="button"
              className="flex-1"
              onClick={() => {
                addToCart(product, { size: selectedSize, color: selectedColor });
                onClose();
              }}
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>Add to Bag</span>
            </Button>
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-label={wishlisted ? "Remove from wishlist" : "Add to wishlist"}
              className={cn(
                "flex h-11 w-11 cursor-pointer items-center justify-center border transition-colors",
                wishlisted
                  ? "border-burgundy bg-burgundy/10 text-burgundy"
                  : "border-charcoal/25 text-charcoal hover:border-burgundy hover:text-burgundy bg-white"
              )}
            >
              <Heart className={cn("h-4 w-4", wishlisted && "fill-current")} />
            </button>
          </div>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="border-burgundy/40 text-burgundy hover:border-burgundy hover:bg-burgundy hover:text-ivory flex w-full items-center justify-center gap-2 border bg-white px-5 py-3 text-[11px] font-medium tracking-[0.18em] uppercase transition-colors"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>Enquire on WhatsApp</span>
          </a>

          <div className="pt-1 text-center">
            <Link
              href={buildProductHref(product.slug, { isDemoMode })}
              onClick={onClose}
              className="text-muted-text hover:text-burgundy text-[11px] tracking-[0.18em] uppercase underline-offset-4 hover:underline"
            >
              View Full Product Details
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export function QuickViewModal() {
  const { quickViewProduct, closeQuickView } = useStore();
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!quickViewProduct) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeQuickView();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [quickViewProduct, closeQuickView]);

  return (
    <AnimatePresence>
      {quickViewProduct ? (
        <motion.div
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
          className="bg-charcoal/60 fixed inset-0 z-50 flex items-end justify-center backdrop-blur-xs sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Quick view for ${quickViewProduct.name}`}
          onClick={closeQuickView}
        >
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { y: 40, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="border-gold/30 bg-ivory relative w-full max-w-4xl overflow-hidden border shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile bottom-sheet close handle */}
            <div className="border-gold/20 bg-ivory flex items-center justify-between border-b px-5 py-3 sm:hidden">
              <span className="text-burgundy text-[10px] font-medium tracking-[0.24em] uppercase">
                Quick View
              </span>
              <button
                type="button"
                onClick={closeQuickView}
                aria-label="Close quick view"
                className="border-charcoal/15 text-charcoal flex h-8 w-8 items-center justify-center border"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <QuickViewContent
              key={quickViewProduct.id}
              product={quickViewProduct}
              onClose={closeQuickView}
            />
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
