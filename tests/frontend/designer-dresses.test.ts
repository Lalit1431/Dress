import assert from "node:assert/strict";
import test from "node:test";
import { activeClientConfig } from "../../clients/designer-dresses/src/config/active-client.ts";
import {
  buildCareHref,
  buildCollectionHref,
  buildProductHref,
} from "../../clients/designer-dresses/src/lib/routing/storefront-routes.ts";
import {
  buildCartValidationSignature,
  evaluateCartItem,
} from "../../clients/designer-dresses/src/lib/storefront/cart-validation.ts";
import {
  DEFAULT_FALLBACK_IMAGE,
  mapPublicBusinessToRuntime,
  mapPublicCategoryToItem,
  mapPublicProductToProduct,
  normalizePublicMediaUrl,
  type PublicBusinessResponse,
  type PublicProductRecord,
  type RuntimeProduct,
} from "../../clients/designer-dresses/src/lib/storefront/public-api.ts";
import {
  matchVariantForCartItem,
  resolveProductVariantState,
} from "../../clients/designer-dresses/src/lib/storefront/variant-selection.ts";
import {
  buildBagWhatsAppUrl,
  buildProductWhatsAppUrl,
} from "../../clients/designer-dresses/src/lib/utils.ts";
import type { CartItem } from "../../shared/types/index.ts";

function makeFashionProductRecord(overrides: Partial<PublicProductRecord> = {}): PublicProductRecord {
  return {
    id: "prod_vastra_1",
    slug: "crimson-zari-lehenga",
    code: "VU-LEH-001",
    name: "Crimson Zari Bridal Lehenga",
    category: { id: "cat_1", slug: "lehengas", title: "Bridal Lehengas" },
    priceInr: 42000,
    originalPriceInr: 48000,
    priceVisible: true,
    shortDescription: "Hand-embroidered bridal lehenga in pure raw silk.",
    craftDetails: ["Pure Raw Silk", "Handcrafted Zardosi border"],
    fabric: "Pure Raw Silk",
    colors: [
      { name: "Crimson", hex: "#8B1E3F" },
      { name: "Royal Navy", hex: "#1B2A4A" },
    ],
    sizes: ["S", "M", "L"],
    isNewArrival: true,
    isBestSeller: false,
    isTrending: true,
    images: [
      {
        url: "/api/public/media?tenant=vastra-udyof&key=tenants%2Ften_1%2Fproducts%2Flehenga-1.jpg",
        sortOrder: 0,
      },
    ],
    inStock: true,
    availableQuantity: 7,
    variants: [
      { sku: "VU-LEH-001-S-CRM", size: "S", colorName: "Crimson", inStock: true, availableQuantity: 2 },
      { sku: "VU-LEH-001-M-CRM", size: "M", colorName: "Crimson", inStock: true, availableQuantity: 5 },
      { sku: "VU-LEH-001-L-CRM", size: "L", colorName: "Crimson", inStock: false, availableQuantity: 0 },
      { sku: "VU-LEH-001-M-NVY", size: "M", colorName: "Royal Navy", inStock: true, availableQuantity: 3 },
    ],
    ...overrides,
  };
}

test("DD-FE-001: Route helpers generate runtime query URLs in live mode and path URLs in demo mode", () => {
  assert.equal(buildProductHref("crimson-lehenga", { isDemoMode: false }), "/products?slug=crimson-lehenga");
  assert.equal(buildProductHref("crimson-lehenga", { isDemoMode: true }), "/products/crimson-lehenga");

  assert.equal(buildCollectionHref("all", { isDemoMode: false }), "/collections");
  assert.equal(buildCollectionHref("lehengas", { isDemoMode: false }), "/collections?slug=lehengas");
  assert.equal(buildCollectionHref("lehengas", { isDemoMode: true }), "/collections/lehengas");

  assert.equal(buildCareHref("size-guide", { isDemoMode: false }), "/care?slug=size-guide");
  assert.equal(buildCareHref("size-guide", { isDemoMode: true }), "/care/size-guide");
});

