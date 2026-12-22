"use client";

import React, { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Heart, ShoppingBag, Trash2, X } from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand, useFeatures } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref, buildProductHref } from "@/lib/routing/storefront-routes";
import { formatINR } from "@/lib/utils";
import { Button } from "@/components/shared/ui/Button";

export function WishlistDrawer() {
  const {
    wishlistEntries,
    wishlistCount,
    revalidationStatus,
    revalidationError,
    revalidateSavedItems,
    isWishlistOpen,
    closeWishlist,
    toggleWishlist,
    addToCart,
  } = useStore();
  const { brand, isDemoMode } = useBrand();
  const { hasFeature } = useFeatures();
  const canCart = hasFeature("shoppingCart");
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!isWishlistOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeWishlist();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isWishlistOpen, closeWishlist]);

  return (
    <AnimatePresence>
      {isWishlistOpen ? (
        <motion.div
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
          className="bg-charcoal/55 fixed inset-0 z-50 flex justify-end backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Saved Wishlist"
          onClick={closeWishlist}
        >
          <motion.aside
            initial={prefersReduced ? { x: 0 } : { x: "100%" }}
            animate={{ x: 0 }}
            exit={prefersReduced ? { x: 0 } : { x: "100%" }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
            className="bg-ivory flex h-full w-full max-w-md flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-gold/25 flex items-center justify-between border-b px-6 py-5">
              <div>
                <h2 className="font-display text-charcoal text-xl">
                  Saved Wishlist ({wishlistCount})
                </h2>
                <p className="text-muted-text text-[10px] tracking-[0.22em] uppercase">
                  Saved Locally in Your Browser
                </p>
              </div>
              <button
                type="button"
                onClick={closeWishlist}
                aria-label="Close wishlist"
                className="border-charcoal/15 text-charcoal hover:border-burgundy hover:text-burgundy flex h-9 w-9 cursor-pointer items-center justify-center border transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {revalidationStatus === "error" && revalidationError ? (
                <div className="border-gold/40 mb-4 flex items-center justify-between gap-2 border bg-white px-3 py-2 text-xs text-charcoal">
                  <span>{revalidationError}</span>
                  <button
                    type="button"
                    onClick={() => void revalidateSavedItems()}
                    className="text-burgundy cursor-pointer font-semibold underline"
                  >
                    Retry
                  </button>
                </div>
              ) : null}
              {wishlistEntries.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <div className="border-gold/30 flex h-16 w-16 items-center justify-center rounded-full border bg-white">
                    <Heart className="text-burgundy h-6 w-6" strokeWidth={1.5} />
                  </div>
                  <h3 className="font-display text-charcoal mt-5 text-xl">
                    No Saved Ensembles Yet
                  </h3>
                  <p className="text-muted-text mt-2 max-w-xs text-xs leading-relaxed">
                    Tap the heart icon on any lehenga, saree or Anarkali to save your favourite
                    looks for celebrations.
                  </p>
                  <Button asChild className="mt-6" onClick={closeWishlist}>
                    <Link href={buildCollectionHref("all", { isDemoMode })}>Discover Styles</Link>
                  </Button>
                </div>
              ) : (
                <ul className="divide-gold/20 divide-y">
                  {wishlistEntries.map((entry) => {
                    const product = entry.product;
                    if (!product) {
                      return (
                        <li key={entry.id} className="flex items-center justify-between gap-4 py-5">
                          <div>
                            <p className="font-display text-charcoal text-sm">
                              Saved Piece ({entry.id})
                            </p>
                            <p className="text-burgundy mt-1 text-xs">
                              {entry.unavailable
                                ? "This piece is currently unavailable or no longer active."
                                : "Loading saved item details..."}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleWishlist(entry.id)}
                            aria-label="Remove unavailable item from wishlist"
                            className="text-muted-text hover:text-burgundy cursor-pointer transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </li>
                      );
                    }

                    const isOutOfStock = entry.unavailable || product.inStock === false;
                    return (
                      <li key={product.id} className="flex gap-4 py-5">
                        <Link
                          href={buildProductHref(product.slug, { isDemoMode })}
                          onClick={closeWishlist}
                          className="bg-ivory-muted relative h-28 w-22 shrink-0 overflow-hidden"
                        >
                          <Image
                            src={product.images[0]}
                            alt={product.name}
                            fill
                            sizes="88px"
                            className="object-cover object-top"
                          />
                        </Link>
                        <div className="flex flex-1 flex-col justify-between">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <Link
                                href={buildProductHref(product.slug, { isDemoMode })}
                                onClick={closeWishlist}
                                className="font-display text-charcoal hover:text-burgundy text-sm leading-snug"
                              >
                                {product.name}
                              </Link>
                              <button
                                type="button"
                                onClick={() => toggleWishlist(product.id)}
                                aria-label={`Remove ${product.name} from wishlist`}
                                className="text-muted-text hover:text-burgundy cursor-pointer transition-colors"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                            <p className="text-muted-text mt-1 text-[11px] tracking-[0.16em] uppercase">
                              {product.category}
                            </p>
                            <p className="text-burgundy mt-1 text-sm font-medium">
                              {product.hidePrice || product.price <= 0
                                ? "Price on WhatsApp Enquiry"
                                : formatINR(product.price, brand.currency)}{" "}
                              {isDemoMode ? (
                                <span className="text-muted-text text-[10px] font-normal">(Demo)</span>
                              ) : null}
                            </p>
                            {isOutOfStock ? (
                              <p className="text-burgundy mt-1 text-[11px] font-medium">
                                Currently out of stock
                              </p>
                            ) : null}
                          </div>

                          {canCart ? (
                            <div className="mt-3">
                              <button
                                type="button"
                                disabled={isOutOfStock}
                                onClick={() => {
                                  addToCart(product);
                                  closeWishlist();
                                }}
                                className="border-burgundy text-burgundy hover:bg-burgundy hover:text-ivory disabled:cursor-not-allowed disabled:opacity-50 inline-flex cursor-pointer items-center gap-1.5 border px-3.5 py-1.5 text-[10px] font-medium tracking-[0.18em] uppercase transition-colors"
                              >
                                <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{isOutOfStock ? "Unavailable" : "Move to Bag"}</span>
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </motion.aside>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
