import assert from "node:assert/strict";
import test from "node:test";
import {
  buildVariantSku,
  normalizeColorEntries,
  parseColorsWithHex,
  resolveColorHexByName,
  slugifyColorId,
  splitMultiValueList,
} from "../../shared/contracts/variants.ts";
import {
  resolveColorGalleryImages,
  resolveProductPriceDisplay,
  resolveProductVariantState,
} from "../../clients/designer-dresses/src/lib/storefront/variant-selection.ts";
import type { RuntimeProduct } from "../../clients/designer-dresses/src/lib/storefront/public-api.ts";

test("VAR-001: parses comma-separated colours with proper hex codes and IDs", () => {
  const res = parseColorsWithHex("Pink,Peach");
  assert.equal(res.error, undefined);
  assert.equal(res.colors.length, 2);
  assert.deepEqual(res.colors[0], { id: "clr_pink", name: "Pink", hex: "#EC4899" });
  assert.deepEqual(res.colors[1], { id: "clr_peach", name: "Peach", hex: "#FDBA74" });
});

test("VAR-002: parses comma/pipe/newline colours with explicit hex and deduplicates", () => {
  const res = parseColorsWithHex("Pink:#FF007F | pink:#111111, Maroon:#800000");
  assert.equal(res.error, undefined);
  assert.equal(res.colors.length, 2);
  assert.equal(res.colors[0].hex, "#FF007F");
  assert.equal(res.colors[1].name, "Maroon");
  assert.equal(res.colors[1].hex, "#800000");
});

test("VAR-003: rejects malformed hex colour values", () => {
  const res = parseColorsWithHex("Pink:NOTHEX");
  assert.ok(res.error);
});

test("VAR-004: splits comma/pipe sizes cleanly and deduplicates case-insensitively", () => {
  assert.deepEqual(splitMultiValueList("S, M, l, XL, m, Free Size"), [
    "S",
    "M",
    "l",
    "XL",
    "Free Size",
  ]);
});

test("VAR-005: builds deterministic unique variant SKUs", () => {
  assert.equal(buildVariantSku("vd-005", "Maroon", "XL"), "VD-005-MAROON-XL");
  assert.equal(slugifyColorId("Rose Gold"), "clr_rose_gold");
  assert.equal(resolveColorHexByName("Emerald"), "#059669");
  assert.equal(normalizeColorEntries([{ name: "Pink" }, { name: "pink" }]).length, 1);
});

test("VAR-006: resolveColorGalleryImages never leaks another colour's photo", () => {
  const product: RuntimeProduct = {
    id: "prod_1",
    slug: "test-lehenga",
    code: "TST-001",
    name: "Test Lehenga",
    category: "Lehengas",
    categorySlug: "lehengas",
    occasion: [],
    price: 5000,
    originalPrice: 7000,
    isDemoPrice: false,
    deliveryNote: "",
    isNewArrival: false,
    isBestSeller: false,
    isTrending: false,
    shortDescription: "",
    craftDetails: [],
    fabric: "Silk",
    colors: [
      { name: "Pink", hex: "#EC4899" },
      { name: "Peach", hex: "#FDBA74" },
    ],
    sizes: ["S", "M"],
    images: ["/pink-1.jpg", "/pink-2.jpg"],
    defaultImages: [],
    colorGalleries: {
      pink: ["/pink-1.jpg", "/pink-2.jpg"],
    },
    variants: [
      { sku: "TST-PINK-S", size: "S", colorName: "Pink", priceInr: 5000, inStock: true, availableQuantity: 5 },
      { sku: "TST-PINK-M", size: "M", colorName: "Pink", priceInr: 5500, inStock: false, availableQuantity: 0 },
      { sku: "TST-PEACH-S", size: "S", colorName: "Peach", priceInr: 6000, inStock: true, availableQuantity: 3 },
    ],
  };

  assert.deepEqual(
    resolveColorGalleryImages(product, { name: "Pink", hex: "#EC4899" }, product.variants![0], "/placeholder.jpg"),
    ["/pink-1.jpg", "/pink-2.jpg"]
  );
  // Peach has no gallery and no defaultImages -> must NOT return Pink's image!
  assert.deepEqual(
    resolveColorGalleryImages(product, { name: "Peach", hex: "#FDBA74" }, product.variants![2], "/placeholder.jpg"),
    ["/placeholder.jpg"]
  );

  // Price display & range
  const pd = resolveProductPriceDisplay(product, product.variants![2]);
  assert.equal(pd.price, 6000);
  assert.equal(pd.minPrice, 5000);
  assert.equal(pd.maxPrice, 6000);
  assert.equal(pd.hasPriceRange, true);

  // Size availability is strictly scoped to the selected colour
  const pinkState = resolveProductVariantState(product, "M", { name: "Pink", hex: "#EC4899" });
  assert.equal(pinkState.isOutOfStock, true);
  assert.equal(pinkState.isSizeAvailable("S"), true);
  assert.equal(pinkState.isSizeAvailable("M"), false);
});


