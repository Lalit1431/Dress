import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getProductSpreadsheetHeaders,
  productsToSpreadsheetRows,
  validateImportedSpreadsheetRows,
} from "../../store-admin/src/components/products/product-io.ts";
import { generateCsv } from "../../store-admin/src/lib/spreadsheet.ts";

describe("Store Admin Bulk Import/Export Custom Product Fields", () => {
  it("supports custom.<fieldKey> bulk import validation and formula-safe bulk export", () => {
    const defs = [
      {
        id: "cfd_1",
        tenantId: "ten_ext_a",
        entityType: "product" as const,
        fieldKey: "fabric_origin",
        label: "Fabric Origin",
        description: "",
        fieldType: "single_select" as const,
        isRequired: true,
        defaultValue: null,
        options: ["Banaras", "Kanchipuram"],
        validationRules: {},
        displayOrder: 1,
        isPublic: true,
        isFilterable: true,
        isActive: true,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
      {
        id: "cfd_2",
        tenantId: "ten_ext_a",
        entityType: "product" as const,
        fieldKey: "weaver_note",
        label: "Weaver Note",
        description: "",
        fieldType: "short_text" as const,
        isRequired: false,
        defaultValue: null,
        options: [],
        validationRules: {},
        displayOrder: 2,
        isPublic: false,
        isFilterable: false,
        isActive: true,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];

    const categoriesList = [
      {
        id: "cat_1",
        slug: "sarees",
        title: "Sarees",
        subtitle: "",
        imageUrl: "",
        isActive: true,
      },
    ];

    const unknownColResult = validateImportedSpreadsheetRows({
      matrix: [
        ["product_name", "sku", "category", "price_inr", "custom.nonexistent_field"],
        ["Silk Saree", "SKU-101", "Sarees", "2500", "Value"],
      ],
      categories: categoriesList,
      existingSkus: new Set(),
      existingSlugs: new Set(),
      existingProductCount: 0,
      maxProducts: 50,
      tenantId: "ten_ext_a",
      lang: "en",
      customFieldDefinitions: defs,
    });
    assert.ok(unknownColResult.headerError);

    const validResult = validateImportedSpreadsheetRows({
      matrix: [
        ["product_name", "sku", "category", "price_inr", "custom.fabric_origin", "custom.weaver_note"],
        ["Silk Saree", "SKU-102", "Sarees", "2500", "Banaras", "Handwoven"],
      ],
      categories: categoriesList,
      existingSkus: new Set(),
      existingSlugs: new Set(),
      existingProductCount: 0,
      maxProducts: 50,
      tenantId: "ten_ext_a",
      lang: "en",
      customFieldDefinitions: defs,
    });
    assert.equal(validResult.headerError, null);
    assert.equal(validResult.rows[0].valid, true);
    assert.deepEqual(validResult.rows[0].payload?.customFields, {
      fabric_origin: "Banaras",
      weaver_note: "Handwoven",
    });

    const headers = getProductSpreadsheetHeaders(defs);
    assert.ok(headers.includes("custom.fabric_origin"));
    assert.ok(headers.includes("custom.weaver_note"));
    const rows = productsToSpreadsheetRows(
      [
        {
          id: "prod_1",
          categoryId: "cat_1",
          slug: "silk-saree",
          code: "SKU-102",
          name: "Silk Saree",
          priceInr: 2500,
          originalPriceInr: null,
          shortDescription: "",
          fabric: "",
          isActive: true,
          isNewArrival: false,
          isBestSeller: false,
          isTrending: false,
          sizes: ["Free Size"],
          colors: [],
          images: [],
          totalStock: 10,
          customFields: {
            fabric_origin: "Banaras",
            weaver_note: "=CMD|'/C calc'!A0",
          },
        },
      ],
      new Map([["cat_1", "Sarees"]]),
      defs
    );
    const csv = generateCsv(headers, rows);
    assert.ok(csv.includes("'=CMD|'/C calc'!A0"));
  });
});
