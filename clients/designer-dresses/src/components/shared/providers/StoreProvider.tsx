"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useFeatures, usePlatform } from "@/components/shared/providers/PlatformProvider";
import {
  DEFAULT_FALLBACK_IMAGE,
  fetchPublicProductsByIds,
  mapPublicProductToProduct,
  type RuntimeProduct,
} from "@/lib/storefront/public-api";
import {
  buildCartValidationSignature,
  evaluateCartItem,
  type CartItemValidation,
  type CartItemValidationStatus,
  type PreOrderValidationResult,
  type RevalidationResult,
  type WishlistEntry,
} from "@/lib/storefront/cart-validation";
import { matchVariantForCartItem } from "@/lib/storefront/variant-selection";
import type { CartItem, Product, ProductColorSwatch } from "@/types";

export type {
  CartItemValidation,
  CartItemValidationStatus,
  PreOrderValidationResult,
  RevalidationResult,
  WishlistEntry,
};

interface StoreContextValue {
  cartItems: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  hasHiddenPriceItems: boolean;
  hasAllHiddenPriceItems: boolean;
  cartValidationByKey: Record<string, CartItemValidation>;
  hasBlockedCartItems: boolean;
  revalidationStatus: "idle" | "loading" | "ready" | "error";
  revalidationError: string | null;
  revalidateSavedItems: () => Promise<RevalidationResult>;
  revalidateBeforeOrder: (options?: {
    confirmedPriceSignature?: string;
  }) => Promise<PreOrderValidationResult>;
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

  wishlistIds: string[];
  wishlistProducts: Product[];
  wishlistEntries: WishlistEntry[];
  unavailableProductIds: ReadonlySet<string>;
  wishlistCount: number;
  isWishlistOpen: boolean;
  openWishlist: () => void;
  closeWishlist: () => void;
  isInWishlist: (productId: string) => boolean;
  toggleWishlist: (productId: string) => void;

  quickViewProduct: Product | null;
  openQuickView: (product: Product) => void;
  closeQuickView: () => void;

  isSearchOpen: boolean;
  openSearch: () => void;
  closeSearch: () => void;

  isResellerModalOpen: boolean;
  openResellerModal: () => void;
  closeResellerModal: () => void;

  isAccountModalOpen: boolean;
  openAccountModal: () => void;
  closeAccountModal: () => void;

  isHydrated: boolean;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const CART_STORAGE_KEY = "ddo_bag_v1";
const WISHLIST_STORAGE_KEY = "ddo_wishlist_v1";

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const {
    tenantId,
    isDemoMode,
    products,
    registerRuntimeProducts,
    evictRuntimeProduct,
  } = usePlatform();
  const { hasFeature } = useFeatures();
  const canCart = hasFeature("shoppingCart");
  const canWishlist = hasFeature("wishlist");
  const canQuickView = hasFeature("productQuickView");
  const canSearch = hasFeature("productSearch");
  const canReseller = hasFeature("resellerEnquiries");
  const canAccount = hasFeature("customerAuth") || hasFeature("shoppingCart");

  // Tenant-isolated persistence keys so Jewellery & Designer Dresses never collide in the same browser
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
  const [revalidationStatus, setRevalidationStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [revalidationError, setRevalidationError] = useState<string | null>(null);
  const [unavailableIds, setUnavailableIds] = useState<string[]>([]);
  const [hiddenPriceIds, setHiddenPriceIds] = useState<string[]>([]);
  const [priceNoticeByKey, setPriceNoticeByKey] = useState<
    Record<string, { previousPrice: number; currentPrice: number }>
  >({});

  const initialHydratedTenantRef = useRef<string | null>(null);
  const inFlightPromiseRef = useRef<Promise<RevalidationResult> | null>(null);
  const inFlightKeyRef = useRef<string | null>(null);
  const reqSeqRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);
  const cartRevisionRef = useRef(0);
  const isOrderingRef = useRef(false);

