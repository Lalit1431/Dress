import { adminApiFetch } from "@/components/clientApi";
import type { DashboardLang } from "@/components/dashboard/types";
import { parseCsv, parseXlsxBuffer, unsanitizeImportedCell } from "@/lib/spreadsheet";
import {
  buildVariantSku,
  parseColorsWithHex,
  slugifyColorId,
  splitMultiValueList,
} from "@shared/contracts/variants";
import {
  CUSTOM_FIELD_COLUMN_PREFIX,
  parseCustomFieldSpreadsheetColumn,
  toCustomFieldSpreadsheetColumn,
} from "@shared/extensions/contracts";
import type { CustomFieldDefinition, CustomFieldPrimitiveValue } from "@shared/extensions/types";
import type {
  AdminCategoryItem,
  AdminProductColor,
  AdminProductImageInput,
  AdminProductItem,
  AdminProductVariant,
} from "./types";

export const PRODUCT_SPREADSHEET_HEADERS = [
  "product_name",
  "sku",
  "category",
  "price_inr",
  "original_price_inr",
  "description",
  "sizes",
  "colours",
  "inventory",
  "image_references",
  "status",
];

export const ADVANCED_VARIANT_SPREADSHEET_HEADERS = [
  "product_sku",
  "variant_sku",
  "colour_name",
  "colour_hex",
  "size",
  "price_inr",
  "original_price_inr",
  "inventory",
  "low_stock_threshold",
  "image_references",
  "status",
];

export type LegacyStockAllocationMode = "first_variant_only" | "zero_all";

export interface DetectedMissingCategory {
  normalizedKey: string;
  displayName: string;
  derivedSlug: string;
  affectedRowCount: number;
}

export interface ValidatedProductImportRow {
  rowNumber: number;
  rawName: string;
  rawSku: string;
  rawCategory: string;
  rawPrice: string;
  rawOriginalPrice: string;
  rawDescription: string;
  rawSizes: string;
  rawColours: string;
  rawInventory: string;
  rawImages: string;
  rawStatus: string;
  valid: boolean;
  needsCategoryApproval: boolean;
  missingCategoryKey: string | null;
  missingCategoryName: string | null;
  errors: string[];
  payload?: {
    name: string;
    code: string;
    slug: string;
    categoryId: string;
    priceInr: number;
    originalPriceInr: number | null;
    shortDescription: string;
    sizes: string[];
    colors: AdminProductColor[];
    initialStock: number;
    variants?: AdminProductVariant[];
    images: AdminProductImageInput[];
    isActive: boolean;
    customFields?: Record<string, CustomFieldPrimitiveValue>;
  };
  needsStockAllocationChoice?: boolean;
}

export function getActiveCustomFieldsForSpreadsheet(
  customFieldDefinitions?: CustomFieldDefinition[]
): CustomFieldDefinition[] {
  if (!Array.isArray(customFieldDefinitions)) return [];
  return customFieldDefinitions
    .filter((d) => d.isActive)
    .slice()
    .sort((a, b) => a.displayOrder - b.displayOrder || a.fieldKey.localeCompare(b.fieldKey));
}

export function getProductSpreadsheetHeaders(
  customFieldDefinitions?: CustomFieldDefinition[]
): string[] {
  const activeFields = getActiveCustomFieldsForSpreadsheet(customFieldDefinitions);
  return [
    ...PRODUCT_SPREADSHEET_HEADERS,
    ...activeFields.map((f) => toCustomFieldSpreadsheetColumn(f.fieldKey)),
  ];
}

export function normalizeCategoryLookupKey(input: string): string {
  return input.trim().replace(/\s+/g, " ").toLowerCase();
}