import {
  ADVANCED_VARIANT_SPREADSHEET_HEADERS,
  buildVariantsFromLegacyRow,
  getSampleVariantImportRows,
  validateImportedVariantRows,
  variantsToSpreadsheetRows,
} from "../../store-admin/src/components/products/product-io.ts";

test("VAR-007: legacy stock allocation never multiplies stock across variants", () => {
  const vars = buildVariantsFromLegacyRow({
    baseSku: "VD-005",
    sizes: ["S", "M", "L", "XL"],
    colors: [
      { id: "clr_maroon", name: "Maroon", hex: "#800000" },
      { id: "clr_red", name: "Red", hex: "#DC2626" },
    ],
    legacyStock: 8,
    allocationMode: "first_variant_only",
  });
  assert.equal(vars.length, 8);
  assert.equal(vars.reduce((s, v) => s + v.quantity, 0), 8);

  const zeroVars = buildVariantsFromLegacyRow({
    baseSku: "VD-005",
    sizes: ["S", "M"],
    colors: [{ id: "clr_red", name: "Red", hex: "#DC2626" }],
    legacyStock: 8,
    allocationMode: "zero_all",
  });
  assert.equal(zeroVars.reduce((s, v) => s + v.quantity, 0), 0);
});

test("VAR-008: advanced variant spreadsheet validation & round-trip export preserve exact SKUs and stock", () => {
  const matrix = [
    ADVANCED_VARIANT_SPREADSHEET_HEADERS,
    ...getSampleVariantImportRows().map((r) => r.map(String)),
  ];
  const res = validateImportedVariantRows(matrix, "ten_alpha");
  assert.equal(res.headerError, null);
  assert.equal(res.rows.length, 3);
  assert.ok(res.rows.every((r) => r.valid));
  assert.equal(res.rows.reduce((s, r) => s + r.inventory, 0), 30);

  // Reject cross-tenant image reference and duplicate variant_sku
  const bad = validateImportedVariantRows(
    [
      ADVANCED_VARIANT_SPREADSHEET_HEADERS,
      ["SKU-1", "DUP-1", "Pink", "#EC4899", "S", "1000", "", "5", "2", "tenants/ten_other/products/x.jpg", "active"],
      ["SKU-1", "DUP-1", "Peach", "#FDBA74", "M", "1000", "", "5", "2", "", "active"],
    ],
    "ten_alpha"
  );
  assert.equal(bad.rows[0].valid, false);
  assert.equal(bad.rows[1].valid, false);

  const exported = variantsToSpreadsheetRows([
    {
      id: "p1",
      categoryId: "c1",
      slug: "saree",
      code: "VD-002",
      name: "Floral Organza Saree",
      priceInr: 1999,
      originalPriceInr: 2499,
      shortDescription: "",
      fabric: "Organza",
      isActive: true,
      isNewArrival: false,
      isBestSeller: false,
      isTrending: false,
      sizes: ["Free Size"],
      colors: [
        { id: "clr_pink", name: "Pink", hex: "#EC4899" },
        { id: "clr_peach", name: "Peach", hex: "#FDBA74" },
      ],
      images: [],
      variants: [
        {
          id: "v1",
          sku: "VD-002-PINK-FREE-SIZE",
          size: "Free Size",
          colorId: "clr_pink",
          colorName: "Pink",
          colorHex: "#EC4899",
          quantity: 8,
          lowStockThreshold: 5,
          priceOverrideInr: null,
          originalPriceOverrideInr: null,
          isActive: true,
        },
        {
          id: "v2",
          sku: "VD-002-PEACH-FREE-SIZE",
          size: "Free Size",
          colorId: "clr_peach",
          colorName: "Peach",
          colorHex: "#FDBA74",
          quantity: 7,
          lowStockThreshold: 5,
          priceOverrideInr: 2199,
          originalPriceOverrideInr: null,
          isActive: true,
        },
      ],
      totalStock: 15,
    },
  ]);
  assert.equal(exported.length, 2);
  assert.equal(exported[0][1], "VD-002-PINK-FREE-SIZE");
  assert.equal(exported[0][7], 8);
  assert.equal(exported[1][5], 2199);
  assert.equal(exported[1][7], 7);
});