  const cartItemsRef = useRef(cartItems);
  const wishlistIdsRef = useRef(wishlistIds);
  const productsRef = useRef(products);
  const unavailableIdsRef = useRef(unavailableIds);
  const hiddenPriceIdsRef = useRef(hiddenPriceIds);
  const priceNoticeRef = useRef(priceNoticeByKey);

  useEffect(() => {
    cartItemsRef.current = cartItems;
    wishlistIdsRef.current = wishlistIds;
    productsRef.current = products;
    unavailableIdsRef.current = unavailableIds;
    hiddenPriceIdsRef.current = hiddenPriceIds;
    priceNoticeRef.current = priceNoticeByKey;
  }, [cartItems, wishlistIds, products, unavailableIds, hiddenPriceIds, priceNoticeByKey]);

  const buildResultFromMaps = useCallback(
    (
      items: CartItem[],
      productMap: Map<string, RuntimeProduct>,
      unavailSet: Set<string>,
      hiddenSet: Set<string>,
      notices: Record<string, { previousPrice: number; currentPrice: number }>,
      cartChangedDuringValidation: boolean
    ): RevalidationResult => {
      const validationByKey: Record<string, CartItemValidation> = {};
      const priceChangedKeys: string[] = [];
      let subtotal = 0;
      let hasHiddenPriceItems = false;
      let visibleCount = 0;

      for (const item of items) {
        const live = productMap.get(item.productId);
        const notice = notices[item.key];
        const v = evaluateCartItem(
          item,
          live,
          unavailSet.has(item.productId),
          hiddenSet.has(item.productId),
          notice
        );
        validationByKey[item.key] = v;
        if (v.priceChanged) {
          priceChangedKeys.push(item.key);
        }
        if (v.hidePrice) {
          hasHiddenPriceItems = true;
        } else {
          visibleCount += 1;
          subtotal += item.price * item.quantity;
        }
      }

      const signature = buildCartValidationSignature(
        tenantId || "demo",
        cartRevisionRef.current,
        items,
        validationByKey
      );

      return {
        ok: true,
        signature,
        validatedItems: items,
        validationByKey,
        subtotal,
        hasHiddenPriceItems,
        hasAllHiddenPriceItems: items.length > 0 && visibleCount === 0 && hasHiddenPriceItems,
        priceChangedKeys,
        cartChangedDuringValidation,
      };
    },
    [tenantId]
  );