export function slugifyProductIdentifier(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function getSampleImportRows(
  categories: AdminCategoryItem[],
  customFieldDefinitions?: CustomFieldDefinition[]
): Array<Array<string | number>> {
  const activeCat = categories.find((c) => c.isActive) ?? categories[0];
  const categoryName = activeCat ? activeCat.title : "Featured Collection";
  const activeFields = getActiveCustomFieldsForSpreadsheet(customFieldDefinitions);
  const customSamples = activeFields.map((def) => {
    if (def.defaultValue !== null && def.defaultValue !== undefined) {
      return Array.isArray(def.defaultValue) ? def.defaultValue.join(" | ") : String(def.defaultValue);
    }
    switch (def.fieldType) {
      case "boolean":
        return "false";
      case "integer":
        return 1;
      case "decimal":
        return 1.5;
      case "single_select":
        return def.options[0] ?? "";
      case "multi_select":
        return def.options.slice(0, 2).join(" | ");
      case "date":
        return "2026-01-15";
      case "url":
        return "https://example.com";
      default:
        return "";
    }
  });
  return [
    [
      "Sample Product",
      "SKU-001",
      categoryName,
      1499,
      1799,
      "Concise description of the product",
      "Standard",
      "Classic Slate:#0F172A",
      20,
      "",
      "active",
      ...customSamples,
    ],
  ];
}

export function productsToSpreadsheetRows(
  items: AdminProductItem[],
  categoryTitleById: Map<string, string>,
  customFieldDefinitions?: CustomFieldDefinition[]
): Array<Array<string | number | null | undefined>> {
  const activeFields = getActiveCustomFieldsForSpreadsheet(customFieldDefinitions);
  return items.map((p) => {
    const customCols = activeFields.map((def) => {
      const val = p.customFields?.[def.fieldKey];
      if (val === null || val === undefined) return "";
      if (Array.isArray(val)) return val.join(" | ");
      if (typeof val === "boolean") return val ? "true" : "false";
      return String(val);
    });
    return [
      p.name,
      p.code,
      categoryTitleById.get(p.categoryId) ?? p.categoryId,
      p.priceInr,
      p.originalPriceInr ?? "",
      p.shortDescription ?? "",
      (p.sizes ?? []).join(" | "),
      (p.colors ?? []).map((c) => `${c.name}:${c.hex}`).join(" | "),
      p.totalStock ?? 0,
      (p.images ?? []).map((img) => img.r2Key || img.url).filter(Boolean).join(" | "),
      p.isActive ? "active" : "hidden",
      ...customCols,
    ];
  });
}

export async function fetchAllMatchingProducts(
  filters: {
    q?: string;
    categoryId?: string;
    status?: "" | "active" | "hidden";
  },
  options?: { signal?: AbortSignal }
): Promise<{ ok: boolean; items: AdminProductItem[]; total: number; error?: string }> {
  const allItems: AdminProductItem[] = [];
  let page = 1;
  let totalPages = 1;
  let total = 0;

  while (page <= totalPages) {
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "50",
    });
    if (filters.q?.trim()) qs.set("q", filters.q.trim());
    if (filters.categoryId?.trim()) qs.set("categoryId", filters.categoryId.trim());
    if (filters.status) qs.set("status", filters.status);

    const res = await adminApiFetch<{
      items?: AdminProductItem[];
      total?: number;
      totalPages?: number;
      error?: string;
    }>(`/api/store-admin/products?${qs.toString()}`, {
      signal: options?.signal,
    });

    if (!res.ok) {
      return {
        ok: false,
        items: allItems,
        total,
        error: res.data.error ?? "Failed to load products for operation.",
      };
    }

    const pageItems = Array.isArray(res.data.items) ? res.data.items : [];
    allItems.push(...pageItems);
    total = typeof res.data.total === "number" ? res.data.total : allItems.length;
    totalPages = typeof res.data.totalPages === "number" && res.data.totalPages > 0 ? res.data.totalPages : 1;
    page += 1;
  }

  return { ok: true, items: allItems, total };
}

function normalizeHeaderKey(header: string): string {
  const rawTrimmed = unsanitizeImportedCell(header).trim();
  const customKey = parseCustomFieldSpreadsheetColumn(rawTrimmed);
  if (customKey) return toCustomFieldSpreadsheetColumn(customKey);
  if (rawTrimmed.toLowerCase().startsWith(CUSTOM_FIELD_COLUMN_PREFIX)) {
    return rawTrimmed.toLowerCase();
  }
  const cleaned = rawTrimmed
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (cleaned === "name" || cleaned === "title") return "product_name";
  if (cleaned === "code" || cleaned === "sku_code") return "sku";
  if (cleaned === "selling_price" || cleaned === "price") return "price_inr";
  if (cleaned === "original_price" || cleaned === "mrp") return "original_price_inr";
  if (cleaned === "short_description") return "description";
  if (cleaned === "colors" || cleaned === "colour" || cleaned === "color") return "colours";
  if (cleaned === "stock" || cleaned === "initial_stock" || cleaned === "quantity") return "inventory";
  if (cleaned === "images" || cleaned === "image" || cleaned === "image_url") return "image_references";
  return cleaned;
}

export function getSampleVariantImportRows(): Array<Array<string | number>> {
  return [
    ["SKU-001", "SKU-001-PINK-S", "Pink", "#EC4899", "S", 1499, 1799, 10, 5, "", "active"],
    ["SKU-001", "SKU-001-PINK-M", "Pink", "#EC4899", "M", 1499, 1799, 12, 5, "", "active"],
    ["SKU-001", "SKU-001-PEACH-S", "Peach", "#FDBA74", "S", 1599, 1899, 8, 5, "", "active"],
  ];
}

export function buildVariantsFromLegacyRow(params: {
  baseSku: string;
  sizes: string[];
  colors: AdminProductColor[];
  legacyStock: number;
  allocationMode: LegacyStockAllocationMode;
}): AdminProductVariant[] {
  const effectiveSizes = params.sizes.length > 0 ? params.sizes : ["Free Size"];
  const effectiveColors =
    params.colors.length > 0
      ? params.colors
      : [{ id: "clr_default", name: "Default", hex: "#0F172A" }];
  const variants: AdminProductVariant[] = [];
  let first = true;
  for (const color of effectiveColors) {
    for (const size of effectiveSizes) {
      variants.push({
        sku: buildVariantSku(params.baseSku, color.name, size),
        size,
        colorId: color.id || slugifyColorId(color.name),
        colorName: color.name,
        colorHex: color.hex,
        quantity: params.allocationMode === "first_variant_only" && first ? params.legacyStock : 0,
        reservedQuantity: 0,
        availableQuantity:
          params.allocationMode === "first_variant_only" && first ? params.legacyStock : 0,
        lowStockThreshold: 5,
        priceOverrideInr: null,
        originalPriceOverrideInr: null,
        isActive: true,
      });
      first = false;
    }
  }
  return variants;
}

function parseColorList(raw: string): { colors: AdminProductColor[]; error?: string } {
  return parseColorsWithHex(raw);
}

