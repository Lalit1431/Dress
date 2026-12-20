"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useFeatures, usePlatform } from "@/components/shared/providers/PlatformProvider";
import type { CartItem, Product, ProductColorSwatch } from "@/types";

interface StoreContextValue {
  // Cart state
  cartItems: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addToCart: (
    product: Product,
    options?: { size?: string; color?: ProductColorSwatch; quantity?: number }
  ) => void;
  removeFromCart: (itemKey: string) => void;
  updateCartQuantity: (itemKey: string, delta: number) => void;
  clearCart: () => void;

  // Wishlist state
  wishlistIds: string[];
  wishlistProducts: Product[];
  wishlistCount: number;
  isWishlistOpen: boolean;
  openWishlist: () => void;
  closeWishlist: () => void;
  isInWishlist: (productId: string) => boolean;
  toggleWishlist: (productId: string) => void;

  // Quick View modal
  quickViewProduct: Product | null;
  openQuickView: (product: Product) => void;
  closeQuickView: () => void;

  // Search overlay
  isSearchOpen: boolean;
  openSearch: () => void;
  closeSearch: () => void;

  // Reseller modal
  isResellerModalOpen: boolean;
  openResellerModal: () => void;
  closeResellerModal: () => void;

  // Account modal
  isAccountModalOpen: boolean;
  openAccountModal: () => void;
  closeAccountModal: () => void;

  // Hydration flag
  isHydrated: boolean;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const CART_STORAGE_KEY = "ddo_bag_v1";
const WISHLIST_STORAGE_KEY = "ddo_wishlist_v1";

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { tenantId, products } = usePlatform();
  const { hasFeature } = useFeatures();
  const canCart = hasFeature("shoppingCart");
  const canWishlist = hasFeature("wishlist");
  const canQuickView = hasFeature("productQuickView");
  const canSearch = hasFeature("productSearch");
  const canReseller = hasFeature("resellerEnquiries");
  const canAccount = hasFeature("customerAuth") || hasFeature("shoppingCart");

  // Namespace cart & wishlist keys per tenant to isolate multi-store shoppers
  const cartStorageKey =
    tenantId && tenantId !== "designer-dresses"
      ? `ddo_bag_${tenantId}_v1`
      : CART_STORAGE_KEY;
  const wishlistStorageKey =
    tenantId && tenantId !== "designer-dresses"
      ? `ddo_wishlist_${tenantId}_v1`
      : WISHLIST_STORAGE_KEY;