  const revalidateSavedItems = useCallback(async (): Promise<RevalidationResult> => {
    const startRevision = cartRevisionRef.current;

    if (isDemoMode || !tenantId) {
      const productMap = new Map(
        productsRef.current.map((p) => [p.id, p as RuntimeProduct])
      );
      return buildResultFromMaps(
        cartItemsRef.current,
        productMap,
        new Set<string>(),
        new Set<string>(),
        {},
        false
      );
    }

    const ids = Array.from(
      new Set([
        ...cartItemsRef.current.map((item) => item.productId),
        ...wishlistIdsRef.current,
      ])
    ).filter(Boolean);

    if (ids.length === 0) {
      setUnavailableIds([]);
      setHiddenPriceIds([]);
      setRevalidationStatus("ready");
      setRevalidationError(null);
      return buildResultFromMaps(
        [],
        new Map(),
        new Set(),
        new Set(),
        {},
        cartRevisionRef.current !== startRevision
      );
    }

    const requestKey = `${tenantId}:${[...ids].sort().join(",")}:rev${startRevision}`;
    if (inFlightPromiseRef.current && inFlightKeyRef.current === requestKey) {
      return inFlightPromiseRef.current;
    }

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;
    const seq = ++reqSeqRef.current;

    setRevalidationStatus("loading");
    setRevalidationError(null);

    const promise = fetchPublicProductsByIds(tenantId, ids, controller.signal)
      .then((res): RevalidationResult => {
        if (controller.signal.aborted || seq !== reqSeqRef.current) {
          return {
            ok: false,
            error: "Superseded by a newer verification request.",
            signature: "",
            validatedItems: cartItemsRef.current,
            validationByKey: {},
            subtotal: 0,
            hasHiddenPriceItems: false,
            hasAllHiddenPriceItems: false,
            priceChangedKeys: [],
            cartChangedDuringValidation: true,
          };
        }

        const mapped = res.items.map((p) => mapPublicProductToProduct(p, tenantId));
        const byId = new Map(mapped.map((p) => [p.id, p]));
        const missingIds = res.requestedIds.filter((id) => !byId.has(id));

        if (mapped.length > 0) {
          registerRuntimeProducts(mapped);
        }
        for (const missingId of missingIds) {
          evictRuntimeProduct(missingId);
        }

        const nextUnavailSet = new Set(unavailableIdsRef.current);
        for (const id of mapped.map((m) => m.id)) nextUnavailSet.delete(id);
        for (const id of missingIds) nextUnavailSet.add(id);
        setUnavailableIds(Array.from(nextUnavailSet));

        const nextHiddenSet = new Set(hiddenPriceIdsRef.current);
        for (const m of mapped) {
          if (m.hidePrice) nextHiddenSet.add(m.id);
          else nextHiddenSet.delete(m.id);
        }
        setHiddenPriceIds(Array.from(nextHiddenSet));

        const currentCart = cartItemsRef.current;
        const nextNotices: Record<string, { previousPrice: number; currentPrice: number }> = {
          ...priceNoticeRef.current,
        };

        const refreshedCart = currentCart.map((item) => {
          const live = byId.get(item.productId);
          if (!live) return item;

          const matched = matchVariantForCartItem(live, item.size, item.color.name);
          const effectiveLivePrice =
            typeof matched?.priceInr === "number" && matched.priceInr > 0
              ? matched.priceInr
              : live.price;
          const nextPrice = live.hidePrice ? 0 : effectiveLivePrice;
          if (live.hidePrice) {
            delete nextNotices[item.key];
          } else if (item.price !== effectiveLivePrice) {
            nextNotices[item.key] = {
              previousPrice: item.price,
              currentPrice: effectiveLivePrice,
            };
          }

          const colorKey = item.color.name.trim().toLowerCase();
          const colorGallery = live.colorGalleries?.[colorKey];
          const nextImage =
            matched?.imageUrl ||
            (colorGallery && colorGallery[0]) ||
            (live.defaultImages && live.defaultImages[0]) ||
            live.images[0] ||
            item.image;
          return {
            ...item,
            slug: live.slug,
            code: live.code,
            name: live.name,
            category: live.category,
            image: nextImage,
            price: nextPrice,
          };
        });

        setCartItems((prev) => {
          let changed = false;
          const merged = prev.map((item) => {
            const live = byId.get(item.productId);
            if (!live) return item;
            const matched = matchVariantForCartItem(live, item.size, item.color.name);
            const effectiveLivePrice =
              typeof matched?.priceInr === "number" && matched.priceInr > 0
                ? matched.priceInr
                : live.price;
            const nextPrice = live.hidePrice ? 0 : effectiveLivePrice;
            const colorKey = item.color.name.trim().toLowerCase();
            const colorGallery = live.colorGalleries?.[colorKey];
            const nextImage =
              matched?.imageUrl ||
              (colorGallery && colorGallery[0]) ||
              (live.defaultImages && live.defaultImages[0]) ||
              live.images[0] ||
              item.image;
            if (
              item.name !== live.name ||
              item.slug !== live.slug ||
              item.code !== live.code ||
              item.category !== live.category ||
              item.image !== nextImage ||
              item.price !== nextPrice
            ) {
              changed = true;
              return {
                ...item,
                slug: live.slug,
                code: live.code,
                name: live.name,
                category: live.category,
                image: nextImage,
                price: nextPrice,
              };
            }
            return item;
          });
          return changed ? merged : prev;
        });

        setPriceNoticeByKey(nextNotices);
        setRevalidationStatus("ready");
        setRevalidationError(null);

        const combinedProductMap = new Map(
          productsRef.current.map((p) => [p.id, p as RuntimeProduct])
        );
        for (const [id, prod] of byId) {
          combinedProductMap.set(id, prod);
        }

        return buildResultFromMaps(
          refreshedCart,
          combinedProductMap,
          nextUnavailSet,
          nextHiddenSet,
          nextNotices,
          cartRevisionRef.current !== startRevision
        );
      })
      .catch((err): RevalidationResult => {
        if (controller.signal.aborted || seq !== reqSeqRef.current) {
          return {
            ok: false,
            error: "Verification was cancelled.",
            signature: "",
            validatedItems: cartItemsRef.current,
            validationByKey: {},
            subtotal: 0,
            hasHiddenPriceItems: false,
            hasAllHiddenPriceItems: false,
            priceChangedKeys: [],
            cartChangedDuringValidation: cartRevisionRef.current !== startRevision,
          };
        }
        const msg =
          err instanceof Error ? err.message : "Unable to verify latest prices and stock.";
        setRevalidationStatus("error");
        setRevalidationError(msg);
        return {
          ok: false,
          error: msg,
          signature: "",
          validatedItems: cartItemsRef.current,
          validationByKey: {},
          subtotal: 0,
          hasHiddenPriceItems: false,
          hasAllHiddenPriceItems: false,
          priceChangedKeys: [],
          cartChangedDuringValidation: cartRevisionRef.current !== startRevision,
        };
      })
      .finally(() => {
        if (inFlightPromiseRef.current === promise) {
          inFlightPromiseRef.current = null;
          inFlightKeyRef.current = null;
        }
      });

    inFlightPromiseRef.current = promise;
    inFlightKeyRef.current = requestKey;
    return promise;
  }, [
    isDemoMode,
    tenantId,
    buildResultFromMaps,
    registerRuntimeProducts,
    evictRuntimeProduct,
    setCartItems,
  ]);