test("DD-FE-002: Media URL normalization preserves data/https URLs and attaches tenant on R2 keys", () => {
  assert.equal(normalizePublicMediaUrl("", "vastra-udyof"), "");
  assert.equal(
    normalizePublicMediaUrl("data:image/png;base64,ABC", "vastra-udyof"),
    "data:image/png;base64,ABC"
  );
  assert.equal(
    normalizePublicMediaUrl("https://cdn.example.com/dress.jpg", "vastra-udyof"),
    "https://cdn.example.com/dress.jpg"
  );
  const rawKeyUrl = normalizePublicMediaUrl("tenants/ten_1/products/p1.jpg", "vastra-udyof");
  assert.match(rawKeyUrl, /\/api\/public\/media\?/);
  assert.match(rawKeyUrl, /tenant=vastra-udyof/);
  assert.match(rawKeyUrl, /key=tenants%2Ften_1%2Fproducts%2Fp1\.jpg/);
});

test("DD-FE-003: mapPublicBusinessToRuntime preserves Designer Dresses palette/typography and maps live identity", () => {
  const biz: PublicBusinessResponse = {
    ok: true,
    tenant: {
      id: "ten_1",
      slug: "vastra-udyof",
      businessName: "Vastra Udyof",
      industryType: "clothing",
      packageId: "advanced",
      businessMode: "catalogue_only",
      defaultLocale: "en",
      supportedLocales: ["en", "mr"],
    },
    brand: {
      businessName: "Vastra Udyof Atelier",
      tagline: "Handcrafted Couture",
      description: "",
      logoUrl: "/api/public/media?key=tenants%2Ften_1%2Fbranding%2Flogo.png",
      faviconUrl: "/api/public/media?key=tenants%2Ften_1%2Fbranding%2Ffav.png",
      faviconUpdatedAt: "2026-12-21T01:00:00Z",
    },
    contact: {
      email: "care@vastraudyof.in",
      whatsappDigits: "919999999999",
      whatsappNumber: "+91 99999 99999",
    },
    homepage: {
      heroHeadline: "Bridal Edit 2026",
      designVariant: "premium",
    },
    seo: {
      title: "Vastra Udyof — Designer Dresses",
      description: "Live catalogue",
    },
    enabledFeatures: ["shoppingCart", "wishlist", "productSearch", "productFilters"],
  };

  const fallbackBrand = activeClientConfig.brand;
  const mapped = mapPublicBusinessToRuntime(biz, fallbackBrand);
  assert.equal(mapped.brand.businessName, "Vastra Udyof Atelier");
  assert.equal(mapped.brand.colors.primary, fallbackBrand.colors.primary);
  assert.deepEqual(mapped.brand.typography, fallbackBrand.typography);
  assert.equal(mapped.brand.homepage.jewelleryTemplate?.showPrices, false);
  assert.equal(mapped.brand.homepage.basicHero.headline, "Bridal Edit 2026");
  assert.equal(mapped.brand.homepage.about.paragraphs.length, 0);
  assert.match(mapped.brand.faviconUrl ?? "", /v=2026-12-21T01%3A00%3A00Z/);
  assert.equal(mapped.seoTitle, "Vastra Udyof — Designer Dresses");
});

test("DD-FE-004: mapPublicCategoryToItem and mapPublicProductToProduct handle fashion sizes, colors, empty states", () => {
  const cat = mapPublicCategoryToItem(
    {
      id: "cat_1",
      slug: "lehengas",
      title: "Lehengas",
      subtitle: "Bridal edits",
      imageUrl: "/images/categories/cat-lehengas.jpg",
      gridSpan: "standard",
      sortOrder: 1,
      activeProductCount: 4,
    },
    "vastra-udyof"
  );
  assert.equal(cat.count, 4);
  assert.equal(cat.image, "");

  const prod = mapPublicProductToProduct(makeFashionProductRecord(), "vastra-udyof");
  assert.equal(prod.isDemoPrice, false);
  assert.equal(prod.colors.length, 2);
  assert.deepEqual(prod.sizes, ["S", "M", "L"]);
  assert.equal(prod.variants?.length, 4);

  const bareProd = mapPublicProductToProduct(
    makeFashionProductRecord({
      colors: [],
      sizes: [],
      images: [],
      priceVisible: false,
      priceInr: null,
      originalPriceInr: null,
      variants: [{ sku: "VU-BARE-1", size: "", colorName: "", inStock: true, availableQuantity: 2 }],
    }),
    "vastra-udyof"
  );
  assert.deepEqual(bareProd.colors, []);
  assert.deepEqual(bareProd.sizes, []);
  assert.deepEqual(bareProd.images, [DEFAULT_FALLBACK_IMAGE]);
  assert.equal(bareProd.hidePrice, true);
  assert.equal(bareProd.price, 0);
});

