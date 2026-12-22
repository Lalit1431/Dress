"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, Minus, Plus, ShoppingBag, Trash2, X, MessageCircle } from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand, useFeatures, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref, buildProductHref } from "@/lib/routing/storefront-routes";
import { buildBagWhatsAppUrl, formatINR } from "@/lib/utils";
import { fetchPaymentAvailability } from "@/lib/storefront/checkout-api";
import { Button } from "@/components/shared/ui/Button";

export function CartDrawer() {
  const {
    cartItems,
    cartCount,
    cartSubtotal,
    hasHiddenPriceItems,
    hasAllHiddenPriceItems,
    cartValidationByKey,
    hasBlockedCartItems,
    revalidationStatus,
    revalidationError,
    revalidateSavedItems,
    revalidateBeforeOrder,
    isCartOpen,
    closeCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
  } = useStore();
  const { brand, isDemoMode } = useBrand();
  const { tenantId } = usePlatform();
  const { hasFeature } = useFeatures();
  const prefersReduced = useReducedMotion();
  const [orderNotice, setOrderNotice] = useState<string | null>(null);
  const [confirmedState, setConfirmedState] = useState<{
    signature: string;
    fingerprint: string;
  } | null>(null);
  const [pendingFallbackState, setPendingFallbackState] = useState<{
    url: string;
    signature: string;
    fingerprint: string;
  } | null>(null);
  const [isCheckingOrder, setIsCheckingOrder] = useState(false);
  const [onlineCheckoutAvailable, setOnlineCheckoutAvailable] = useState(false);

  useEffect(() => {
    if (!isCartOpen || isDemoMode) return;
    let cancelled = false;
    void fetchPaymentAvailability().then((res) => {
      if (!cancelled) {
        setOnlineCheckoutAvailable(Boolean(res.ok && res.data.available));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isCartOpen, isDemoMode]);

  const canWhatsappOrder =
    (hasFeature("whatsappOrdering") || hasFeature("whatsappEnquiry")) &&
    Boolean(brand.contact.whatsappDigits?.trim());

  const cartFingerprint = `${tenantId}|${cartSubtotal}|${cartItems
    .map((item) => `${item.key}:${item.quantity}:${item.price}`)
    .join(";")}`;

  const confirmedPriceSignature =
    isCartOpen &&
    !hasBlockedCartItems &&
    confirmedState?.fingerprint === cartFingerprint
      ? confirmedState.signature
      : null;

  const pendingFallback =
    isCartOpen &&
    !hasBlockedCartItems &&
    revalidationStatus !== "error" &&
    pendingFallbackState?.fingerprint === cartFingerprint
      ? pendingFallbackState
      : null;

  const visibleOrderNotice = isCartOpen ? orderNotice : null;

  const handleCloseCart = () => {
    setOrderNotice(null);
    setConfirmedState(null);
    setPendingFallbackState(null);
    closeCart();
  };

  useEffect(() => {
    if (!isCartOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOrderNotice(null);
        setConfirmedState(null);
        setPendingFallbackState(null);
        closeCart();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCartOpen, closeCart]);

  return (
    <AnimatePresence>
      {isCartOpen ? (
        <motion.div
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
          className="bg-charcoal/55 fixed inset-0 z-50 flex justify-end backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping Bag"
          onClick={handleCloseCart}
        >
          <motion.aside
            initial={prefersReduced ? { x: 0 } : { x: "100%" }}
            animate={{ x: 0 }}
            exit={prefersReduced ? { x: 0 } : { x: "100%" }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
            className="bg-ivory flex h-full w-full max-w-md flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="border-gold/25 flex items-center justify-between border-b px-6 py-5">
              <div>
                <h2 className="font-display text-charcoal text-xl">Shopping Bag ({cartCount})</h2>
                <p className="text-muted-text text-[10px] tracking-[0.22em] uppercase">
                  Curated Ensemble Summary
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseCart}
                aria-label="Close shopping bag"
                className="border-charcoal/15 text-charcoal hover:border-burgundy hover:text-burgundy flex h-9 w-9 cursor-pointer items-center justify-center border transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {cartItems.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <div className="border-gold/30 flex h-16 w-16 items-center justify-center rounded-full border bg-white">
                    <ShoppingBag className="text-burgundy h-6 w-6" strokeWidth={1.5} />
                  </div>
                  <h3 className="font-display text-charcoal mt-5 text-xl">Your Bag Is Empty</h3>
                  <p className="text-muted-text mt-2 max-w-xs text-xs leading-relaxed">
                    Explore our designer lehengas, embroidered sarees and festive ensembles to
                    curate your celebration wardrobe.
                  </p>
                  <Button asChild className="mt-6" onClick={closeCart}>
                    <Link href={buildCollectionHref("all", { isDemoMode })}>Explore Collection</Link>
                  </Button>
                </div>
              ) : (
                <ul className="divide-gold/20 divide-y">
                  {cartItems.map((item) => {
                    const validation = cartValidationByKey[item.key];
                    const isItemBlocked =
                      validation?.status === "unavailable" ||
                      validation?.status === "invalid_variant" ||
                      validation?.status === "insufficient_stock";
                    const maxAllowed =
                      !isDemoMode && typeof validation?.availableQuantity === "number"
                        ? validation.availableQuantity
                        : Number.POSITIVE_INFINITY;
                    return (
                      <li key={item.key} className="flex gap-4 py-5">
                        <Link
                          href={buildProductHref(item.slug, { isDemoMode })}
                          onClick={closeCart}
                          className="bg-ivory-muted relative h-28 w-22 shrink-0 overflow-hidden"
                        >
                          <Image
                            src={item.image}
                            alt={item.name}
                            fill
                            sizes="88px"
                            className="object-cover object-top"
                          />
                        </Link>
                        <div className="flex flex-1 flex-col justify-between">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <Link
                                href={buildProductHref(item.slug, { isDemoMode })}
                                onClick={closeCart}
                                className="font-display text-charcoal hover:text-burgundy text-sm leading-snug"
                              >
                                {item.name}
                              </Link>
                              <button
                                type="button"
                                onClick={() => removeFromCart(item.key)}
                                aria-label={`Remove ${item.name} from bag`}
                                className="text-muted-text hover:text-burgundy cursor-pointer transition-colors"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                            <p className="text-muted-text mt-1 text-[11px]">
                              Code: {validation?.variantSku || item.code} · Size: {item.size}
                            </p>
                            <div className="text-muted-text mt-1 flex items-center gap-1.5 text-[11px]">
                              <span
                                className="border-charcoal/20 inline-block h-2.5 w-2.5 rounded-full border"
                                style={{ backgroundColor: item.color.hex }}
                                aria-hidden="true"
                              />
                              <span>{item.color.name}</span>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between">
                            <div className="border-charcoal/20 inline-flex items-center border bg-white">
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(item.key, -1)}
                                aria-label={`Decrease quantity of ${item.name}`}
                                className="text-charcoal hover:bg-ivory-muted flex h-7 w-7 cursor-pointer items-center justify-center"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="text-charcoal min-w-7 text-center text-xs font-medium">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={isItemBlocked || item.quantity >= maxAllowed}
                                onClick={() => updateCartQuantity(item.key, 1)}
                                aria-label={`Increase quantity of ${item.name}`}
                                className="text-charcoal hover:bg-ivory-muted disabled:cursor-not-allowed disabled:opacity-40 flex h-7 w-7 cursor-pointer items-center justify-center"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                            <p className="text-charcoal text-sm font-medium">
                              {validation?.hidePrice
                                ? "Price on request"
                                : formatINR(item.price * item.quantity)}
                            </p>
                          </div>
                          {validation?.priceChanged &&
                          typeof validation.previousPrice === "number" &&
                          typeof validation.currentPrice === "number" ? (
                            <p className="text-burgundy mt-1.5 text-[11px]">
                              Price updated from {formatINR(validation.previousPrice)} to{" "}
                              {formatINR(validation.currentPrice)}
                            </p>
                          ) : null}
                          {isItemBlocked && validation?.message ? (
                            <p className="text-burgundy mt-1.5 text-[11px] font-medium">
                              {validation.message}
                            </p>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Footer */}
            {cartItems.length > 0 ? (
              <div className="border-gold/25 border-t bg-white px-6 py-5">
                <div className="flex items-center justify-between">
                  <span className="text-muted-text text-xs tracking-[0.2em] uppercase">
                    {hasAllHiddenPriceItems
                      ? "Estimated Total"
                      : hasHiddenPriceItems
                        ? "Known-Price Subtotal"
                        : "Estimated Subtotal"}
                  </span>
                  <span className="font-display text-charcoal text-xl">
                    {hasAllHiddenPriceItems ? "Price on request" : formatINR(cartSubtotal)}
                  </span>
                </div>
                {hasHiddenPriceItems && !hasAllHiddenPriceItems ? (
                  <p className="text-muted-text mt-1 text-[11px]">
                    Excludes items marked &ldquo;Price on request&rdquo;.
                  </p>
                ) : null}
                <p className="text-muted-text mt-1.5 text-[11px]">
                  {isDemoMode
                    ? "Sample demonstration pricing in INR. Confirm live availability, custom sizing & worldwide shipping via WhatsApp."
                    : "Verify live availability, custom sizing & dispatch details via WhatsApp."}
                </p>

                <div className="mt-4 space-y-2.5">
                  {visibleOrderNotice ? (
                    <p className="border-burgundy/30 bg-burgundy/5 text-burgundy flex items-center gap-2 border px-3 py-2 text-xs">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{visibleOrderNotice}</span>
                    </p>
                  ) : null}
                  {revalidationStatus === "error" && revalidationError ? (
                    <div className="border-gold/40 bg-ivory flex items-center justify-between gap-2 border px-3 py-2 text-xs text-charcoal">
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
                  {pendingFallback && canWhatsappOrder ? (
                    <button
                      type="button"
                      disabled={cartItems.length === 0 || hasBlockedCartItems || isCheckingOrder}
                      onClick={async () => {
                        if (isCheckingOrder || cartItems.length === 0) return;
                        setOrderNotice(null);
                        setIsCheckingOrder(true);
                        try {
                          const res = await revalidateBeforeOrder({
                            confirmedPriceSignature: pendingFallback.signature,
                          });
                          if (!res.ok || !res.result) {
                            setPendingFallbackState(null);
                            setConfirmedState(
                              res.requiresPriceConfirmation && res.result
                                ? { signature: res.result.signature, fingerprint: cartFingerprint }
                                : null
                            );
                            setOrderNotice(
                              res.blockedReason || "Bag details changed. Please review and try again."
                            );
                            return;
                          }
                          if (res.result.signature !== pendingFallback.signature) {
                            setPendingFallbackState(null);
                            setOrderNotice(
                              "Your bag or live prices changed. Please click Enquire again."
                            );
                            return;
                          }
                          const freshUrl = buildBagWhatsAppUrl(
                            res.result.validatedItems.map((item) => ({
                              name: item.name,
                              code: item.code,
                              sku: res.result?.validationByKey[item.key]?.variantSku,
                              size: item.size,
                              colorName: item.color.name,
                              quantity: item.quantity,
                              price: item.price,
                              hidePrice: res.result?.validationByKey[item.key]?.hidePrice,
                            })),
                            res.result.subtotal,
                            {
                              brandName: brand.businessName,
                              whatsappDigits: brand.contact.whatsappDigits,
                            },
                            {
                              hasHiddenPriceItems: res.result.hasHiddenPriceItems,
                              hasAllHiddenPriceItems: res.result.hasAllHiddenPriceItems,
                            }
                          );
                          setPendingFallbackState(null);
                          window.open(freshUrl, "_blank", "noopener,noreferrer");
                        } finally {
                          setIsCheckingOrder(false);
                        }
                      }}
                      className="border-burgundy text-burgundy hover:bg-burgundy hover:text-ivory disabled:cursor-not-allowed disabled:opacity-50 flex w-full cursor-pointer items-center justify-center gap-2 border px-5 py-3 text-xs font-medium tracking-[0.18em] uppercase transition-colors"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Open Verified WhatsApp Enquiry</span>
                    </button>
                  ) : null}
                  {onlineCheckoutAvailable && !isDemoMode ? (
                    <Link
                      href="/checkout"
                      onClick={handleCloseCart}
                      className="border-burgundy bg-ivory text-burgundy hover:bg-burgundy hover:text-ivory flex w-full items-center justify-center border px-5 py-3 text-xs font-medium tracking-[0.18em] uppercase transition-colors"
                    >
                      Proceed to Secure Checkout
                    </Link>
                  ) : null}
                  {canWhatsappOrder ? (
                    <button
                      type="button"
                      disabled={cartItems.length === 0 || hasBlockedCartItems || isCheckingOrder}
                      onClick={async () => {
                        if (isCheckingOrder || cartItems.length === 0) return;
                        setOrderNotice(null);
                        setPendingFallbackState(null);
                        setIsCheckingOrder(true);
                        try {
                          const res = await revalidateBeforeOrder({
                            confirmedPriceSignature: confirmedPriceSignature ?? undefined,
                          });
                          if (!res.ok || !res.result) {
                            setConfirmedState(
                              res.requiresPriceConfirmation && res.result
                                ? { signature: res.result.signature, fingerprint: cartFingerprint }
                                : null
                            );
                            setOrderNotice(
                              res.blockedReason || "Please review unavailable items in your bag."
                            );
                            return;
                          }
                          setConfirmedState(null);
                          const freshUrl = buildBagWhatsAppUrl(
                            res.result.validatedItems.map((item) => ({
                              name: item.name,
                              code: item.code,
                              sku: res.result?.validationByKey[item.key]?.variantSku,
                              size: item.size,
                              colorName: item.color.name,
                              quantity: item.quantity,
                              price: item.price,
                              hidePrice: res.result?.validationByKey[item.key]?.hidePrice,
                            })),
                            res.result.subtotal,
                            {
                              brandName: brand.businessName,
                              whatsappDigits: brand.contact.whatsappDigits,
                            },
                            {
                              hasHiddenPriceItems: res.result.hasHiddenPriceItems,
                              hasAllHiddenPriceItems: res.result.hasAllHiddenPriceItems,
                            }
                          );
                          const popup = window.open(freshUrl, "_blank", "noopener,noreferrer");
                          if (!popup || popup.closed) {
                            setPendingFallbackState({
                              url: freshUrl,
                              signature: res.result.signature,
                              fingerprint: cartFingerprint,
                            });
                            setOrderNotice(
                              'Popup was blocked by your browser. Click "Open Verified WhatsApp Enquiry" above to verify and continue.'
                            );
                          }
                        } finally {
                          setIsCheckingOrder(false);
                        }
                      }}
                      className="bg-burgundy text-ivory hover:bg-deep-burgundy disabled:cursor-not-allowed disabled:opacity-50 flex w-full cursor-pointer items-center justify-center gap-2 px-5 py-3.5 text-xs font-medium tracking-[0.18em] uppercase transition-colors"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {isCheckingOrder
                          ? "Verifying Availability..."
                          : hasBlockedCartItems
                            ? "Resolve Unavailable Items"
                            : confirmedPriceSignature
                              ? "Confirm Updated Prices & Enquire"
                              : "Enquire Bag on WhatsApp"}
                      </span>
                    </button>
                  ) : (
                    <p className="border-gold/35 bg-ivory px-3 py-2 text-center text-xs text-muted-text border">
                      WhatsApp ordering is currently unavailable for this store configuration.
                    </p>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={clearCart}
                      className="text-muted-text hover:text-burgundy cursor-pointer text-[11px] tracking-[0.16em] uppercase underline-offset-4 hover:underline"
                    >
                      Clear Bag
                    </button>
                    <button
                      type="button"
                      onClick={closeCart}
                      className="text-charcoal hover:text-burgundy cursor-pointer text-[11px] font-medium tracking-[0.16em] uppercase underline-offset-4 hover:underline"
                    >
                      Continue Browsing
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </motion.aside>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
