import {
  CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY,
  EXTENSION_LIMITS,
  type ExtensionManifest,
} from "@shared/extensions/types";
import type {
  ExtensionConfigValidationResult,
  RegisteredExtensionModule,
} from "../contracts";

export const CUSTOM_PRODUCT_FIELDS_MANIFEST: ExtensionManifest = {
  key: CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY,
  name: "Custom Product Fields",
  description:
    "Allows tenants to define and manage typed custom product attributes (e.g. fabric care, metal purity, certification) without schema changes.",
  version: "1.0.0",
  category: "catalogue",
  requiredPermissions: ["store:products:read"],
  requiredFeatures: ["productManagement"],
  dependencies: [],
  configSchemaVersion: 1,
  supportedCapabilities: [
    "custom_field_definitions",
    "product_custom_values",
    "public_product_attributes",
    "catalogue_attribute_filtering",
    "spreadsheet_custom_columns",
  ],
  storeAdminNav: {
    tabKey: "ext:custom-product-fields",
    label: "Custom Fields",
    labelMr: "कस्टम फील्ड्स",
    icon: "SlidersHorizontal",
    order: 10,
    requiredPermission: "store:products:read",
  },
  publicCapabilities: ["public_product_attributes", "catalogue_attribute_filtering"],
};

export function validateCustomProductFieldsConfig(
  rawConfig: unknown
): ExtensionConfigValidationResult {
  if (rawConfig === undefined || rawConfig === null) {
    return {
      valid: true,
      sanitizedConfig: { maxFieldsPerProduct: EXTENSION_LIMITS.MAX_CUSTOM_FIELDS_PER_TENANT, showEmptySectionOnStorefront: false },
      errors: [],
    };
  }
  if (typeof rawConfig !== "object" || Array.isArray(rawConfig)) {
    return {
      valid: false,
      sanitizedConfig: {},
      errors: ["Extension configuration must be a JSON object."],
    };
  }

  const obj = rawConfig as Record<string, unknown>;
  const errors: string[] = [];
  const allowedKeys = new Set(["maxFieldsPerProduct", "showEmptySectionOnStorefront", "sectionHeading"]);
  for (const key of Object.keys(obj)) {
    if (!allowedKeys.has(key)) {
      errors.push(`Unsupported configuration property: ${key}`);
    }
  }

  let maxFieldsPerProduct: number = EXTENSION_LIMITS.MAX_CUSTOM_FIELDS_PER_TENANT;
  if (obj.maxFieldsPerProduct !== undefined) {
    if (
      typeof obj.maxFieldsPerProduct !== "number" ||
      !Number.isInteger(obj.maxFieldsPerProduct) ||
      obj.maxFieldsPerProduct < 1 ||
      obj.maxFieldsPerProduct > EXTENSION_LIMITS.MAX_CUSTOM_FIELDS_PER_TENANT
    ) {
      errors.push(
        `maxFieldsPerProduct must be an integer between 1 and ${EXTENSION_LIMITS.MAX_CUSTOM_FIELDS_PER_TENANT}.`
      );
    } else {
      maxFieldsPerProduct = obj.maxFieldsPerProduct;
    }
  }

  let showEmptySectionOnStorefront = false;
  if (obj.showEmptySectionOnStorefront !== undefined) {
    if (typeof obj.showEmptySectionOnStorefront !== "boolean") {
      errors.push("showEmptySectionOnStorefront must be a boolean.");
    } else {
      showEmptySectionOnStorefront = obj.showEmptySectionOnStorefront;
    }
  }

  let sectionHeading = "Additional Details";
  if (obj.sectionHeading !== undefined) {
    if (typeof obj.sectionHeading !== "string") {
      errors.push("sectionHeading must be a string.");
    } else {
      const trimmed = obj.sectionHeading.trim();
      if (trimmed.length === 0 || trimmed.length > 60) {
        errors.push("sectionHeading must be between 1 and 60 characters.");
      } else if (/[<>]/.test(trimmed)) {
        errors.push("sectionHeading cannot contain HTML angle brackets.");
      } else {
        sectionHeading = trimmed;
      }
    }
  }

  return {
    valid: errors.length === 0,
    sanitizedConfig: {
      maxFieldsPerProduct,
      showEmptySectionOnStorefront,
      sectionHeading,
    },
    errors,
  };
}

export const customProductFieldsModule: RegisteredExtensionModule = {
  manifest: CUSTOM_PRODUCT_FIELDS_MANIFEST,
  validateConfig: validateCustomProductFieldsConfig,
  defaultConfig: () => ({
    maxFieldsPerProduct: EXTENSION_LIMITS.MAX_CUSTOM_FIELDS_PER_TENANT,
    showEmptySectionOnStorefront: false,
    sectionHeading: "Additional Details",
  }),
};
