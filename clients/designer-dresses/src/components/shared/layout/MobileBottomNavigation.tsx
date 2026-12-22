"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, Heart, ShoppingBag, User, Info, Phone, MessageCircle } from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand, useFeatures, usePackage } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { buildGeneralWhatsAppUrl, cn } from "@/lib/utils";

export function MobileBottomNavigation() {
  const pathname = usePathname();
  const { cartCount, wishlistCount, openCart, openWishlist, openAccountModal, isHydrated } =
    useStore();
  const { brand } = useBrand();
  const { hasFeature } = useFeatures();
  const { isDemoMode } = usePackage();

  const canCart = hasFeature("shoppingCart");
  const canWishlist = hasFeature("wishlist");
  const canAccount = hasFeature("customerAuth") || canCart;
  const hasWhatsapp = Boolean(brand.contact.whatsappDigits?.trim());

  const whatsappUrl = hasWhatsapp
    ? buildGeneralWhatsAppUrl(undefined, {
        brandName: brand.businessName,
        whatsappDigits: brand.contact.whatsappDigits,
        defaultMessage: brand.contact.whatsappDefaultMessage,
      })
    : null;

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="border-gold/25 bg-ivory/95 fixed inset-x-0 bottom-0 z-40 border-t backdrop-blur-md lg:hidden"
    >
      <div className="grid h-16 grid-cols-5 items-center px-1">
        <Link
          href="/"
          className={cn(
            "flex flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-[0.12em] uppercase",
            pathname === "/" ? "text-burgundy font-semibold" : "text-charcoal/75"
          )}
        >
          <Home className="h-[18px] w-[18px]" strokeWidth={1.6} />
          <span>Home</span>
        </Link>

        <Link
          href={buildCollectionHref("all", { isDemoMode })}
          className={cn(
            "flex flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-[0.12em] uppercase",
            pathname.startsWith("/collections") ? "text-burgundy font-semibold" : "text-charcoal/75"
          )}
        >
          <LayoutGrid className="h-[18px] w-[18px]" strokeWidth={1.6} />
          <span>Catalogue</span>
        </Link>

        {canWishlist ? (
          <button
            type="button"
            onClick={openWishlist}
            className="text-charcoal/75 hover:text-burgundy relative flex cursor-pointer flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-[0.12em] uppercase"
          >
            <span className="relative">
              <Heart className="h-[18px] w-[18px]" strokeWidth={1.6} />
              {isHydrated && wishlistCount > 0 ? (
                <span className="bg-burgundy text-ivory absolute -top-1.5 -right-2 flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-1 text-[8px] font-semibold">
                  {wishlistCount}
                </span>
              ) : null}
            </span>
            <span>Wishlist</span>
          </button>
        ) : (
          <Link
            href="/about"
            className={cn(
              "flex flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-[0.12em] uppercase",
              pathname === "/about" ? "text-burgundy font-semibold" : "text-charcoal/75"
            )}
          >
            <Info className="h-[18px] w-[18px]" strokeWidth={1.6} />
            <span>About</span>
          </Link>
        )}

        {canCart ? (
          <button
            type="button"
            onClick={openCart}
            className="text-charcoal/75 hover:text-burgundy relative flex cursor-pointer flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-[0.12em] uppercase"
          >
            <span className="relative">
              <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={1.6} />
              {isHydrated && cartCount > 0 ? (
                <span className="bg-burgundy text-ivory absolute -top-1.5 -right-2 flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-1 text-[8px] font-semibold">
                  {cartCount}
                </span>
              ) : null}
            </span>
            <span>Bag</span>
          </button>
        ) : (
          <Link
            href="/contact"
            className={cn(
              "flex flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-[0.12em] uppercase",
              pathname === "/contact" ? "text-burgundy font-semibold" : "text-charcoal/75"
            )}
          >
            <Phone className="h-[18px] w-[18px]" strokeWidth={1.6} />
            <span>Contact</span>
          </Link>
        )}

        {canAccount ? (
          <button
            type="button"
            onClick={openAccountModal}
            className="text-charcoal/75 hover:text-burgundy flex cursor-pointer flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-[0.12em] uppercase"
          >
            <User className="h-[18px] w-[18px]" strokeWidth={1.6} />
            <span>Account</span>
          </button>
        ) : whatsappUrl ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-burgundy flex flex-col items-center justify-center gap-1 py-1 text-[10px] font-medium tracking-[0.12em] uppercase"
          >
            <MessageCircle className="h-[18px] w-[18px]" strokeWidth={1.6} />
            <span>WhatsApp</span>
          </a>
        ) : (
          <Link
            href="/about"
            className={cn(
              "flex flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-[0.12em] uppercase",
              pathname === "/about" ? "text-burgundy font-semibold" : "text-charcoal/75"
            )}
          >
            <Info className="h-[18px] w-[18px]" strokeWidth={1.6} />
            <span>About</span>
          </Link>
        )}
      </div>
    </nav>
  );
}
