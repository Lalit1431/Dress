"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Heart,
  LayoutDashboard,
  Menu,
  MessageCircle,
  Search,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import {
  useBrand,
  useFeatures,
  usePackage,
  usePlatform,
} from "@/components/shared/providers/PlatformProvider";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useCustomerAuth } from "@/components/shared/providers/CustomerAuthProvider";
import { InstagramIcon } from "@/components/shared/ui/Icons";
import { useJewelleryLocale } from "@/components/jewellery/shared/JewelleryLocaleContext";
import { OverrideSlotRenderer } from "@/lib/templates/component-registry";
import { buildGeneralWhatsAppUrl, cn } from "@/lib/utils";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";

export function JewelleryHeaderV2() {
  const { brand } = useBrand();
  const { hasFeature } = useFeatures();
  const { isDemoMode } = usePackage();
  const { categories } = usePlatform();
  const {
    cartCount,
    wishlistCount,
    openCart,
    openWishlist,
    openSearch,
    openAccountModal,
    isHydrated,
  } = useStore();
  const { customer, authenticated } = useCustomerAuth();
  const { locale, toggleLocale, copy, supportsMarathi } = useJewelleryLocale();
  const prefersReduced = useReducedMotion();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [tickerIdx, setTickerIdx] = useState(0);

  const canSearch = hasFeature("productSearch");
  const canCart = hasFeature("shoppingCart");
  const canWishlist = hasFeature("wishlist");
  const canAdmin = hasFeature("adminDashboard");
  const canAnimate = hasFeature("gsapAnimations");

  const announcements = brand.homepage.announcements;
  useEffect(() => {
    if (!canAnimate || prefersReduced || announcements.length <= 1) return;
    const id = window.setInterval(() => {
      setTickerIdx((i) => (i + 1) % announcements.length);
    }, 4200);
    return () => window.clearInterval(id);
  }, [canAnimate, prefersReduced, announcements.length]);

  const activeAnnouncement = announcements[tickerIdx % Math.max(1, announcements.length)] ?? brand.tagline;
  const displayBrandName =
    locale === "mr" && brand.businessNameMr ? brand.businessNameMr : brand.businessName;
  const displayTagline =
    locale === "mr" && brand.taglineMr ? brand.taglineMr : brand.logoTextBottom;

  const whatsappUrl = buildGeneralWhatsAppUrl(undefined, {
    brandName: brand.businessName,
    whatsappDigits: brand.contact.whatsappDigits,
    defaultMessage: brand.contact.whatsappDefaultMessage,
  });

  const navLinks = [
    { label: copy.nav.home, href: "/" },
    { label: copy.nav.collections, href: buildCollectionHref("all", { isDemoMode }) },
    {
      label: copy.nav.bridalSets,
      href: categories.some((c) => c.slug === "bridal-jewellery-sets")
        ? buildCollectionHref("bridal-jewellery-sets", { isDemoMode })
        : categories.some((c) => c.slug === "bridal-sets")
          ? buildCollectionHref("bridal-sets", { isDemoMode })
          : buildCollectionHref("all", { isDemoMode }),
    },
    { label: copy.nav.instagramFeed, href: "/#jewellery-catalogue" },
    { label: copy.nav.craftsmanship, href: "/#jewellery-craft" },
    { label: copy.nav.appointments, href: "/#jewellery-appointments" },
  ];

  return (
    <OverrideSlotRenderer
      slot="Header"
      fallback={
        <div className="sticky top-0 z-40 overflow-x-hidden">
      {/* Announcement Strip */}
      <div className="border-b border-gold/25 bg-deep-burgundy px-4 text-ivory">
        <div className="mx-auto flex h-8 max-w-[1440px] items-center justify-center overflow-hidden">
          {canAnimate && !prefersReduced ? (
            <AnimatePresence mode="wait">
              <motion.p
                key={activeAnnouncement}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.3 }}
                className="truncate text-center text-[10px] font-medium tracking-[0.22em] text-gold-light uppercase sm:text-[11px]"
              >
                {activeAnnouncement}
              </motion.p>
            </AnimatePresence>
          ) : (
            <p className="truncate text-center text-[10px] font-medium tracking-[0.22em] text-gold-light uppercase sm:text-[11px]">
              {activeAnnouncement}
            </p>
          )}
        </div>
      </div>

      {/* Main Royal Maroon Navigation */}
      <header className="border-b border-gold/35 bg-burgundy/98 text-ivory backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 lg:h-[74px] lg:px-10">
          {/* Mobile Menu Trigger + Brand Wordmark */}
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3 lg:flex-none">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="shrink-0 rounded border border-gold/35 p-2 text-ivory hover:border-gold lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <Link href="/" className="group flex min-w-0 flex-col">
              <span className="font-display truncate text-sm font-semibold tracking-[0.08em] text-ivory uppercase sm:text-xl sm:tracking-[0.12em]">
                {displayBrandName}
              </span>
              <span className="hidden truncate text-[9px] font-medium tracking-[0.22em] text-gold-light uppercase sm:block sm:text-[10px]">
                {displayTagline}
              </span>
            </Link>
          </div>

          {/* Desktop Navigation */}
          <nav aria-label="Jewellery navigation" className="hidden items-center gap-6 xl:gap-8 lg:flex">
            {navLinks.map((item) => (
              <Link
                key={item.href + item.label}
                href={item.href}
                className="text-[12px] font-medium tracking-[0.14em] text-ivory/85 uppercase transition-colors hover:text-gold-light"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {supportsMarathi ? (
              <button
                type="button"
                onClick={toggleLocale}
                aria-label="Switch language between English and Marathi"
                className="cursor-pointer rounded-full border border-gold/45 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-gold-light transition-colors hover:border-gold hover:bg-gold/15"
              >
                {locale === "en" ? "EN | मराठी" : "मराठी | EN"}
              </button>
            ) : null}

            {canSearch ? (
              <button
                type="button"
                onClick={openSearch}
                aria-label={copy.nav.search}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-gold/30 text-ivory transition-colors hover:border-gold hover:text-gold-light"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={openAccountModal}
              aria-label={authenticated && customer ? `Account (${customer.fullName})` : "Account"}
              className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-gold/30 px-2.5 text-ivory transition-colors hover:border-gold hover:text-gold-light"
            >
              <User className="h-4 w-4" aria-hidden="true" />
              {authenticated && customer ? (
                <span className="hidden max-w-[80px] truncate text-[11px] font-medium sm:inline">
                  {customer.fullName.split(" ")[0]}
                </span>
              ) : null}
            </button>

            {canWishlist ? (
              <button
                type="button"
                onClick={openWishlist}
                aria-label="Wishlist"
                className="relative hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-gold/30 text-ivory transition-colors hover:border-gold sm:flex"
              >
                <Heart className="h-4 w-4" aria-hidden="true" />
                {isHydrated && wishlistCount > 0 ? (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-charcoal">
                    {wishlistCount}
                  </span>
                ) : null}
              </button>
            ) : null}

            {canCart ? (
              <button
                type="button"
                onClick={openCart}
                aria-label="Shopping Bag"
                className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-gold/30 text-ivory transition-colors hover:border-gold"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                {isHydrated && cartCount > 0 ? (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-charcoal">
                    {cartCount}
                  </span>
                ) : null}
              </button>
            ) : null}

            {canAdmin && isDemoMode ? (
              <Link
                href="/demo/admin"
                aria-label={copy.nav.admin}
                className="hidden h-9 items-center gap-1.5 rounded-full border border-gold/35 px-3 text-[11px] font-medium text-gold-light hover:border-gold sm:inline-flex"
              >
                <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copy.nav.admin}</span>
              </Link>
            ) : null}

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-1.5 rounded-full bg-gold px-4 py-2 text-[11px] font-semibold tracking-[0.14em] text-charcoal uppercase transition-colors hover:bg-gold-light sm:inline-flex"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.nav.enquire}</span>
            </a>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-charcoal/70 backdrop-blur-xs"
            aria-hidden="true"
          />
          <aside className="fixed top-0 bottom-0 left-0 flex w-80 max-w-[85vw] flex-col justify-between border-r border-gold/35 bg-burgundy p-6 text-ivory">
            <div>
              <div className="flex items-center justify-between border-b border-gold/25 pb-4">
                <div>
                  <p className="font-display text-lg font-semibold tracking-wider uppercase">
                    {displayBrandName}
                  </p>
                  <p className="text-[10px] tracking-[0.22em] text-gold-light uppercase">
                    {displayTagline}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded border border-gold/35 p-1.5 text-ivory"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <nav className="mt-5 flex flex-col gap-1">
                {navLinks.map((item) => (
                  <Link
                    key={item.href + item.label}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="rounded px-3 py-2.5 text-sm font-medium tracking-wide text-ivory/90 hover:bg-deep-burgundy hover:text-gold-light"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>

              {categories.length > 0 ? (
                <div className="mt-6 border-t border-gold/20 pt-4">
                  <p className="mb-2 text-[10px] font-semibold tracking-[0.24em] text-gold-light uppercase">
                    {copy.categories.eyebrow}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {categories.map((cat) => (
                      <Link
                        key={cat.slug}
                        href={buildCollectionHref(cat.slug, { isDemoMode })}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "rounded border border-gold/25 bg-deep-burgundy/60 px-2.5 py-2 text-xs text-ivory hover:border-gold"
                        )}
                      >
                        {locale === "mr" && cat.titleMr ? cat.titleMr : cat.title}
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-2.5 border-t border-gold/25 pt-4">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gold px-4 py-2.5 text-xs font-semibold tracking-[0.14em] text-charcoal uppercase"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>{copy.nav.enquire}</span>
              </a>
              <a
                href={brand.social.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-gold/40 px-4 py-2 text-xs text-gold-light"
              >
                <InstagramIcon className="h-3.5 w-3.5" />
                <span>{brand.social.instagramHandle}</span>
              </a>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
      }
    />
  );
}
