import type {
  CustomFieldDefinition,
  CustomFieldEntityType,
  CustomFieldPrimitiveValue,
  CustomFieldType,
  CustomFieldValidationRules,
  EffectiveExtensionAvailability,
  ExtensionLifecycleStatus,
  ExtensionManifest,
  PublicCustomFieldFilterDefinition,
  PublicCustomFieldValue,
} from "./types";

export interface SuperAdminExtensionRegistryItem {
  manifest: ExtensionManifest;
  globalStatus: ExtensionLifecycleStatus;
  assignedTenantCount: number;
  enabledTenantCount: number;
  updatedAt: string | null;
}

export interface SuperAdminTenantExtensionItem extends EffectiveExtensionAvailability {
  tenantId: string;
}

export interface SuperAdminAssignExtensionPayload {
  assigned?: boolean;
  isEnabled?: boolean;
  config?: Record<string, unknown>;
  notes?: string;
}

export interface StoreAdminExtensionsResponse {
  extensions: EffectiveExtensionAvailability[];
}

export interface CustomFieldDefinitionInput {
  entityType?: CustomFieldEntityType;
  fieldKey: string;
  label: string;
  description?: string;
  fieldType: CustomFieldType;
  isRequired?: boolean;
  defaultValue?: CustomFieldPrimitiveValue;
  options?: string[];
  validationRules?: CustomFieldValidationRules;
  displayOrder?: number;
  isPublic?: boolean;
  isFilterable?: boolean;
  isActive?: boolean;
}

export interface CustomFieldDefinitionUpdateInput {
  label?: string;
  description?: string;
  fieldType?: CustomFieldType;
  isRequired?: boolean;
  defaultValue?: CustomFieldPrimitiveValue;
  options?: string[];
  validationRules?: CustomFieldValidationRules;
  displayOrder?: number;
  isPublic?: boolean;
  isFilterable?: boolean;
  isActive?: boolean;
  confirmTypeConversion?: boolean;
}

export interface CustomFieldsListResponse {
  items: CustomFieldDefinition[];
}

export interface PublicStorefrontExtensionsResponse {
  enabledExtensions: string[];
  capabilities: string[];
  customProductFields: {
    enabled: boolean;
    filterableFields: PublicCustomFieldFilterDefinition[];
  };
}

export interface ProductWithCustomFieldsPayload {
  customFields?: Record<string, CustomFieldPrimitiveValue>;
  publicCustomFields?: PublicCustomFieldValue[];
}

export const CUSTOM_FIELD_COLUMN_PREFIX = "custom.";

export function toCustomFieldSpreadsheetColumn(fieldKey: string): string {
  return `${CUSTOM_FIELD_COLUMN_PREFIX}${fieldKey}`;
}

export function parseCustomFieldSpreadsheetColumn(header: string): string | null {
  const trimmed = header.trim().toLowerCase();
  if (!trimmed.startsWith(CUSTOM_FIELD_COLUMN_PREFIX)) return null;
  const key = trimmed.slice(CUSTOM_FIELD_COLUMN_PREFIX.length).trim();
  return /^[a-z][a-z0-9_]{1,47}$/.test(key) ? key : null;
}