function parseImageReferences(
  raw: string,
  tenantId: string,
  productName: string
): { images: AdminProductImageInput[]; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { images: [] };

  const refs = trimmed
    .split(/[|,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const images: AdminProductImageInput[] = [];
  for (const ref of refs) {
    const lower = ref.toLowerCase();
    if (lower.startsWith("javascript:") || lower.startsWith("data:")) {
      return { images: [], error: `Unsupported image URL scheme: "${ref}".` };
    }

    if (ref.startsWith("tenants/")) {
      if (!ref.startsWith(`tenants/${tenantId}/`)) {
        return { images: [], error: `Image reference "${ref}" does not belong to this store.` };
      }
      images.push({
        r2Key: ref,
        url: `/api/public/media?key=${encodeURIComponent(ref)}`,
        altText: productName,
      });
      continue;
    }

    try {
      const parsedUrl = ref.startsWith("http://") || ref.startsWith("https://")
        ? new URL(ref)
        : new URL(ref, "https://store.local");

      if (parsedUrl.pathname === "/api/public/media" || parsedUrl.pathname === "/api/media/object") {
        const keyParam = parsedUrl.searchParams.get("key")?.trim() ?? "";
        if (!keyParam || !keyParam.startsWith(`tenants/${tenantId}/`)) {
          return { images: [], error: `Media URL "${ref}" must reference this store's tenant media.` };
        }
        images.push({
          r2Key: keyParam,
          url: `/api/public/media?key=${encodeURIComponent(keyParam)}`,
          altText: productName,
        });
        continue;
      }

      if (ref.startsWith("https://")) {
        images.push({
          r2Key: "",
          url: ref,
          altText: productName,
        });
        continue;
      }

      return { images: [], error: `Invalid image reference "${ref}". Use tenant R2 key or HTTPS URL.` };
    } catch {
      return { images: [], error: `Malformed image reference "${ref}".` };
    }
  }

  return { images };
}

export async function parseUploadedSpreadsheetFile(
  file: File,
  options?: { signal?: AbortSignal }
): Promise<string[][]> {
  if (options?.signal?.aborted) {
    const abortErr = new Error("File parsing was cancelled.");
    abortErr.name = "AbortError";
    throw abortErr;
  }

  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".xlsx")) {
    const buffer = await file.arrayBuffer();
    return parseXlsxBuffer(buffer, { signal: options?.signal });
  }
  const text = await file.text();
  if (options?.signal?.aborted) {
    const abortErr = new Error("File parsing was cancelled.");
    abortErr.name = "AbortError";
    throw abortErr;
  }
  return parseCsv(text);
}

export function extractBulkValidationLookupKeys(matrix: string[][]): {
  skus: string[];
  slugs: string[];
  dataRowCount: number;
} {
  if (matrix.length <= 1) {
    return { skus: [], slugs: [], dataRowCount: 0 };
  }

  const rawHeaders = matrix[0].map((h) => normalizeHeaderKey(h));
  const idxMap = new Map<string, number>();
  rawHeaders.forEach((h, i) => {
    if (h && !idxMap.has(h)) idxMap.set(h, i);
  });

  const nameIdx = idxMap.get("product_name");
  const skuIdx = idxMap.get("sku");

  const skuSet = new Set<string>();
  const slugSet = new Set<string>();
  let dataRowCount = 0;

  for (let r = 1; r < matrix.length; r++) {
    const row = matrix[r];
    if (!row || row.every((c) => !c || !c.trim())) continue;
    dataRowCount += 1;

    const rawName = nameIdx !== undefined ? unsanitizeImportedCell(row[nameIdx] ?? "").trim() : "";
    const rawSku = skuIdx !== undefined ? unsanitizeImportedCell(row[skuIdx] ?? "").trim() : "";
    const normalizedSku = rawSku.toUpperCase();

    if (normalizedSku) {
      skuSet.add(normalizedSku);
    }

    const baseSlug = slugifyProductIdentifier(rawName || normalizedSku);
    if (baseSlug) {
      slugSet.add(baseSlug);
      if (normalizedSku) {
        const skuSlug = slugifyProductIdentifier(`${baseSlug}-${normalizedSku}`);
        if (skuSlug) slugSet.add(skuSlug);
      }
    }
  }

  return {
    skus: Array.from(skuSet),
    slugs: Array.from(slugSet),
    dataRowCount,
  };
}

export async function validateBulkProductsWithServer(
  matrix: string[][],
  options?: { signal?: AbortSignal; timeoutMs?: number }
): Promise<{
  ok: boolean;
  aborted?: boolean;
  timedOut?: boolean;
  error?: string;
  existingProductCount: number;
  maxProducts: number | null;
  existingSkus: Set<string>;
  existingSlugs: Set<string>;
  categories: AdminCategoryItem[];
  dataRowCount: number;
}> {
  const { skus, slugs, dataRowCount } = extractBulkValidationLookupKeys(matrix);

  const res = await adminApiFetch<{
    ok?: boolean;
    error?: string;
    existingProductCount?: number;
    maxProducts?: number | null;
    existingSkus?: string[];
    existingSlugs?: string[];
    categories?: AdminCategoryItem[];
  }>("/api/store-admin/products/bulk-validate", {
    method: "POST",
    body: JSON.stringify({ skus, slugs }),
    signal: options?.signal,
    timeoutMs: options?.timeoutMs ?? 25_000,
  });

  if (!res.ok) {
    return {
      ok: false,
      aborted: res.aborted,
      timedOut: res.timedOut,
      error: res.data.error ?? `Validation failed (HTTP ${res.status}).`,
      existingProductCount: 0,
      maxProducts: null,
      existingSkus: new Set(),
      existingSlugs: new Set(),
      categories: [],
      dataRowCount,
    };
  }

  return {
    ok: true,
    existingProductCount: Number(res.data.existingProductCount ?? 0),
    maxProducts:
      typeof res.data.maxProducts === "number" ? res.data.maxProducts : null,
    existingSkus: new Set(
      (res.data.existingSkus ?? []).map((s) => String(s).trim().toUpperCase())
    ),
    existingSlugs: new Set(
      (res.data.existingSlugs ?? []).map((s) => String(s).trim().toLowerCase())
    ),
    categories: Array.isArray(res.data.categories) ? res.data.categories : [],
    dataRowCount,
  };
}