  const [cartItems, setCartItems, isCartHydrated] = useLocalStorage<CartItem[]>(
    cartStorageKey,
    []
  );
  const [wishlistIds, setWishlistIds, isWishlistHydrated] = useLocalStorage<string[]>(
    wishlistStorageKey,
    []
  );

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isResellerModalOpen, setIsResellerModalOpen] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);

  const openCart = useCallback(() => {
    if (!canCart) return;
    setIsWishlistOpen(false);
    setIsSearchOpen(false);
    setIsCartOpen(true);
  }, [canCart]);

  const closeCart = useCallback(() => setIsCartOpen(false), []);

  const openWishlist = useCallback(() => {
    if (!canWishlist) return;
    setIsCartOpen(false);
    setIsSearchOpen(false);
    setIsWishlistOpen(true);
  }, [canWishlist]);

  const closeWishlist = useCallback(() => setIsWishlistOpen(false), []);

  const openQuickView = useCallback(
    (product: Product) => {
      if (!canQuickView) return;
      setQuickViewProduct(product);
    },
    [canQuickView]
  );

  const closeQuickView = useCallback(() => setQuickViewProduct(null), []);

  const openSearch = useCallback(() => {
    if (!canSearch) return;
    setIsCartOpen(false);
    setIsWishlistOpen(false);
    setIsSearchOpen(true);
  }, [canSearch]);

  const closeSearch = useCallback(() => setIsSearchOpen(false), []);

  const openResellerModal = useCallback(() => {
    if (!canReseller) return;
    setIsResellerModalOpen(true);
  }, [canReseller]);

  const closeResellerModal = useCallback(() => setIsResellerModalOpen(false), []);

  const openAccountModal = useCallback(() => {
    if (!canAccount) return;
    setIsAccountModalOpen(true);
  }, [canAccount]);

  const closeAccountModal = useCallback(() => setIsAccountModalOpen(false), []);

  const addToCart = useCallback(
    (
      product: Product,
      options?: { size?: string; color?: ProductColorSwatch; quantity?: number }
    ) => {
      if (!canCart) return;
      const selectedSize = options?.size ?? product.sizes[0] ?? "M";
      const selectedColor = options?.color ?? product.colors[0];
      const qtyToAdd = options?.quantity ?? 1;
      const key = `${product.id}__${selectedSize}__${selectedColor.name}`;

      setCartItems((prev) => {
        const existingIndex = prev.findIndex((item) => item.key === key);
        if (existingIndex >= 0) {
          return prev.map((item, idx) =>
            idx === existingIndex ? { ...item, quantity: item.quantity + qtyToAdd } : item
          );
        }
        return [
          ...prev,
          {
            key,
            productId: product.id,
            slug: product.slug,
            code: product.code,
            name: product.name,
            category: product.category,
            image: product.images[0],
            price: product.price,
            size: selectedSize,
            color: selectedColor,
            quantity: qtyToAdd,
          },
        ];
      });
      setIsCartOpen(true);
    },
    [canCart, setCartItems]
  );

  const removeFromCart = useCallback(
    (itemKey: string) => {
      setCartItems((prev) => prev.filter((item) => item.key !== itemKey));
    },
    [setCartItems]
  );

  const updateCartQuantity = useCallback(
    (itemKey: string, delta: number) => {
      setCartItems((prev) =>
        prev
          .map((item) =>
            item.key === itemKey ? { ...item, quantity: item.quantity + delta } : item
          )
          .filter((item) => item.quantity > 0)
      );
    },
    [setCartItems]
  );

  const clearCart = useCallback(() => setCartItems([]), [setCartItems]);

  const isInWishlist = useCallback(
    (productId: string) => canWishlist && wishlistIds.includes(productId),
    [canWishlist, wishlistIds]
  );

  const toggleWishlist = useCallback(
    (productId: string) => {
      if (!canWishlist) return;
      setWishlistIds((prev) =>
        prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
      );
    },
    [canWishlist, setWishlistIds]
  );

  const wishlistProducts = useMemo(
    () =>
      wishlistIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p)),
    [wishlistIds, products]
  );

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const cartSubtotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cartItems]
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      cartItems,
      cartCount,
      cartSubtotal,
      isCartOpen: canCart && isCartOpen,
      openCart,
      closeCart,
      addToCart,
      removeFromCart,
      updateCartQuantity,
      clearCart,
      wishlistIds,
      wishlistProducts,
      wishlistCount: wishlistIds.length,
      isWishlistOpen: canWishlist && isWishlistOpen,
      openWishlist,
      closeWishlist,
      isInWishlist,
      toggleWishlist,
      quickViewProduct: canQuickView ? quickViewProduct : null,
      openQuickView,
      closeQuickView,
      isSearchOpen: canSearch && isSearchOpen,
      openSearch,
      closeSearch,
      isResellerModalOpen: canReseller && isResellerModalOpen,
      openResellerModal,
      closeResellerModal,
      isAccountModalOpen: canAccount && isAccountModalOpen,
      openAccountModal,
      closeAccountModal,
      isHydrated: isCartHydrated && isWishlistHydrated,
    }),
    [
      cartItems,
      cartCount,
      cartSubtotal,
      canCart,
      isCartOpen,
      openCart,
      closeCart,
      addToCart,
      removeFromCart,
      updateCartQuantity,
      clearCart,
      wishlistIds,
      wishlistProducts,
      canWishlist,
      isWishlistOpen,
      openWishlist,
      closeWishlist,
      isInWishlist,
      toggleWishlist,
      canQuickView,
      quickViewProduct,
      openQuickView,
      closeQuickView,
      canSearch,
      isSearchOpen,
      openSearch,
      closeSearch,
      canReseller,
      isResellerModalOpen,
      openResellerModal,
      closeResellerModal,
      canAccount,
      isAccountModalOpen,
      openAccountModal,
      closeAccountModal,
      isCartHydrated,
      isWishlistHydrated,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error("useStore must be used inside a StoreProvider");
  }
  return ctx;
}
