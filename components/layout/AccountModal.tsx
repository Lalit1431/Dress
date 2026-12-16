"use client";

import React, { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Heart, MessageCircle, ShoppingBag, User, X } from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";
import { Button } from "@/components/ui/Button";

export function AccountModal() {
  const {
    isAccountModalOpen,
    closeAccountModal,
    wishlistCount,
    cartCount,
    openWishlist,
    openCart,
  } = useStore();
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!isAccountModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAccountModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isAccountModalOpen, closeAccountModal]);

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
            className="border-gold/35 bg-ivory w-full max-w-md border p-6 shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-gold/25 flex items-start justify-between border-b pb-4">
              <div className="flex items-center gap-3">
                <div className="border-gold/40 text-burgundy flex h-10 w-10 items-center justify-center border bg-white">
                  <User className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div>
                  <h2 className="font-display text-charcoal text-xl">Client Concierge</h2>
                  <p className="text-muted-text text-[10px] tracking-[0.22em] uppercase">
                    Prototype Guest Session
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

            <p className="text-muted-text mt-4 text-xs leading-relaxed">
              Customer accounts and live order tracking are planned for the backend phase. In this
              preview, your Wishlist and Shopping Bag stay saved directly in your browser.
            </p>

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
                href={buildGeneralWhatsAppUrl()}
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