export interface BulkImportBatchItemResult {
  index: number;
  code: string;
  ok: boolean;
  productId?: string;
  error?: string;
  codeName?: string;
}

export async function bulkImportProductBatch(
  items: Array<NonNullable<ValidatedProductImportRow["payload"]>>,
  options?: { signal?: AbortSignal; timeoutMs?: number }
): Promise<{
  ok: boolean;
  aborted?: boolean;
  timedOut?: boolean;
  status: number;
  error?: string;
  createdCount: number;
  failedCount: number;
  results: BulkImportBatchItemResult[];
}> {
  const res = await adminApiFetch<{
    ok?: boolean;
    error?: string;
    createdCount?: number;
    failedCount?: number;
    results?: BulkImportBatchItemResult[];
  }>("/api/store-admin/products/bulk-import", {
    method: "POST",
    body: JSON.stringify({ items }),
    signal: options?.signal,
    timeoutMs: options?.timeoutMs ?? 30_000,
  });

  if (!res.ok) {
    return {
      ok: false,
      aborted: res.aborted,
      timedOut: res.timedOut,
      status: res.status,
      error: res.data.error ?? `Batch import failed (HTTP ${res.status}).`,
      createdCount: 0,
      failedCount: items.length,
      results: [],
    };
  }

  return {
    ok: true,
    status: res.status,
    createdCount: Number(res.data.createdCount ?? 0),
    failedCount: Number(res.data.failedCount ?? 0),
    results: Array.isArray(res.data.results) ? res.data.results : [],
  };
}

function parseSpreadsheetCustomFieldValue(
  def: CustomFieldDefinition,
  raw: string
): { value: CustomFieldPrimitiveValue | undefined; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    if (def.isRequired && (def.defaultValue === null || def.defaultValue === undefined)) {
      return { value: undefined, error: `Custom field "${def.label}" (${def.fieldKey}) is required.` };
    }
    return { value: undefined };
  }

  switch (def.fieldType) {
    case "short_text":
    case "long_text": {
      if (/<script\b|on\w+\s*=|javascript:/i.test(trimmed)) {
        return { value: undefined, error: `Custom field "${def.label}" contains unsafe HTML or script content.` };
      }
      const maxLen = def.validationRules?.maxLength ?? (def.fieldType === "short_text" ? 200 : 2000);
      if (trimmed.length > maxLen) {
        return { value: undefined, error: `Custom field "${def.label}" exceeds max length ${maxLen}.` };
      }
      return { value: trimmed };
    }
    case "integer": {
      const n = Number(trimmed);
      if (!Number.isInteger(n)) {
        return { value: undefined, error: `Custom field "${def.label}" must be a whole integer.` };
      }
      if (typeof def.validationRules?.min === "number" && n < def.validationRules.min) {
        return { value: undefined, error: `Custom field "${def.label}" must be >= ${def.validationRules.min}.` };
      }
      if (typeof def.validationRules?.max === "number" && n > def.validationRules.max) {
        return { value: undefined, error: `Custom field "${def.label}" must be <= ${def.validationRules.max}.` };
      }
      return { value: n };
    }
    case "decimal": {
      const n = Number(trimmed);
      if (!Number.isFinite(n)) {
        return { value: undefined, error: `Custom field "${def.label}" must be a valid number.` };
      }
      if (typeof def.validationRules?.min === "number" && n < def.validationRules.min) {
        return { value: undefined, error: `Custom field "${def.label}" must be >= ${def.validationRules.min}.` };
      }
      if (typeof def.validationRules?.max === "number" && n > def.validationRules.max) {
        return { value: undefined, error: `Custom field "${def.label}" must be <= ${def.validationRules.max}.` };
      }
      return { value: n };
    }
    case "boolean": {
      const lower = trimmed.toLowerCase();
      if (lower === "true" || lower === "1" || lower === "yes") return { value: true };
      if (lower === "false" || lower === "0" || lower === "no") return { value: false };
      return { value: undefined, error: `Custom field "${def.label}" must be true/false or yes/no.` };
    }
    case "single_select": {
      const matched = def.options.find((opt) => opt.toLowerCase() === trimmed.toLowerCase());
      if (!matched) {
        return {
          value: undefined,
          error: `Custom field "${def.label}" value "${trimmed}" is not an allowed option (${def.options.join(", ")}).`,
        };
      }
      return { value: matched };
    }
    case "multi_select": {
      const parts = trimmed
        .split(/[|,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const selected: string[] = [];
      const seen = new Set<string>();
      for (const part of parts) {
        const matched = def.options.find((opt) => opt.toLowerCase() === part.toLowerCase());
        if (!matched) {
          return {
            value: undefined,
            error: `Custom field "${def.label}" option "${part}" is not allowed (${def.options.join(", ")}).`,
          };
        }
        if (!seen.has(matched)) {
          seen.add(matched);
          selected.push(matched);
        }
      }
      if (def.isRequired && selected.length === 0) {
        return { value: undefined, error: `Custom field "${def.label}" requires at least one option.` };
      }
      return { value: selected };
    }
    case "date": {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed) || Number.isNaN(Date.parse(`${trimmed}T00:00:00Z`))) {
        return { value: undefined, error: `Custom field "${def.label}" must be a valid YYYY-MM-DD date.` };
      }
      return { value: trimmed };
    }
    case "url": {
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          return { value: undefined, error: `Custom field "${def.label}" URL must use http:// or https://.` };
        }
        return { value: parsed.toString() };
      } catch {
        return { value: undefined, error: `Custom field "${def.label}" must be a valid URL.` };
      }
    }
  }
}

