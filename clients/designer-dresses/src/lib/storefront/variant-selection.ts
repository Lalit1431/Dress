import type { Product, ProductColorSwatch } from "@/types";
import type { PublicProductVariant, RuntimeProduct } from "@/lib/storefront/public-api";

export interface VariantResolution {
  variants: PublicProductVariant[];
  matchedVariant: PublicProductVariant | null;
  availableQuantity: number | null;
  isOutOfStock: boolean;
  isSizeAvailable: (size: string) => boolean;
  isColorAvailable: (colorName: string) => boolean;
}

function normalizeToken(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

export function matchVariantForCartItem(
  live: RuntimeProduct,
  size: string,
  colorName: string
): PublicProductVariant | null {
  const variants = Array.isArray(live.variants) ? live.variants : [];
  if (variants.length === 0) return null;

  const normSize = normalizeToken(size);
  const normColor = normalizeToken(colorName);
  const hasSizes = Array.isArray(live.sizes) && live.sizes.length > 0;
  const hasColors = Array.isArray(live.colors) && live.colors.length > 0;

  return (
    variants.find((v) => {
      const vSize = normalizeToken(v.size);
      const vColor = normalizeToken(v.colorName);
      const sizeOk = vSize
        ? vSize === normSize
        : !hasSizes && (normSize === "" || normSize === "free size");
      const colorOk = vColor
        ? vColor === normColor
        : !hasColors && (normColor === "" || normColor === "default");
      return sizeOk && colorOk;
    }) ?? null
  );
}

export function resolveProductVariantState(
  product: Product | RuntimeProduct,
  selectedSize: string | null,
  selectedColor: ProductColorSwatch | null
): VariantResolution {
  const runtimeProduct = product as RuntimeProduct;
  const variants = Array.isArray(runtimeProduct.variants) ? runtimeProduct.variants : [];
  const normSize = normalizeToken(selectedSize);
  const normColor = normalizeToken(selectedColor?.name);

  let matchedVariant: PublicProductVariant | null = null;
  if (variants.length > 0) {
    matchedVariant =
      variants.find((variant) => {
        const vSize = normalizeToken(variant.size);
        const vColor = normalizeToken(variant.colorName);
        const sizeMatches =
          !normSize || !vSize ? (!normSize && !vSize) || product.sizes.length === 0 : vSize === normSize;
        const colorMatches =
          !normColor || !vColor
            ? (!normColor && !vColor) || product.colors.length === 0
            : vColor === normColor;
        return sizeMatches && colorMatches;
      }) ??
      variants.find((variant) => {
        const vSize = normalizeToken(variant.size);
        const vColor = normalizeToken(variant.colorName);
        if (normSize && vSize && vSize === normSize && !vColor) return true;
        if (normColor && vColor && vColor === normColor && !vSize) return true;
        return !normSize && !normColor && variants.length === 1;
      }) ??
      null;
  }

  let availableQuantity: number | null = null;
  let isOutOfStock = false;

  if (variants.length > 0) {
    if (matchedVariant) {
      availableQuantity = Math.max(0, matchedVariant.availableQuantity);
      isOutOfStock = !matchedVariant.inStock || availableQuantity <= 0;
    } else if (normSize || normColor) {
      availableQuantity = 0;
      isOutOfStock = true;
    } else {
      const total = variants.reduce((sum, v) => sum + Math.max(0, v.availableQuantity), 0);
      availableQuantity = total;
      isOutOfStock = total <= 0 || variants.every((v) => !v.inStock);
    }
  } else {
    if (typeof runtimeProduct.availableQuantity === "number") {
      availableQuantity = Math.max(0, runtimeProduct.availableQuantity);
      isOutOfStock = runtimeProduct.inStock === false || availableQuantity <= 0;
    } else if (runtimeProduct.inStock === false) {
      availableQuantity = 0;
      isOutOfStock = true;
    }
  }

  const isSizeAvailable = (size: string) => {
    const target = normalizeToken(size);
    if (!target) return true;
    if (variants.length === 0) return !isOutOfStock;
    const hasColorSpecificVariants = variants.some((v) => Boolean(normalizeToken(v.colorName)));
    if (normColor && hasColorSpecificVariants) {
      return variants.some((v) => {
        const vSize = normalizeToken(v.size);
        const vColor = normalizeToken(v.colorName);
        return vSize === target && vColor === normColor && v.inStock && v.availableQuantity > 0;
      });
    }
    return variants.some(
      (v) => normalizeToken(v.size) === target && v.inStock && v.availableQuantity > 0
    );
  };

  const isColorAvailable = (colorName: string) => {
    const target = normalizeToken(colorName);
    if (!target) return true;
    if (variants.length === 0) return !isOutOfStock;
    return variants.some(
      (v) => normalizeToken(v.colorName) === target && v.inStock && v.availableQuantity > 0
    );
  };

  return {
    variants,
    matchedVariant,
    availableQuantity,
    isOutOfStock,
    isSizeAvailable,
    isColorAvailable,
  };
}

export function resolveListingCardImages(
  product: Product | RuntimeProduct,
  explicitlySelectedColor: ProductColorSwatch | null,
  matchedVariant: PublicProductVariant | null,
  fallbackImage: string
): string[] {
  if (explicitlySelectedColor) {
    return resolveColorGalleryImages(product, explicitlySelectedColor, matchedVariant, fallbackImage);
  }
  const rp = product as RuntimeProduct;
  if (rp.defaultImages && rp.defaultImages.length > 0) {
    return rp.defaultImages;
  }
  const galleries = rp.colorGalleries ?? {};
  for (const color of product.colors ?? []) {
    const key = normalizeToken(color.name);
    if (key && galleries[key] && galleries[key].length > 0) {
      return galleries[key];
    }
  }
  for (const list of Object.values(galleries)) {
    if (Array.isArray(list) && list.length > 0) {
      return list;
    }
  }
  return product.images.length > 0 ? product.images : [fallbackImage];
}

export function resolveColorGalleryImages(
  product: Product | RuntimeProduct,
  selectedColor: ProductColorSwatch | null,
  matchedVariant: PublicProductVariant | null,
  fallbackImage: string
): string[] {
  const rp = product as RuntimeProduct;
  const galleries = rp.colorGalleries ?? {};
  const hasAnyColorGalleries = Object.keys(galleries).length > 0;
  const normColor = normalizeToken(selectedColor?.name);
  const normColorId = normalizeToken(matchedVariant?.colorId);

  const colorGallery =
    (normColorId && galleries[normColorId]) ||
    (normColor && galleries[normColor]) ||
    [];

  const baseList: string[] = [];
  if (matchedVariant?.imageUrl) {
    baseList.push(matchedVariant.imageUrl);
  }
  for (const img of colorGallery) {
    if (img && !baseList.includes(img)) baseList.push(img);
  }

  if (baseList.length > 0) return baseList;

  if (rp.defaultImages && rp.defaultImages.length > 0) {
    return rp.defaultImages;
  }

  // Never show another colour's image when colour-specific galleries are configured
  if (hasAnyColorGalleries && normColor) {
    return [fallbackImage];
  }

  return product.images.length > 0 ? product.images : [fallbackImage];
}

export function resolveProductPriceDisplay(
  product: Product | RuntimeProduct,
  matchedVariant: PublicProductVariant | null
): {
  price: number;
  originalPrice: number | undefined;
  discountPct: number;
  minPrice: number;
  maxPrice: number;
  hasPriceRange: boolean;
} {
  const rp = product as RuntimeProduct;
  const variants = Array.isArray(rp.variants) ? rp.variants : [];
  const variantPrices = variants
    .map((v) => v.priceInr)
    .filter((p): p is number => typeof p === "number" && p > 0);
  const minPrice = variantPrices.length > 0 ? Math.min(...variantPrices) : product.price;
  const maxPrice = variantPrices.length > 0 ? Math.max(...variantPrices) : product.price;
  const hasPriceRange = variantPrices.length > 1 && maxPrice > minPrice;

  const price =
    typeof matchedVariant?.priceInr === "number" && matchedVariant.priceInr > 0
      ? matchedVariant.priceInr
      : product.price;
  const originalPrice =
    typeof matchedVariant?.originalPriceInr === "number" && matchedVariant.originalPriceInr > 0
      ? matchedVariant.originalPriceInr
      : product.originalPrice;

  const discountPct =
    originalPrice && originalPrice > price && price > 0
      ? Math.round(((originalPrice - price) / originalPrice) * 100)
      : 0;

  return { price, originalPrice, discountPct, minPrice, maxPrice, hasPriceRange };
}
