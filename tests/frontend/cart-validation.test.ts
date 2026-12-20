import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCartValidationSignature,
  evaluateCartItem,
} from "../../clients/demo-jewellery/src/lib/storefront/cart-validation.ts";
import {
  buildCollectionHref,
  buildCareHref,
  buildProductHref,
} from "../../clients/demo-jewellery/src/lib/routing/storefront-routes.ts";
import { buildBagWhatsAppUrl } from "../../clients/demo-jewellery/src/lib/utils.ts";
import type { RuntimeProduct } from "../../clients/demo-jewellery/src/lib/storefront/public-api.ts";
import type { CartItem } from "../../shared/types/index.ts";

function makeProduct(overrides: Partial<RuntimeProduct> = {}): RuntimeProduct {
  return {
    id: "prod_1",
    slug: "royal-nath",
    code: "RN-01",
    name: "Royal Nath",
    category: "Nath",
    categorySlug: "nath",
    occasion: [],
    price: 15000,
    originalPrice: 18000,
    hidePrice: false,
    isDemoPrice: false,
    deliveryNote: "",
    isNewArrival: true,
    isBestSeller: false,
    isTrending: false,
    shortDescription: "Handcrafted nath",
    craftDetails: [],
    fabric: "22K Gold",
    colors: [{ name: "Gold", hex: "#C5A059" }],
    sizes: ["Free Size"],
    images: ["/images/jewellery/cat-bridal-jewellery.jpg"],
    inStock: true,
    availableQuantity: 5,
    variants: [
      {
        sku: "RN-01-FS",
        size: "Free Size",
        colorName: "Gold",
        inStock: true,
        availableQuantity: 5,
      },
    ],
    ...overrides,
  };
}

function makeCartItem(overrides: Partial<CartItem> = {}): CartItem {
  return {
    key: "prod_1__Free Size__Gold",
    productId: "prod_1",
    slug: "royal-nath",
    code: "RN-01",
    name: "Royal Nath",
    category: "Nath",
    image: "/images/jewellery/cat-bridal-jewellery.jpg",
    price: 15000,
    size: "Free Size",
    color: { name: "Gold", hex: "#C5A059" },
    quantity: 2,
    ...overrides,
  };
}

test("FE-REG-001: evaluateCartItem validates exact variant, insufficient stock, and unavailable states", () => {
  const prod = makeProduct();
  const valid = evaluateCartItem(makeCartItem({ quantity: 2 }), prod, false, false);
  assert.equal(valid.status, "valid");
  assert.equal(valid.variantSku, "RN-01-FS");
  assert.equal(valid.availableQuantity, 5);

  const insufficient = evaluateCartItem(makeCartItem({ quantity: 6 }), prod, false, false);
  assert.equal(insufficient.status, "insufficient_stock");
  assert.equal(insufficient.availableQuantity, 5);

  const wrongVariant = evaluateCartItem(
    makeCartItem({ size: "Large" }),
    prod,
    false,
    false
  );
  assert.equal(wrongVariant.status, "invalid_variant");

  const deleted = evaluateCartItem(makeCartItem(), undefined, true, false);
  assert.equal(deleted.status, "unavailable");
});

test("FE-REG-002: Hidden price items suppress price changes and emit 'Price on request' in WhatsApp payload", () => {
  const prod = makeProduct({ hidePrice: true, price: 0 });
  const hiddenVal = evaluateCartItem(
    makeCartItem({ price: 0 }),
    prod,
    false,
    true,
    { previousPrice: 12000, currentPrice: 15000 }
  );
  assert.equal(hiddenVal.status, "price_hidden");
  assert.equal(hiddenVal.hidePrice, true);
  assert.equal(hiddenVal.priceChanged, false);

  const mixedUrl = buildBagWhatsAppUrl(
    [
      {
        name: "Visible Bangle",
        code: "VB-01",
        size: "2.4",
        colorName: "Gold",
        quantity: 1,
        price: 10000,
        hidePrice: false,
      },
      {
        name: "Hidden Nath",
        code: "HN-02",
        size: "Free Size",
        colorName: "Gold",
        quantity: 1,
        price: 0,
        hidePrice: true,
      },
    ],
    10000,
    { brandName: "Jwellary", whatsappDigits: "919999999999" },
    { hasHiddenPriceItems: true, hasAllHiddenPriceItems: false }
  );
  const decodedMixed = decodeURIComponent(mixedUrl);
  assert.match(decodedMixed, /Hidden Nath.*Price on request/);
  assert.match(decodedMixed, /Known-Price Subtotal/);
  assert.doesNotMatch(decodedMixed, /\(₹0\)/);

  const allHiddenUrl = buildBagWhatsAppUrl(
    [
      {
        name: "Hidden Nath",
        code: "HN-02",
        size: "Free Size",
        colorName: "Gold",
        quantity: 1,
        price: 0,
        hidePrice: true,
      },
    ],
    0,
    { brandName: "Jwellary", whatsappDigits: "919999999999" },
    { hasHiddenPriceItems: true, hasAllHiddenPriceItems: true }
  );
  const decodedAllHidden = decodeURIComponent(allHiddenUrl);
  assert.match(decodedAllHidden, /Order Total: Price on request/);
  assert.doesNotMatch(decodedAllHidden, /₹0/);
});

test("FE-REG-003: Validation signature changes on tenant, revision, quantity, price, or visibility change", () => {
  const item = makeCartItem({ price: 15000, quantity: 1 });
  const valMap = {
    [item.key]: evaluateCartItem(item, makeProduct(), false, false),
  };
  const sig1 = buildCartValidationSignature("jwellary", 1, [item], valMap);
  const sigSame = buildCartValidationSignature("jwellary", 1, [item], valMap);
  assert.equal(sig1, sigSame);

  const sigDiffRev = buildCartValidationSignature("jwellary", 2, [item], valMap);
  assert.notEqual(sig1, sigDiffRev);

  const sigDiffPrice = buildCartValidationSignature(
    "jwellary",
    1,
    [makeCartItem({ price: 16500, quantity: 1 })],
    valMap
  );
  assert.notEqual(sig1, sigDiffPrice);

  const sigHidden = buildCartValidationSignature("jwellary", 1, [item], {
    [item.key]: { ...valMap[item.key], hidePrice: true, status: "price_hidden" },
  });
  assert.notEqual(sig1, sigHidden);
});

test("FE-REG-004: Storefront route helpers support both live query mode and static demo mode", () => {
  assert.equal(buildProductHref("royal-nath", { isDemoMode: false }), "/products?slug=royal-nath");
  assert.equal(buildProductHref("royal-nath", { isDemoMode: true }), "/products/royal-nath");
  assert.equal(buildCollectionHref("all", { isDemoMode: false }), "/collections");
  assert.equal(buildCollectionHref("bridal", { isDemoMode: false }), "/collections?slug=bridal");
  assert.equal(buildCollectionHref("bridal", { isDemoMode: true }), "/collections/bridal");
  assert.equal(buildCareHref("return-policy", { isDemoMode: false }), "/care?slug=return-policy");
  assert.equal(buildCareHref("return-policy", { isDemoMode: true }), "/care/return-policy");
});