export function validateImportedSpreadsheetRows(params: {
  matrix: string[][];
  categories: AdminCategoryItem[];
  existingSkus: Set<string>;
  existingSlugs: Set<string>;
  existingProductCount: number;
  maxProducts: number;
  tenantId: string;
  lang: DashboardLang;
  categoryMappings?: Record<string, string>;
  rejectMissingCategories?: boolean;
  rejectedCategoryErrors?: Record<string, string>;
  customFieldDefinitions?: CustomFieldDefinition[];
}): {
  headerError: string | null;
  rows: ValidatedProductImportRow[];
  missingCategories: DetectedMissingCategory[];
} {
  const {
    matrix,
    categories,
    existingSkus,
    existingSlugs,
    existingProductCount,
    maxProducts,
    tenantId,
    lang,
    categoryMappings = {},
    rejectMissingCategories = false,
    rejectedCategoryErrors = {},
    customFieldDefinitions = [],
  } = params;

  if (matrix.length === 0) {
    return {
      headerError:
        lang === "mr"
          ? "फाइल रिकामी आहे किंवा अवैध आहे."
          : "The uploaded file is empty or unreadable.",
      rows: [],
      missingCategories: [],
    };
  }

  const rawHeaders = matrix[0].map((h) => normalizeHeaderKey(h));
  const idxMap = new Map<string, number>();
  rawHeaders.forEach((h, i) => {
    if (h && !idxMap.has(h)) idxMap.set(h, i);
  });

  const requiredCols = ["product_name", "sku", "category", "price_inr"];
  const missingCols = requiredCols.filter((c) => !idxMap.has(c));
  if (missingCols.length > 0) {
    return {
      headerError:
        lang === "mr"
          ? `गहाळ आवश्यक कॉलम्स: ${missingCols.join(", ")}`
          : `Missing required spreadsheet columns: ${missingCols.join(", ")}`,
      rows: [],
      missingCategories: [],
    };
  }

  const activeCustomFields = getActiveCustomFieldsForSpreadsheet(customFieldDefinitions);
  const activeCustomFieldMap = new Map(activeCustomFields.map((f) => [f.fieldKey, f]));
  const unknownCustomColumns: string[] = [];
  for (const h of rawHeaders) {
    if (h.startsWith(CUSTOM_FIELD_COLUMN_PREFIX)) {
      const parsedKey = parseCustomFieldSpreadsheetColumn(h);
      if (!parsedKey || !activeCustomFieldMap.has(parsedKey)) {
        unknownCustomColumns.push(h);
      }
    }
  }
  if (unknownCustomColumns.length > 0) {
    return {
      headerError:
        lang === "mr"
          ? `अज्ञात किंवा निष्क्रिय कस्टम फील्ड कॉलम्स: ${unknownCustomColumns.join(", ")}`
          : `Unknown or inactive custom field columns: ${unknownCustomColumns.join(", ")}. Create them in Custom Product Fields before importing.`,
      rows: [],
      missingCategories: [],
    };
  }

  const categoryById = new Map<string, AdminCategoryItem>();
  const categoryByKey = new Map<string, AdminCategoryItem>();
  for (const cat of categories) {
    categoryById.set(cat.id, cat);
    categoryByKey.set(cat.id.toLowerCase(), cat);
    categoryByKey.set(cat.slug.toLowerCase(), cat);
    categoryByKey.set(normalizeCategoryLookupKey(cat.title), cat);
  }

  const seenSkusInFile = new Set<string>();
  const seenSlugsInFile = new Set<string>();
  let acceptedQuotaCount = 0;

  const missingCatMap = new Map<string, DetectedMissingCategory>();

  const readCell = (row: string[], key: string): string => {
    const colIdx = idxMap.get(key);
    if (colIdx === undefined || colIdx >= row.length) return "";
    return unsanitizeImportedCell(row[colIdx] ?? "").trim();
  };

  const validatedRows: ValidatedProductImportRow[] = [];

  for (let r = 1; r < matrix.length; r++) {
    const rawRow = matrix[r];
    if (!rawRow || rawRow.every((cell) => !cell || !cell.trim())) {
      continue;
    }

    const rowNumber = r + 1;
    const rawName = readCell(rawRow, "product_name");
    const rawSku = readCell(rawRow, "sku");
    const rawCategory = readCell(rawRow, "category");
    const rawPrice = readCell(rawRow, "price_inr");
    const rawOriginalPrice = readCell(rawRow, "original_price_inr");
    const rawDescription = readCell(rawRow, "description");
    const rawSizes = readCell(rawRow, "sizes");
    const rawColours = readCell(rawRow, "colours");
    const rawInventory = readCell(rawRow, "inventory");
    const rawImages = readCell(rawRow, "image_references");
    const rawStatus = readCell(rawRow, "status");

    const errors: string[] = [];

    if (!rawName || rawName.length < 2) {
      errors.push("Product name is required (min 2 characters).");
    }

    const normalizedSku = rawSku.toUpperCase();
    if (!normalizedSku || normalizedSku.length < 2) {
      errors.push("SKU code is required (min 2 characters).");
    } else if (existingSkus.has(normalizedSku)) {
      errors.push(`SKU "${rawSku}" already exists in your store.`);
    } else if (seenSkusInFile.has(normalizedSku)) {
      errors.push(`Duplicate SKU "${rawSku}" in this file.`);
    }

    const cleanedCategoryTitle = rawCategory.trim().replace(/\s+/g, " ");
    const normalizedCatKey = normalizeCategoryLookupKey(cleanedCategoryTitle);
    const derivedCatSlug = slugifyProductIdentifier(cleanedCategoryTitle);
    const mappedCategoryId = categoryMappings[normalizedCatKey];
    const matchedCategory = cleanedCategoryTitle
      ? (mappedCategoryId ? categoryById.get(mappedCategoryId) : undefined) ??
        categoryByKey.get(normalizedCatKey) ??
        (derivedCatSlug ? categoryByKey.get(derivedCatSlug) : undefined)
      : undefined;

    let needsCategoryApproval = false;
    let missingCategoryKey: string | null = null;
    let missingCategoryName: string | null = null;

    if (!cleanedCategoryTitle) {
      errors.push("Category is required.");
    } else if (!matchedCategory) {
      if (!derivedCatSlug) {
        errors.push(`Category "${cleanedCategoryTitle}" is not a valid category name.`);
      } else if (rejectMissingCategories) {
        const specificReason = rejectedCategoryErrors[normalizedCatKey];
        errors.push(
          specificReason || `Category "${cleanedCategoryTitle}" was not approved for creation.`
        );
      } else {
        needsCategoryApproval = true;
        missingCategoryKey = normalizedCatKey;
        missingCategoryName = cleanedCategoryTitle;
      }
    }

    const parsedPrice = Number(rawPrice);
    if (!rawPrice || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      errors.push("Selling price must be a positive number.");
    }

    let parsedOriginalPrice: number | null = null;
    if (rawOriginalPrice) {
      const orig = Number(rawOriginalPrice);
      if (!Number.isFinite(orig) || orig <= 0) {
        errors.push("Original price must be a positive number.");
      } else if (Number.isFinite(parsedPrice) && orig < parsedPrice) {
        errors.push("Original / MRP price cannot be less than selling price.");
      } else {
        parsedOriginalPrice = Math.round(orig);
      }
    }

    let parsedStock = 0;
    if (rawInventory) {
      const inv = Number(rawInventory);
      if (!Number.isInteger(inv) || inv < 0) {
        errors.push("Inventory quantity must be a whole number >= 0.");
      } else {
        parsedStock = inv;
      }
    }

    const parsedSizes = splitMultiValueList(rawSizes);

    const colorResult = parseColorList(rawColours);
    if (colorResult.error) {
      errors.push(colorResult.error);
    }

    const imageResult = parseImageReferences(rawImages, tenantId, rawName || normalizedSku);
    if (imageResult.error) {
      errors.push(imageResult.error);
    }

    const rowCustomFields: Record<string, CustomFieldPrimitiveValue> = {};
    for (const def of activeCustomFields) {
      const colHeader = toCustomFieldSpreadsheetColumn(def.fieldKey);
      const hasCol = idxMap.has(colHeader);
      const rawCustomVal = hasCol ? readCell(rawRow, colHeader) : "";
      const parsedCustom = parseSpreadsheetCustomFieldValue(def, rawCustomVal);
      if (parsedCustom.error) {
        errors.push(parsedCustom.error);
      } else if (parsedCustom.value !== undefined) {
        rowCustomFields[def.fieldKey] = parsedCustom.value;
      }
    }

    const lowerStatus = (rawStatus || "active").toLowerCase();
    let isActive = true;
    if (lowerStatus === "active" || lowerStatus === "visible" || lowerStatus === "1" || lowerStatus === "true") {
      isActive = true;
    } else if (lowerStatus === "hidden" || lowerStatus === "inactive" || lowerStatus === "0" || lowerStatus === "false") {
      isActive = false;
    } else {
      errors.push(`Invalid status "${rawStatus}". Use "active" or "hidden".`);
    }

    let derivedSlug = slugifyProductIdentifier(rawName || normalizedSku);
    if (!derivedSlug) {
      derivedSlug = slugifyProductIdentifier(normalizedSku) || `product-${rowNumber}`;
    }
    if (existingSlugs.has(derivedSlug) || seenSlugsInFile.has(derivedSlug)) {
      const withSku = slugifyProductIdentifier(`${derivedSlug}-${normalizedSku}`);
      derivedSlug = withSku || `${derivedSlug}-${rowNumber}`;
    }
    if (existingSlugs.has(derivedSlug) || seenSlugsInFile.has(derivedSlug)) {
      errors.push(`Product slug "${derivedSlug}" collides with an existing product.`);
    }

    if (errors.length === 0) {
      if (existingProductCount + acceptedQuotaCount >= maxProducts) {
        errors.push(
          `Exceeds plan limit of ${maxProducts} products (${existingProductCount} existing + ${acceptedQuotaCount} queued).`
        );
      } else {
        acceptedQuotaCount += 1;
        seenSkusInFile.add(normalizedSku);
        seenSlugsInFile.add(derivedSlug);

        if (needsCategoryApproval && missingCategoryKey && missingCategoryName) {
          const existingMissing = missingCatMap.get(missingCategoryKey);
          if (existingMissing) {
            existingMissing.affectedRowCount += 1;
          } else {
            missingCatMap.set(missingCategoryKey, {
              normalizedKey: missingCategoryKey,
              displayName: missingCategoryName,
              derivedSlug,
              affectedRowCount: 1,
            });
          }
        }
      }
    }

    const isReadyRow = errors.length === 0 && !needsCategoryApproval && Boolean(matchedCategory);
    const totalCombinations =
      Math.max(1, parsedSizes.length) * Math.max(1, colorResult.colors.length);
    const needsStockAllocationChoice = totalCombinations > 1 && parsedStock > 0;

    validatedRows.push({
      rowNumber,
      rawName,
      rawSku,
      rawCategory: cleanedCategoryTitle,
      rawPrice,
      rawOriginalPrice,
      rawDescription,
      rawSizes,
      rawColours,
      rawInventory,
      rawImages,
      rawStatus: rawStatus || "active",
      valid: isReadyRow,
      needsCategoryApproval: errors.length === 0 && needsCategoryApproval,
      missingCategoryKey,
      missingCategoryName,
      errors,
      needsStockAllocationChoice,
      payload:
        isReadyRow && matchedCategory
          ? {
              name: rawName,
              code: normalizedSku,
              slug: derivedSlug,
              categoryId: matchedCategory.id,
              priceInr: Math.round(parsedPrice),
              originalPriceInr: parsedOriginalPrice,
              shortDescription: rawDescription,
              sizes: parsedSizes,
              colors: colorResult.colors,
              initialStock: parsedStock,
              images: imageResult.images,
              isActive,
              ...(Object.keys(rowCustomFields).length > 0 ? { customFields: rowCustomFields } : {}),
            }
          : undefined,
    });
  }

  return {
    headerError: null,
    rows: validatedRows,
    missingCategories: Array.from(missingCatMap.values()),
  };
}