test("DD-FE-005: Fashion variant selection & cart validation catch out-of-stock sizes and calculate SKU availability", () => {
  const rtProd = mapPublicProductToProduct(makeFashionProductRecord(), "vastra-udyof");

  const smallCrimson = resolveProductVariantState(rtProd, "S", rtProd.colors[0]);
  assert.equal(smallCrimson.isOutOfStock, false);
  assert.equal(smallCrimson.availableQuantity, 2);
  assert.equal(smallCrimson.matchedVariant?.sku, "VU-LEH-001-S-CRM");

  const largeCrimson = resolveProductVariantState(rtProd, "L", rtProd.colors[0]);
  assert.equal(largeCrimson.isOutOfStock, true);
  assert.equal(largeCrimson.availableQuantity, 0);
  assert.equal(largeCrimson.isSizeAvailable("L"), false);
  assert.equal(largeCrimson.isSizeAvailable("M"), true);

  // One-size/no-color item matches cleanly via matchVariantForCartItem
  const oneSize: RuntimeProduct = {
    ...rtProd,
    sizes: [],
    colors: [],
    variants: [{ sku: "VU-SINGLE", size: "", colorName: "", inStock: true, availableQuantity: 3 }],
  };
  assert.equal(matchVariantForCartItem(oneSize, "Free Size", "Default")?.sku, "VU-SINGLE");

  const cartItem: CartItem = {
    key: "prod_vastra_1__S__Crimson",
    productId: "prod_vastra_1",
    slug: "crimson-zari-lehenga",
    code: "VU-LEH-001",
    name: "Crimson Zari Bridal Lehenga",
    category: "Bridal Lehengas",
    image: DEFAULT_FALLBACK_IMAGE,
    price: 42000,
    size: "S",
    color: { name: "Crimson", hex: "#8B1E3F" },
    quantity: 3,
  };
  const insufficient = evaluateCartItem(cartItem, rtProd, false, false);
  assert.equal(insufficient.status, "insufficient_stock");
  assert.equal(insufficient.availableQuantity, 2);
  assert.equal(insufficient.variantSku, "VU-LEH-001-S-CRM");

  const sigA = buildCartValidationSignature("vastra-udyof", 1, [cartItem], { [cartItem.key]: insufficient });
  const sigB = buildCartValidationSignature(
    "vastra-udyof",
    1,
    [{ ...cartItem, price: 45000 }],
    { [cartItem.key]: insufficient }
  );
  assert.notEqual(sigA, sigB);
});

test("DD-FE-006: WhatsApp product & bag enquiry payloads include variant SKU and mask hidden prices", () => {
  const prodUrl = buildProductWhatsAppUrl({
    productName: "Crimson Zari Bridal Lehenga",
    productCode: "VU-LEH-001",
    variantSku: "VU-LEH-001-M-CRM",
    productSlug: "crimson-zari-lehenga",
    selectedSize: "M",
    selectedColor: "Crimson",
    brandName: "Vastra Udyof",
    whatsappDigits: "919999999999",
    isDemoMode: false,
  });
  const decodedProd = decodeURIComponent(prodUrl);
  assert.match(decodedProd, /VU-LEH-001-M-CRM/);
  assert.match(decodedProd, /\/products\?slug=crimson-zari-lehenga/);

  const bagUrl = buildBagWhatsAppUrl(
    [
      {
        name: "Crimson Zari Bridal Lehenga",
        code: "VU-LEH-001",
        sku: "VU-LEH-001-S-CRM",
        size: "S",
        colorName: "Crimson",
        quantity: 1,
        price: 0,
        hidePrice: true,
      },
    ],
    0,
    { brandName: "Vastra Udyof", whatsappDigits: "919999999999" },
    { hasAllHiddenPriceItems: true }
  );
  const decodedBag = decodeURIComponent(bagUrl);
  assert.match(decodedBag, /Price on request/);
  assert.doesNotMatch(decodedBag, /₹0/);
  assert.match(decodedBag, /VU-LEH-001-S-CRM/);
});
