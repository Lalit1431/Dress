import type { RuntimeProduct } from "@/lib/storefront/public-api";
import type { CartItem } from "@/types";

export type CartItemValidationStatus =
  | "valid"
  | "unavailable"
  | "invalid_variant"
  | "insufficient_stock"
  | "price_hidden";

export interface CartItemValidation {
  status: CartItemValidationStatus;
  priceChanged: boolean;
  previousPrice?: number;
  currentPrice?: number;
  hidePrice: boolean;
  availableQuantity: number;
  variantSku?: string;
  message?: string;
}

export interface WishlistEntry {
  id: string;
  product: RuntimeProduct | null;
  unavailable: boolean;
}

export interface RevalidationResult {
  ok: boolean;
  error?: string;
  signature: string;
  validatedItems: CartItem[];
  validationByKey: Record<string, CartItemValidation>;
  subtotal: number;
  hasHiddenPriceItems: boolean;
  hasAllHiddenPriceItems: boolean;
  priceChangedKeys: string[];
  cartChangedDuringValidation: boolean;
}

export interface PreOrderValidationResult {
  ok: boolean;
  blockedReason?: string;
  requiresPriceConfirmation?: boolean;
  result?: RevalidationResult;
}

export function buildCartValidationSignature(
  tenantId: string,
  revision: number,
  items: CartItem[],
  validationByKey: Record<string, CartItemValidation>
): string {
  const itemParts = items.map((item) => {
    const v = validationByKey[item.key];
    return [
      item.key,
      item.productId,
      item.size,
      item.color.name,
      item.quantity,
      v?.hidePrice ? "hidden" : String(item.price),
      v?.status ?? "unknown",
      v?.availableQuantity ?? 0,
    ].join(":");
  });
  return `${tenantId}|rev=${revision}|${itemParts.join(";")}`;
}

export function evaluateCartItem(
  item: CartItem,
  live: RuntimeProduct | undefined,
  isUnavailable: boolean,
  isHiddenPrice: boolean,
  priceNotice?: { previousPrice: number; currentPrice: number }
): CartItemValidation {
  const basePriceChanged = Boolean(priceNotice);

  if (isUnavailable) {
    return {
      status: "unavailable",
      priceChanged: false,
      hidePrice: isHiddenPrice,
      availableQuantity: 0,
      message: "This product is no longer available.",
    };
  }

  if (!live) {
    return {
      status: isHiddenPrice ? "price_hidden" : "valid",
      priceChanged: isHiddenPrice ? false : basePriceChanged,
      previousPrice: isHiddenPrice ? undefined : priceNotice?.previousPrice,
      currentPrice: isHiddenPrice ? undefined : priceNotice?.currentPrice,
      hidePrice: isHiddenPrice,
      availableQuantity: item.quantity,
    };
  }

  const hidePrice = Boolean(live.hidePrice) || isHiddenPrice;
  const variants = Array.isArray(live.variants) ? live.variants : null;

  if (variants && variants.length > 0) {
    const matched = variants.find(
      (v) =>
        v.size.toLowerCase() === item.size.toLowerCase() &&
        v.colorName.toLowerCase() === item.color.name.toLowerCase()
    );
    if (!matched) {
      return {
        status: "invalid_variant",
        priceChanged: hidePrice ? false : basePriceChanged,
        previousPrice: hidePrice ? undefined : priceNotice?.previousPrice,
        currentPrice: hidePrice ? undefined : priceNotice?.currentPrice,
        hidePrice,
        availableQuantity: 0,
        message: `Selected option (${item.size} · ${item.color.name}) is no longer available.`,
      };
    }
    if (!matched.inStock || matched.availableQuantity <= 0) {
      return {
        status: "unavailable",
        priceChanged: hidePrice ? false : basePriceChanged,
        previousPrice: hidePrice ? undefined : priceNotice?.previousPrice,
        currentPrice: hidePrice ? undefined : priceNotice?.currentPrice,
        hidePrice,
        availableQuantity: 0,
        variantSku: matched.sku,
        message: "Selected variant is out of stock.",
      };
    }
    if (item.quantity > matched.availableQuantity) {
      return {
        status: "insufficient_stock",
        priceChanged: hidePrice ? false : basePriceChanged,
        previousPrice: hidePrice ? undefined : priceNotice?.previousPrice,
        currentPrice: hidePrice ? undefined : priceNotice?.currentPrice,
        hidePrice,
        availableQuantity: matched.availableQuantity,
        variantSku: matched.sku,
        message: `Only ${matched.availableQuantity} available in stock.`,
      };
    }
    return {
      status: hidePrice ? "price_hidden" : "valid",
      priceChanged: hidePrice ? false : basePriceChanged,
      previousPrice: hidePrice ? undefined : priceNotice?.previousPrice,
      currentPrice: hidePrice ? undefined : priceNotice?.currentPrice,
      hidePrice,
      availableQuantity: matched.availableQuantity,
      variantSku: matched.sku,
    };
  }

  if (
    live.inStock === false ||
    (typeof live.availableQuantity === "number" && live.availableQuantity <= 0)
  ) {
    return {
      status: "unavailable",
      priceChanged: hidePrice ? false : basePriceChanged,
      previousPrice: hidePrice ? undefined : priceNotice?.previousPrice,
      currentPrice: hidePrice ? undefined : priceNotice?.currentPrice,
      hidePrice,
      availableQuantity: 0,
      message: "Currently out of stock.",
    };
  }

  if (typeof live.availableQuantity === "number" && item.quantity > live.availableQuantity) {
    return {
      status: "insufficient_stock",
      priceChanged: hidePrice ? false : basePriceChanged,
      previousPrice: hidePrice ? undefined : priceNotice?.previousPrice,
      currentPrice: hidePrice ? undefined : priceNotice?.currentPrice,
      hidePrice,
      availableQuantity: live.availableQuantity,
      message: `Only ${live.availableQuantity} available in stock.`,
    };
  }

  return {
    status: hidePrice ? "price_hidden" : "valid",
    priceChanged: hidePrice ? false : basePriceChanged,
    previousPrice: hidePrice ? undefined : priceNotice?.previousPrice,
    currentPrice: hidePrice ? undefined : priceNotice?.currentPrice,
    hidePrice,
    availableQuantity: live.availableQuantity ?? item.quantity,
  };
}
