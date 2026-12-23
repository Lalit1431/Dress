export type ExtensionLifecycleStatus = "available" | "active" | "disabled" | "deprecated";

export type ExtensionCategory = "catalogue" | "operations" | "marketing" | "compliance";

export type ExtensionErrorCode =
  | "EXTENSION_NOT_AVAILABLE"
  | "EXTENSION_NOT_ASSIGNED"
  | "EXTENSION_DISABLED"
  | "EXTENSION_DEPENDENCY_MISSING"
  | "EXTENSION_CONFIGURATION_INVALID";

export interface StoreAdminExtensionNavMeta {
  readonly tabKey: string;
  readonly label: string;
  readonly labelMr: string;
  readonly icon: string;
  readonly order: number;
  readonly requiredPermission: string;
}

export interface ExtensionManifest {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly version: string;
  readonly category: ExtensionCategory;
  readonly requiredPermissions: readonly string[];
  readonly requiredFeatures: readonly string[];
  readonly dependencies: readonly string[];
  readonly configSchemaVersion: number;
  readonly supportedCapabilities: readonly string[];
  readonly storeAdminNav: StoreAdminExtensionNavMeta | null;
  readonly publicCapabilities: readonly string[];
}

export interface EffectiveExtensionAvailability {
  key: string;
  manifest: ExtensionManifest;
  globalStatus: ExtensionLifecycleStatus;
  assigned: boolean;
  tenantEnabled: boolean;
  dependenciesSatisfied: boolean;
  missingDependencies: string[];
  missingFeatures: string[];
  missingPermissions: string[];
  configValid: boolean;
  configErrors: string[];
  effectiveEnabled: boolean;
  reasonCode: ExtensionErrorCode | "FEATURE_NOT_ENABLED" | "FORBIDDEN" | "TENANT_INACTIVE" | null;
  config: Record<string, unknown>;
  configVersion: number;
  notes?: string;
  assignedAt?: string | null;
  updatedAt?: string | null;
}

export const CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY = "custom-product-fields" as const;

export type CustomFieldType =
  | "short_text"
  | "long_text"
  | "integer"
  | "decimal"
  | "boolean"
  | "single_select"
  | "multi_select"
  | "date"
  | "url";

export type CustomFieldEntityType = "product";

export const CUSTOM_FIELD_TYPES: readonly CustomFieldType[] = [
  "short_text",
  "long_text",
  "integer",
  "decimal",
  "boolean",
  "single_select",
  "multi_select",
  "date",
  "url",
] as const;

export const FILTERABLE_CUSTOM_FIELD_TYPES: ReadonlySet<CustomFieldType> = new Set([
  "boolean",
  "single_select",
  "multi_select",
]);

export const RESERVED_PRODUCT_FIELD_KEYS: ReadonlySet<string> = new Set([
  "id",
  "tenant_id",
  "tenantid",
  "sku",
  "code",
  "slug",
  "name",
  "name_mr",
  "namemr",
  "title",
  "category",
  "category_id",
  "categoryid",
  "category_slug",
  "price",
  "price_inr",
  "original_price",
  "original_price_inr",
  "hide_price",
  "inventory",
  "stock",
  "quantity",
  "in_stock",
  "color",
  "colors",
  "colour",
  "colours",
  "size",
  "sizes",
  "fabric",
  "fabric_mr",
  "description",
  "description_mr",
  "images",
  "status",
  "is_active",
  "is_new_arrival",
  "is_best_seller",
  "is_trending",
  "variants",
  "custom_fields",
  "customfields",
]);

export const EXTENSION_LIMITS = {
  MAX_CUSTOM_FIELDS_PER_TENANT: 50,
  MAX_OPTIONS_PER_FIELD: 50,
  MAX_FIELD_KEY_LENGTH: 48,
  MAX_FIELD_LABEL_LENGTH: 80,
  MAX_FIELD_DESCRIPTION_LENGTH: 300,
  MAX_SHORT_TEXT_LENGTH: 200,
  MAX_LONG_TEXT_LENGTH: 2000,
  MAX_OPTION_LENGTH: 80,
  MAX_URL_LENGTH: 500,
  MAX_ASSIGNMENT_NOTES_LENGTH: 500,
  MAX_CONFIG_PAYLOAD_BYTES: 16 * 1024,
} as const;

export interface CustomFieldValidationRules {
  min?: number | null;
  max?: number | null;
  maxLength?: number | null;
}

export interface CustomFieldDefinition {
  id: string;
  tenantId: string;
  entityType: CustomFieldEntityType;
  fieldKey: string;
  label: string;
  description: string;
  fieldType: CustomFieldType;
  isRequired: boolean;
  defaultValue: string | number | boolean | string[] | null;
  options: string[];
  validationRules: CustomFieldValidationRules;
  displayOrder: number;
  isPublic: boolean;
  isFilterable: boolean;
  isActive: boolean;
  storedValueCount?: number;
  createdAt: string;
  updatedAt: string;
}

export type CustomFieldPrimitiveValue = string | number | boolean | string[] | null;

export interface PublicCustomFieldValue {
  fieldKey: string;
  label: string;
  fieldType: CustomFieldType;
  value: string | number | boolean | string[];
  displayOrder: number;
}

export interface PublicCustomFieldFilterDefinition {
  fieldKey: string;
  label: string;
  fieldType: CustomFieldType;
  options: string[];
  displayOrder: number;
}
