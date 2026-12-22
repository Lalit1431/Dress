"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Search,
  User,
  Heart,
  ShoppingBag,
  Menu,
  X,
  ChevronDown,
  MessageCircle,
  LayoutDashboard,
} from "lucide-react";
import { InstagramIcon } from "@/components/shared/ui/Icons";
import { primaryNavItems, megaMenuCategories } from "@/data/navigation";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useCustomerAuth } from "@/components/shared/providers/CustomerAuthProvider";
import { useBrand, useFeatures, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { MegaMenu } from "@/components/shared/layout/MegaMenu";
import { OverrideSlotRenderer } from "@/lib/templates/component-registry";
import { buildGeneralWhatsAppUrl, cn } from "@/lib/utils";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";

export function Header() {
  const {
    cartCount,
    wishlistCount,
    openCart,
    openWishlist,
    openSearch,
    openAccountModal,
    isHydrated,
  } = useStore();
  const { brand } = useBrand();
  const { hasFeature } = useFeatures();
  const { customer, authenticated } = useCustomerAuth();
  const { isDemoMode, designVariant } = usePackage();
  const { source, categories } = usePlatform();

  const canSearch = hasFeature("productSearch");
  const canWishlist = hasFeature("wishlist");
  const canCart = hasFeature("shoppingCart");
  const canMegaMenu = hasFeature("megaMenu");
  const canReseller = hasFeature("resellerEnquiries");
  const canAdmin = hasFeature("adminDashboard");
  const canAccount = hasFeature("customerAuth") || canCart;

  const isDynamicCategoryNav =
    !isDemoMode ||
    ((source === "d1_tenant" || brand.industry === "jewellery" || designVariant === "jewellery") &&
      categories.length > 0);

  const effectiveMegaCategories = useMemo(
    () =>
      isDynamicCategoryNav
        ? categories.map((c) => ({
            label: c.title,
            href: buildCollectionHref(c.slug, { isDemoMode }),
          }))
        : megaMenuCategories,
    [isDynamicCategoryNav, categories, isDemoMode]
  );

  const navItems = useMemo(() => {
    if (isDynamicCategoryNav) {
      const catNav = categories.slice(0, canMegaMenu ? 3 : 2).map((c) => ({
        label: c.title,
        href: buildCollectionHref(c.slug, { isDemoMode }),
      }));
      return [
        { label: "Home", href: "/" },
        ...(canMegaMenu
          ? [{ label: "New Arrivals", href: buildCollectionHref("new-arrivals", { isDemoMode }) }]
          : []),
        {
          label: "Collections",
          href: buildCollectionHref("all", { isDemoMode }),
          hasMegaMenu: canMegaMenu && categories.length > 0,
        },
        ...catNav,
        ...(canReseller ? [{ label: "Wholesale & Resellers", href: "/#wholesale" }] : []),
        { label: "About", href: "/about" },
        { label: "Contact", href: "/contact" },
      ];
    }

    if (!canMegaMenu && !canReseller) {
      return [
        { label: "Home", href: "/" },
        { label: "Collections", href: buildCollectionHref("all", { isDemoMode }) },
        { label: "Lehengas", href: buildCollectionHref("lehengas", { isDemoMode }) },
        { label: "Sarees", href: buildCollectionHref("sarees", { isDemoMode }) },
        { label: "About Us", href: "/about" },
        { label: "Contact", href: "/contact" },
      ];
    }
    return [
      ...primaryNavItems.filter((item) =>
        item.href === "/#wholesale" ? canReseller : true
      ),
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
    ];
  }, [isDynamicCategoryNav, categories, canMegaMenu, canReseller, isDemoMode]);

  const [isScrolled, setIsScrolled] = useState(false);
  const [isMegaMenuOpen, setIsMegaMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMobileCollectionsOpen, setIsMobileCollectionsOpen] = useState(false);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isMobileMenuOpen]);

  const hasWhatsapp = Boolean(brand.contact.whatsappDigits?.trim());
  const generalWhatsappUrl = hasWhatsapp
    ? buildGeneralWhatsAppUrl(undefined, {
        brandName: brand.businessName,
        whatsappDigits: brand.contact.whatsappDigits,
        defaultMessage: brand.contact.whatsappDefaultMessage,
      })
    : null;

  return (
    <OverrideSlotRenderer
      slot="Header"
      fallback={
        <>
      <header
        className={cn(
          "sticky top-0 z-40 w-full border-b transition-all duration-300",
          isScrolled
            ? "border-gold/30 bg-ivory/95 shadow-[0_8px_32px_-18px_rgba(36,33,36,0.18)] backdrop-blur-md"
            : "border-gold/20 bg-ivory"
        )}
        onMouseLeave={() => setIsMegaMenuOpen(false)}
      >
        {/* Top Row */}
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:h-20 lg:px-12">
          {/* Left: Mobile menu button + Desktop Search */}
          <div className="flex items-center gap-2 lg:w-1/4">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="text-charcoal hover:text-burgundy flex h-10 w-10 cursor-pointer items-center justify-center transition-colors lg:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={1.6} />
            </button>

            {canSearch ? (
              <button
                type="button"
                onClick={openSearch}
                aria-label="Search collections"
                className="group text-charcoal hover:text-burgundy flex cursor-pointer items-center gap-2.5 py-2 transition-colors"
              >
                <Search className="h-[18px] w-[18px]" strokeWidth={1.6} />
                <span className="hidden text-[11px] font-medium tracking-[0.22em] uppercase lg:inline">
                  Search
                </span>
              </button>
            ) : (
              <Link
                href={buildCollectionHref("all", { isDemoMode })}
                className="hidden text-[11px] font-medium tracking-[0.2em] uppercase text-charcoal hover:text-burgundy lg:inline-block"
              >
                Catalogue
              </Link>
            )}
          </div>

          {/* Center: Luxury Typographic Wordmark / Custom Logo */}
          <div className="flex flex-col items-center justify-center text-center lg:w-2/4">
            <Link
              href="/"
              className="group focus-visible:ring-gold inline-flex flex-col items-center focus-visible:ring-2 focus-visible:outline-none"
            >
              {brand.logoUrl ? (
                <div className="flex items-center gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={brand.logoUrl}
                    alt={`${brand.businessName} logo`}
                    className="h-8 w-8 rounded-full border border-gold/40 object-cover sm:h-9 sm:w-9"
                  />
                  <span className="font-display text-charcoal group-hover:text-burgundy text-[13px] font-medium tracking-[0.08em] whitespace-nowrap transition-colors sm:text-xl sm:tracking-[0.12em]">
                    {brand.logoTextTop}
                  </span>
                </div>
              ) : (
                <>
                  <span className="font-display text-charcoal group-hover:text-burgundy text-[13px] font-medium tracking-[0.08em] whitespace-nowrap transition-colors sm:text-2xl sm:tracking-[0.12em] lg:text-[1.65rem]">
                    {brand.logoTextTop}
                  </span>
                  <span className="text-burgundy mt-0.5 flex items-center gap-2 text-[9px] font-medium tracking-[0.38em] uppercase sm:text-[10px]">
                    <span className="bg-gold hidden h-px w-4 sm:inline-block" aria-hidden="true" />
                    {brand.logoTextBottom}
                    <span className="bg-gold hidden h-px w-4 sm:inline-block" aria-hidden="true" />
                  </span>
                </>
              )}
            </Link>
          </div>

          {/* Right: Admin Demo (if Advanced Demo), Account, Wishlist, Shopping Bag, or WhatsApp in Basic */}
          <div className="flex items-center justify-end gap-1.5 sm:gap-3 lg:w-1/4">
            {canAdmin && isDemoMode ? (
              <Link
                href="/demo/admin"
                className="hidden items-center gap-1.5 rounded-full border border-burgundy/30 bg-burgundy/10 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-burgundy transition-colors hover:bg-burgundy hover:text-ivory md:inline-flex"
              >
                <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Admin</span>
              </Link>
            ) : null}

            {canAccount ? (
              <button
                type="button"
                onClick={openAccountModal}
                aria-label={authenticated && customer ? `Account (${customer.fullName})` : "Account"}
                className="text-charcoal hover:text-burgundy hidden h-10 cursor-pointer items-center justify-center gap-1.5 px-2 transition-colors sm:inline-flex"
              >
                <User className="h-[18px] w-[18px]" strokeWidth={1.6} />
                {authenticated && customer ? (
                  <span className="max-w-[96px] truncate text-[11px] font-medium tracking-[0.06em]">
                    {customer.fullName.split(" ")[0]}
                  </span>
                ) : null}
              </button>
            ) : null}

            {canWishlist ? (
              <button
                type="button"
                onClick={openWishlist}
                aria-label={`Wishlist (${isHydrated ? wishlistCount : 0} items)`}
                className="text-charcoal hover:text-burgundy relative flex h-10 w-10 cursor-pointer items-center justify-center transition-colors"
              >
                <Heart className="h-[18px] w-[18px]" strokeWidth={1.6} />
                <AnimatePresence>
                  {isHydrated && wishlistCount > 0 ? (
                    <motion.span
                      key={wishlistCount}
                      initial={prefersReduced ? { scale: 1 } : { scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.5, opacity: 0 }}
                      className="bg-burgundy text-ivory absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-semibold"
                    >
                      {wishlistCount}
                    </motion.span>
                  ) : null}
                </AnimatePresence>
              </button>
            ) : null}

            {canCart ? (
              <button
                type="button"
                onClick={openCart}
                aria-label={`Shopping bag (${isHydrated ? cartCount : 0} items)`}
                className="text-charcoal hover:text-burgundy relative flex h-10 cursor-pointer items-center gap-1.5 px-2 transition-colors"
              >
                <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={1.6} />
                <span className="hidden text-[11px] font-medium tracking-[0.2em] uppercase xl:inline">
                  Bag
                </span>
                <AnimatePresence>
                  {isHydrated && cartCount > 0 ? (
                    <motion.span
                      key={cartCount}
                      initial={prefersReduced ? { scale: 1 } : { scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.5, opacity: 0 }}
                      className="bg-burgundy text-ivory flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-semibold"
                    >
                      {cartCount}
                    </motion.span>
                  ) : null}
                </AnimatePresence>
              </button>
            ) : generalWhatsappUrl ? (
              <a
                href={generalWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 border border-burgundy/35 bg-white px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.16em] text-burgundy transition-colors hover:bg-burgundy hover:text-ivory"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Enquire</span>
              </a>
            ) : null}
          </div>
        </div>

        {/* Desktop Secondary Horizontal Menu */}
        <nav
          aria-label="Primary navigation"
          className="border-gold/15 bg-ivory/95 hidden border-t lg:block"
        >
          <ul className="mx-auto flex max-w-[1440px] items-center justify-center gap-6 px-6 py-3 xl:gap-8">
            {navItems.map((item) => {
              const isCollections = Boolean("hasMegaMenu" in item && item.hasMegaMenu && canMegaMenu);
              return (
                <li
                  key={item.label}
                  onMouseEnter={() => setIsMegaMenuOpen(isCollections)}
                >
                  <Link
                    href={item.href}
                    onClick={() => setIsMegaMenuOpen(false)}
                    className={cn(
                      "editorial-link text-charcoal/85 hover:text-burgundy py-0.5 text-[11px] font-medium tracking-[0.2em] uppercase transition-colors",
                      isCollections && isMegaMenuOpen && "text-burgundy"
                    )}
                  >
                    <span>{item.label}</span>
                    {isCollections ? (
                      <ChevronDown
                        className={cn(
                          "h-3 w-3 transition-transform duration-200",
                          isMegaMenuOpen && "rotate-180"
                        )}
                        aria-hidden="true"
                      />
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Collections Mega Menu (Premium & Advanced only) */}
        {canMegaMenu ? (
          <MegaMenu isOpen={isMegaMenuOpen} onClose={() => setIsMegaMenuOpen(false)} />
        ) : null}
      </header>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {isMobileMenuOpen ? (
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
            className="bg-charcoal/60 fixed inset-0 z-50 backdrop-blur-xs lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation menu"
            onClick={() => setIsMobileMenuOpen(false)}
          >
            <motion.aside
              initial={prefersReduced ? { x: 0 } : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={prefersReduced ? { x: 0 } : { x: "-100%" }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="bg-ivory flex h-full w-[86%] max-w-sm flex-col justify-between overflow-y-auto p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <div className="border-gold/25 flex items-center justify-between border-b pb-4">
                  <div>
                    <p className="font-display text-charcoal text-lg tracking-[0.1em]">
                      {brand.logoTextTop}
                    </p>
                    <p className="text-burgundy text-[9px] tracking-[0.34em] uppercase">
                      {brand.logoTextBottom}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMobileMenuOpen(false)}
                    aria-label="Close mobile menu"
                    className="border-charcoal/15 text-charcoal hover:border-burgundy hover:text-burgundy flex h-9 w-9 cursor-pointer items-center justify-center border"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <ul className="mt-6 space-y-1">
                  {navItems.map((item) => {
                    if ("hasMegaMenu" in item && item.hasMegaMenu && canMegaMenu) {
                      return (
                        <li key={item.label} className="border-gold/15 border-b py-2">
                          <button
                            type="button"
                            onClick={() => setIsMobileCollectionsOpen((prev) => !prev)}
                            aria-expanded={isMobileCollectionsOpen}
                            className="text-charcoal flex w-full cursor-pointer items-center justify-between py-2 text-xs font-medium tracking-[0.2em] uppercase"
                          >
                            <span>{item.label}</span>
                            <ChevronDown
                              className={cn(
                                "h-4 w-4 transition-transform",
                                isMobileCollectionsOpen && "rotate-180"
                              )}
                            />
                          </button>
                          {isMobileCollectionsOpen ? (
                            <ul className="border-gold/40 mt-1 mb-2 space-y-1.5 border-l pl-4">
                              {effectiveMegaCategories.map((sub) => (
                                <li key={sub.href}>
                                  <Link
                                    href={sub.href}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                    className="text-muted-text hover:text-burgundy block py-1 text-xs"
                                  >
                                    {sub.label}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </li>
                      );
                    }
                    return (
                      <li key={item.label} className="border-gold/15 border-b">
                        <Link
                          href={item.href}
                          onClick={() => setIsMobileMenuOpen(false)}
                          className="text-charcoal hover:text-burgundy block py-3.5 text-xs font-medium tracking-[0.2em] uppercase transition-colors"
                        >
                          {item.label}
                        </Link>
                      </li>
                    );
                  })}

                  {canAdmin && isDemoMode ? (
                    <li className="border-gold/15 border-b">
                      <Link
                        href="/demo/admin"
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="text-burgundy flex items-center gap-2 py-3.5 text-xs font-semibold tracking-[0.2em] uppercase"
                      >
                        <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                        <span>Admin Dashboard Demo</span>
                      </Link>
                    </li>
                  ) : null}
                </ul>
              </div>

              <div className="border-gold/25 mt-8 space-y-3 border-t pt-5">
                {generalWhatsappUrl ? (
                  <a
                    href={generalWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-burgundy text-ivory hover:bg-deep-burgundy flex w-full items-center justify-center gap-2 px-4 py-3 text-[11px] font-medium tracking-[0.18em] uppercase transition-colors"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Shop on WhatsApp</span>
                  </a>
                ) : null}
                {brand.social.instagramUrl ? (
                  <a
                    href={brand.social.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="border-charcoal/25 text-charcoal hover:border-burgundy hover:text-burgundy flex w-full items-center justify-center gap-2 border px-4 py-2.5 text-[11px] font-medium tracking-[0.18em] uppercase transition-colors"
                  >
                    <InstagramIcon className="h-4 w-4" />
                    <span>{brand.social.instagramHandle || "Instagram"}</span>
                  </a>
                ) : null}
              </div>
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
      }
    />
  );
}