export interface ValidatedVariantImportRow {
  rowNumber: number;
  productSku: string;
  variantSku: string;
  colourName: string;
  colourHex: string;
  size: string;
  priceInr: number | null;
  originalPriceInr: number | null;
  inventory: number;
  lowStockThreshold: number;
  imageReferences: string[];
  isActive: boolean;
  valid: boolean;
  errors: string[];
}

export function variantsToSpreadsheetRows(
  items: AdminProductItem[]
): Array<Array<string | number | null | undefined>> {
  const rows: Array<Array<string | number | null | undefined>> = [];
  for (const p of items) {
    const vars = Array.isArray(p.variants) && p.variants.length > 0 ? p.variants : [];
    const imgsByColor = new Map<string, string[]>();
    const defaultImgs: string[] = [];
    for (const img of p.images ?? []) {
      const ref = img.r2Key || img.url;
      if (!ref) continue;
      if (img.colorId) {
        const list = imgsByColor.get(img.colorId) ?? [];
        list.push(ref);
        imgsByColor.set(img.colorId, list);
      } else {
        defaultImgs.push(ref);
      }
    }
    if (vars.length === 0) {
      rows.push([
        p.code,
        p.code,
        p.colors?.[0]?.name ?? "Default",
        p.colors?.[0]?.hex ?? "#0F172A",
        p.sizes?.[0] ?? "Free Size",
        p.priceInr,
        p.originalPriceInr ?? "",
        p.totalStock ?? 0,
        5,
        defaultImgs.join(" | "),
        p.isActive ? "active" : "hidden",
      ]);
      continue;
    }
    for (const v of vars) {
      const colorImgs = imgsByColor.get(v.colorId) ?? defaultImgs;
      rows.push([
        p.code,
        v.sku,
        v.colorName,
        v.colorHex,
        v.size,
        v.priceOverrideInr ?? p.priceInr,
        v.originalPriceOverrideInr ?? p.originalPriceInr ?? "",
        v.quantity,
        v.lowStockThreshold ?? 5,
        colorImgs.join(" | "),
        v.isActive ? "active" : "hidden",
      ]);
    }
  }
  return rows;
}

