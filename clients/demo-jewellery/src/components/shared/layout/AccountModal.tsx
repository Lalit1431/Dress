"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Heart, LayoutDashboard, MessageCircle, PackageCheck, ShoppingBag, User, X } from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand, useFeatures, usePackage } from "@/components/shared/providers/PlatformProvider";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";
import { Button } from "@/components/shared/ui/Button";

export function AccountModal() {
  const {
    isAccountModalOpen,
    closeAccountModal,
    wishlistCount,
    cartCount,
    openWishlist,
    openCart,
  } = useStore();
  const { brand } = useBrand();
  const { hasFeature } = useFeatures();
  const { isDemoMode } = usePackage();
  const prefersReduced = useReducedMotion();

  const hasCustomerAuth = hasFeature("customerAuth");
  const hasAdmin = hasFeature("adminDashboard");

  const [demoSignedInUser, setDemoSignedInUser] = useState<string | null>(null);
  const [loginEmail, setLoginEmail] = useState("ananya.sharma@example.com");
  const [trackOrderId, setTrackOrderId] = useState("ORD-2026-1042");
  const [trackStatus, setTrackStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!isAccountModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAccountModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isAccountModalOpen, closeAccountModal]);

  const generalWhatsappUrl = buildGeneralWhatsAppUrl(undefined, {
    brandName: brand.businessName,
    whatsappDigits: brand.contact.whatsappDigits,
    defaultMessage: brand.contact.whatsappDefaultMessage,
  });

  return (
    <AnimatePresence>
      {isAccountModalOpen ? (
        <motion.div
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
          className="bg-charcoal/60 fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Client Concierge & Account Preview"
          onClick={closeAccountModal}
        >
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { y: 20, opacity: 0 }}
            transition={{ duration: 0.28 }}
            className="border-gold/35 bg-ivory max-h-[90vh] w-full max-w-md overflow-y-auto border p-6 shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-gold/25 flex items-start justify-between border-b pb-4">
              <div className="flex items-center gap-3">
                <div className="border-gold/40 text-burgundy flex h-10 w-10 items-center justify-center border bg-white">
                  <User className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div>
                  <h2 className="font-display text-charcoal text-xl">
                    {hasCustomerAuth ? "Customer Portal" : "Client Concierge"}
                  </h2>
                  <p className="text-muted-text text-[10px] tracking-[0.22em] uppercase">
                    {hasCustomerAuth
                      ? demoSignedInUser
                        ? `Demo Session: ${demoSignedInUser}`
                        : "Advanced Tier · Demo Preview"
                      : "Prototype Guest Session"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeAccountModal}
                aria-label="Close account dialog"
                className="border-charcoal/15 text-charcoal hover:border-burgundy hover:text-burgundy flex h-8 w-8 cursor-pointer items-center justify-center border"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {hasCustomerAuth ? (
              <div className="mt-4 space-y-4">
                <div className="border border-gold/35 bg-white p-3.5 text-xs">
                  <p className="font-semibold uppercase tracking-[0.14em] text-burgundy">
                    Interactive Demo Preview
                  </p>
                  <p className="mt-1 text-muted-text">
                    Simulated customer sign-in and order tracking preview for the Advanced package. No real authentication or live payment data is used.
                  </p>
                </div>

                {demoSignedInUser ? (
                  <div className="border border-gold/25 bg-white p-4 text-xs">
                    <p className="font-medium text-charcoal">Signed in as {demoSignedInUser}</p>
                    <p className="mt-1 text-muted-text">Recent Sample Order: ORD-2026-1042 · Confirmed</p>
                    <button
                      type="button"
                      onClick={() => setDemoSignedInUser(null)}
                      className="mt-2 cursor-pointer text-[11px] font-medium uppercase tracking-[0.14em] text-burgundy underline"
                    >
                      Sign Out (Demo)
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setDemoSignedInUser(loginEmail.trim() || "guest@example.com");
                    }}
                    className="space-y-2.5 border border-gold/25 bg-white p-4"
                  >
                    <label htmlFor="demo-customer-email" className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-charcoal">
                      Demo Customer Login / Register
                    </label>
                    <input
                      id="demo-customer-email"
                      type="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      className="h-9 w-full border border-charcoal/20 px-3 text-xs focus:border-burgundy focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="w-full cursor-pointer bg-burgundy py-2 text-[11px] font-medium uppercase tracking-[0.16em] text-ivory hover:bg-deep-burgundy"
                    >
                      Preview Customer Sign In
                    </button>
                  </form>
                )}

                <div className="border border-gold/25 bg-white p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-charcoal">
                    <PackageCheck className="h-4 w-4 text-burgundy" aria-hidden="true" />
                    <span>Demo Order Tracking</span>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      aria-label="Order tracking reference"
                      value={trackOrderId}
                      onChange={(e) => setTrackOrderId(e.target.value)}
                      className="h-9 flex-1 border border-charcoal/20 px-2.5 text-xs focus:border-burgundy focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setTrackStatus(
                          `Demo Status for ${trackOrderId || "ORD-2026-1042"}: Confirmed — Preparing in Atelier (Simulated)`
                        )
                      }
                      className="cursor-pointer border border-burgundy px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-burgundy hover:bg-burgundy hover:text-ivory"
                    >
                      Track
                    </button>
                  </div>
                  {trackStatus ? (
                    <p className="mt-2 text-[11px] text-burgundy">{trackStatus}</p>
                  ) : null}
                </div>

                {hasAdmin && isDemoMode ? (
                  <Link
                    href="/demo/admin"
                    onClick={closeAccountModal}
                    className="flex w-full items-center justify-center gap-2 border border-gold bg-deep-burgundy px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-ivory hover:bg-burgundy"
                  >
                    <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                    <span>Open Admin Dashboard Demo</span>
                  </Link>
                ) : null}
              </div>
            ) : (
              <p className="text-muted-text mt-4 text-xs leading-relaxed">
                Customer accounts and live order tracking are included in the Advanced package. In this
                preview, your Wishlist and Shopping Bag stay saved directly in your browser.
              </p>
            )}

            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  closeAccountModal();
                  openWishlist();
                }}
                className="border-gold/30 hover:border-burgundy flex cursor-pointer flex-col items-start border bg-white p-4 text-left transition-colors"
              >
                <Heart className="text-burgundy h-4 w-4" />
                <span className="font-display text-charcoal mt-2 text-lg">
                  {wishlistCount} Saved
                </span>
                <span className="text-muted-text text-[10px] tracking-[0.18em] uppercase">
                  View Wishlist
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  closeAccountModal();
                  openCart();
                }}
                className="border-gold/30 hover:border-burgundy flex cursor-pointer flex-col items-start border bg-white p-4 text-left transition-colors"
              >
                <ShoppingBag className="text-burgundy h-4 w-4" />
                <span className="font-display text-charcoal mt-2 text-lg">{cartCount} In Bag</span>
                <span className="text-muted-text text-[10px] tracking-[0.18em] uppercase">
                  View Bag
                </span>
              </button>
            </div>

            <div className="mt-6 space-y-2.5">
              <a
                href={generalWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-burgundy text-ivory hover:bg-deep-burgundy flex w-full items-center justify-center gap-2 px-5 py-3 text-xs font-medium tracking-[0.18em] uppercase"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Chat with Stylist on WhatsApp</span>
              </a>
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={closeAccountModal}
              >
                Continue Exploring
              </Button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