  useEffect(() => {
    if (isDemoMode || !tenantId || !isCartHydrated || !isWishlistHydrated) return;
    if (initialHydratedTenantRef.current === tenantId) return;
    initialHydratedTenantRef.current = tenantId;
    if (cartItems.length > 0 || wishlistIds.length > 0) {
      void revalidateSavedItems();
    }
  }, [
    isDemoMode,
    tenantId,
    isCartHydrated,
    isWishlistHydrated,
    cartItems.length,
    wishlistIds.length,
    revalidateSavedItems,
  ]);

  useEffect(() => {
    if (isDemoMode || !tenantId || typeof document === "undefined") return;
    const onVisibility = () => {
      if (
        document.visibilityState === "visible" &&
        (cartItemsRef.current.length > 0 || wishlistIdsRef.current.length > 0)
      ) {
        void revalidateSavedItems();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [isDemoMode, tenantId, revalidateSavedItems]);

  const openCart = useCallback(() => {
    if (!canCart) return;
    setIsWishlistOpen(false);
    setIsSearchOpen(false);
    setIsCartOpen(true);
    void revalidateSavedItems();
  }, [canCart, revalidateSavedItems]);

  const closeCart = useCallback(() => setIsCartOpen(false), []);

  const openWishlist = useCallback(() => {
    if (!canWishlist) return;
    setIsCartOpen(false);
    setIsSearchOpen(false);
    setIsWishlistOpen(true);
    void revalidateSavedItems();
  }, [canWishlist, revalidateSavedItems]);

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
      const rt = product as RuntimeProduct;
      if (!isDemoMode && rt.inStock === false) return;

      const selectedColor =
        options?.color ?? product.colors[0] ?? { name: "Default", hex: "#651C32" };
      const selectedSize =
        options?.size ??
        product.sizes[0] ??
        rt.variants?.find((v) => v.inStock)?.size ??
        "Free Size";

      let maxAvailable: number | null =
        typeof rt.availableQuantity === "number" ? rt.availableQuantity : null;
      const variants = rt.variants;
      if (!isDemoMode && Array.isArray(variants) && variants.length > 0) {
        const hasSizes = Array.isArray(product.sizes) && product.sizes.length > 0;
        const hasColors = Array.isArray(product.colors) && product.colors.length > 0;
        const matched = variants.find((v) => {
          const vSize = (v.size ?? "").trim().toLowerCase();
          const vColor = (v.colorName ?? "").trim().toLowerCase();
          const normSize = selectedSize.trim().toLowerCase();
          const normColor = selectedColor.name.trim().toLowerCase();
          const sizeOk = vSize
            ? vSize === normSize
            : !hasSizes && (normSize === "" || normSize === "free size");
          const colorOk = vColor
            ? vColor === normColor
            : !hasColors && (normColor === "" || normColor === "default");
          return sizeOk && colorOk;
        });
        if (!matched || !matched.inStock || matched.availableQuantity <= 0) {
          return;
        }
        maxAvailable = matched.availableQuantity;
      }

      const qtyToAdd = Math.max(1, options?.quantity ?? 1);
      const key = `${product.id}__${selectedSize}__${selectedColor.name}`;
      cartRevisionRef.current += 1;

      setCartItems((prev) => {
        const existingIndex = prev.findIndex((item) => item.key === key);
        if (existingIndex >= 0) {
          return prev.map((item, idx) => {
            if (idx !== existingIndex) return item;
            const nextQty = item.quantity + qtyToAdd;
            return {
              ...item,
              quantity:
                typeof maxAvailable === "number" ? Math.min(nextQty, Math.max(1, maxAvailable)) : nextQty,
            };
          });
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
            image: product.images[0] || DEFAULT_FALLBACK_IMAGE,
            price: product.hidePrice ? 0 : product.price,
            size: selectedSize,
            color: selectedColor,
            quantity:
              typeof maxAvailable === "number" ? Math.min(qtyToAdd, Math.max(1, maxAvailable)) : qtyToAdd,
          },
        ];
      });
      setIsCartOpen(true);
    },
    [canCart, isDemoMode, setCartItems]
  );