export function validateImportedVariantRows(
  matrix: string[][],
  tenantId: string
): { headerError: string | null; rows: ValidatedVariantImportRow[] } {
  if (matrix.length === 0) {
    return { headerError: "The uploaded file is empty.", rows: [] };
  }
  const rawHeaders = matrix[0].map((h) => unsanitizeImportedCell(h).toLowerCase().trim().replace(/[\s-]+/g, "_"));
  const idxMap = new Map<string, number>();
  rawHeaders.forEach((h, i) => {
    if (h && !idxMap.has(h)) idxMap.set(h, i);
  });

  const required = ["product_sku", "variant_sku", "colour_name", "size", "inventory"];
  const missing = required.filter((c) => !idxMap.has(c));
  if (missing.length > 0) {
    return {
      headerError: `Missing required variant columns: ${missing.join(", ")}`,
      rows: [],
    };
  }

  const read = (row: string[], key: string): string => {
    const idx = idxMap.get(key);
    return idx !== undefined && idx < row.length ? unsanitizeImportedCell(row[idx] ?? "").trim() : "";
  };

  const seenVariantSkus = new Set<string>();
  const seenCombos = new Set<string>();
  const rows: ValidatedVariantImportRow[] = [];

  for (let r = 1; r < matrix.length; r++) {
    const raw = matrix[r];
    if (!raw || raw.every((c) => !c || !c.trim())) continue;
    const errors: string[] = [];

    const productSku = read(raw, "product_sku").toUpperCase();
    const variantSku = read(raw, "variant_sku").toUpperCase();
    const colourName = read(raw, "colour_name") || "Default";
    const rawHex = read(raw, "colour_hex");
    const size = read(raw, "size") || "Free Size";
    const rawPrice = read(raw, "price_inr");
    const rawOrig = read(raw, "original_price_inr");
    const rawInv = read(raw, "inventory");
    const rawThresh = read(raw, "low_stock_threshold");
    const rawImgs = read(raw, "image_references");
    const rawStatus = (read(raw, "status") || "active").toLowerCase();

    if (!productSku) errors.push("product_sku is required.");
    if (!variantSku) errors.push("variant_sku is required.");
    else if (seenVariantSkus.has(variantSku)) errors.push(`Duplicate variant_sku "${variantSku}".`);
    else seenVariantSkus.add(variantSku);

    const comboKey = `${productSku}::${colourName.toLowerCase()}::${size.toLowerCase()}`;
    if (seenCombos.has(comboKey)) {
      errors.push(`Duplicate (${colourName} / ${size}) for ${productSku}.`);
    } else {
      seenCombos.add(comboKey);
    }

    let colourHex = "#0F172A";
    if (rawHex) {
      if (!/^#[0-9a-fA-F]{3,8}$/.test(rawHex)) {
        errors.push(`Invalid colour_hex "${rawHex}".`);
      } else {
        colourHex = rawHex.toUpperCase();
      }
    }

    const parsedInv = Number(rawInv);
    if (!rawInv || !Number.isInteger(parsedInv) || parsedInv < 0) {
      errors.push("inventory must be a whole number >= 0.");
    }

    const parsedThresh = rawThresh ? Number(rawThresh) : 5;
    if (!Number.isInteger(parsedThresh) || parsedThresh < 0) {
      errors.push("low_stock_threshold must be >= 0.");
    }

    const priceInr = rawPrice ? Math.round(Number(rawPrice)) : null;
    if (rawPrice && (!Number.isFinite(Number(rawPrice)) || Number(rawPrice) <= 0)) {
      errors.push("price_inr must be positive.");
    }

    const originalPriceInr = rawOrig ? Math.round(Number(rawOrig)) : null;
    if (rawOrig && (!Number.isFinite(Number(rawOrig)) || Number(rawOrig) <= 0)) {
      errors.push("original_price_inr must be positive.");
    }

    const imgRefs = rawImgs
      ? rawImgs
          .split(/[|,\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    for (const ref of imgRefs) {
      if (ref.startsWith("tenants/") && !ref.startsWith(`tenants/${tenantId}/`)) {
        errors.push(`Cross-tenant image reference "${ref}" rejected.`);
      }
    }

    const isActive =
      rawStatus === "active" || rawStatus === "visible" || rawStatus === "1" || rawStatus === "true";

    rows.push({
      rowNumber: r + 1,
      productSku,
      variantSku,
      colourName,
      colourHex,
      size,
      priceInr,
      originalPriceInr,
      inventory: Number.isInteger(parsedInv) && parsedInv >= 0 ? parsedInv : 0,
      lowStockThreshold: Number.isInteger(parsedThresh) && parsedThresh >= 0 ? parsedThresh : 5,
      imageReferences: imgRefs,
      isActive,
      valid: errors.length === 0,
      errors,
    });
  }

  return { headerError: null, rows };
}

export async function bulkImportVariantBatch(
  items: ValidatedVariantImportRow[],
  options?: { signal?: AbortSignal }
): Promise<{
  ok: boolean;
  error?: string;
  upsertedCount: number;
  failedCount: number;
  results: Array<{ index: number; variantSku: string; ok: boolean; error?: string }>;
}> {
  const res = await adminApiFetch<{
    ok?: boolean;
    error?: string;
    upsertedCount?: number;
    failedCount?: number;
    results?: Array<{ index: number; variantSku: string; ok: boolean; error?: string }>;
  }>("/api/store-admin/products/bulk-import-variants", {
    method: "POST",
    body: JSON.stringify({ items }),
    signal: options?.signal,
    timeoutMs: 30_000,
  });

  if (!res.ok) {
    return {
      ok: false,
      error: res.data.error ?? `Variant import failed (HTTP ${res.status}).`,
      upsertedCount: 0,
      failedCount: items.length,
      results: [],
    };
  }

  return {
    ok: true,
    upsertedCount: Number(res.data.upsertedCount ?? 0),
    failedCount: Number(res.data.failedCount ?? 0),
    results: Array.isArray(res.data.results) ? res.data.results : [],
  };
}
