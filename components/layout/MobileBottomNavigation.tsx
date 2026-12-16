"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, Heart, ShoppingBag, User } from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { cn } from "@/lib/utils";

export function MobileBottomNavigation() {
  const pathname = usePathname();
  const { cartCount, wishlistCount, openCart, openWishlist, openAccountModal, isHydrated } =
    useStore();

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
          href="/collections/all"
          className={cn(
            "flex flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-[0.12em] uppercase",
            pathname.startsWith("/collections") ? "text-burgundy font-semibold" : "text-charcoal/75"
          )}
        >
          <LayoutGrid className="h-[18px] w-[18px]" strokeWidth={1.6} />
          <span>Categories</span>
        </Link>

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

        <button
          type="button"
          onClick={openAccountModal}
          className="text-charcoal/75 hover:text-burgundy flex cursor-pointer flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-[0.12em] uppercase"
        >
          <User className="h-[18px] w-[18px]" strokeWidth={1.6} />
          <span>Account</span>
        </button>
      </div>
    </nav>
  );
}