  const removeFromCart = useCallback(
    (itemKey: string) => {
      cartRevisionRef.current += 1;
      setCartItems((prev) => prev.filter((item) => item.key !== itemKey));
    },
    [setCartItems]
  );

  const updateCartQuantity = useCallback(
    (itemKey: string, delta: number) => {
      cartRevisionRef.current += 1;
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

  const clearCart = useCallback(() => {
    cartRevisionRef.current += 1;
    setCartItems([]);
  }, [setCartItems]);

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

  const unavailableProductIds = useMemo(
    () => new Set<string>(unavailableIds),
    [unavailableIds]
  );

  const wishlistEntries = useMemo<WishlistEntry[]>(
    () =>
      wishlistIds.map((id) => {
        const found = (products.find((p) => p.id === id) as RuntimeProduct | undefined) ?? null;
        return {
          id,
          product: found,
          unavailable: unavailableProductIds.has(id),
        };
      }),
    [wishlistIds, products, unavailableProductIds]
  );

  const wishlistProducts = useMemo(
    () =>
      wishlistEntries
        .map((entry) => entry.product)
        .filter((p): p is RuntimeProduct => Boolean(p)),
    [wishlistEntries]
  );

  const hiddenPriceProductIds = useMemo(
    () => new Set<string>(hiddenPriceIds),
    [hiddenPriceIds]
  );

  const cartValidationByKey = useMemo<Record<string, CartItemValidation>>(() => {
    const productMap = new Map(products.map((p) => [p.id, p as RuntimeProduct]));
    const result: Record<string, CartItemValidation> = {};

    for (const item of cartItems) {
      result[item.key] = evaluateCartItem(
        item,
        productMap.get(item.productId),
        unavailableProductIds.has(item.productId),
        hiddenPriceProductIds.has(item.productId),
        priceNoticeByKey[item.key]
      );
    }

    return result;
  }, [cartItems, products, unavailableProductIds, hiddenPriceProductIds, priceNoticeByKey]);

  const hasBlockedCartItems = useMemo(
    () =>
      Object.values(cartValidationByKey).some(
        (v) =>
          v.status === "unavailable" ||
          v.status === "invalid_variant" ||
          v.status === "insufficient_stock"
      ),
    [cartValidationByKey]
  );

  const hasHiddenPriceItems = useMemo(
    () => Object.values(cartValidationByKey).some((v) => v.hidePrice),
    [cartValidationByKey]
  );

  const hasAllHiddenPriceItems = useMemo(
    () =>
      cartItems.length > 0 &&
      hasHiddenPriceItems &&
      cartItems.every((item) => cartValidationByKey[item.key]?.hidePrice),
    [cartItems, hasHiddenPriceItems, cartValidationByKey]
  );

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const cartSubtotal = useMemo(
    () =>
      cartItems.reduce((sum, item) => {
        const validation = cartValidationByKey[item.key];
        if (validation?.hidePrice) return sum;
        return sum + item.price * item.quantity;
      }, 0),
    [cartItems, cartValidationByKey]
  );

  const revalidateBeforeOrder = useCallback(
    async (options?: {
      confirmedPriceSignature?: string;
    }): Promise<PreOrderValidationResult> => {
      if (isOrderingRef.current) {
        return {
          ok: false,
          blockedReason: "Verification is already in progress.",
        };
      }
      if (cartItemsRef.current.length === 0) {
        return {
          ok: false,
          blockedReason: "Your shopping bag is empty.",
        };
      }
      isOrderingRef.current = true;
      try {
        let res = await revalidateSavedItems();
        if (res.cartChangedDuringValidation) {
          res = await revalidateSavedItems();
        }
        if (!res.ok) {
          return {
            ok: false,
            blockedReason:
              res.error ||
              "Unable to verify live availability. Please check your connection and retry.",
            result: res,
          };
        }
        if (res.validatedItems.length === 0) {
          return {
            ok: false,
            blockedReason: "Your shopping bag is empty.",
            result: res,
          };
        }
        if (res.cartChangedDuringValidation) {
          return {
            ok: false,
            blockedReason: "Your bag was modified during verification. Please try again.",
            result: res,
          };
        }
        const blocked = res.validatedItems.some((item) => {
          const v = res.validationByKey[item.key];
          return (
            v?.status === "unavailable" ||
            v?.status === "invalid_variant" ||
            v?.status === "insufficient_stock"
          );
        });
        if (blocked) {
          return {
            ok: false,
            blockedReason: "Please remove or update unavailable items before ordering.",
            result: res,
          };
        }
        if (
          res.priceChangedKeys.length > 0 &&
          options?.confirmedPriceSignature !== res.signature
        ) {
          return {
            ok: false,
            requiresPriceConfirmation: true,
            blockedReason:
              "Prices for one or more items in your bag have changed. Review the updated prices and click Confirm Updated Prices & Enquire to proceed.",
            result: res,
          };
        }
        if (
          options?.confirmedPriceSignature === res.signature &&
          res.priceChangedKeys.length > 0
        ) {
          setPriceNoticeByKey({});
        }
        return { ok: true, result: res };
      } finally {
        isOrderingRef.current = false;
      }
    },
    [revalidateSavedItems]
  );

  const value = useMemo<StoreContextValue>(
    () => ({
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
      isCartOpen: canCart && isCartOpen,
      openCart,
      closeCart,
      addToCart,
      removeFromCart,
      updateCartQuantity,
      clearCart,
      wishlistIds,
      wishlistProducts,
      wishlistEntries,
      unavailableProductIds,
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
      hasHiddenPriceItems,
      hasAllHiddenPriceItems,
      cartValidationByKey,
      hasBlockedCartItems,
      revalidationStatus,
      revalidationError,
      revalidateSavedItems,
      revalidateBeforeOrder,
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
      wishlistEntries,
      unavailableProductIds,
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
