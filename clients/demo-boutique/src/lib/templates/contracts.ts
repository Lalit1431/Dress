import type { FeatureKey, PackageType } from "@/types/platform";

export type TemplateDomain = "fashion" | "saree" | "jewellery" | "footwear" | "general";

export type TemplateType = "reusable" | "custom";

export type TemplateLifecycleStatus = "active" | "deprecated" | "sunset";

export type BusinessMode = "catalogue_only" | "catalogue_whatsapp" | "ecommerce";

export type TemplateOverrideSlot =
  | "Hero"
  | "Header"
  | "Footer"
  | "ProductCard"
  | "ProductDetailLayout"
  | "HeroAnimation";

export type OverrideBindingMap = Partial<Record<TemplateOverrideSlot, string>>;

export type StorefrontDesignVariantCompat = "basic" | "premium" | "jewellery";

export interface TemplateVersionEntry {
  version: string;
  status: TemplateLifecycleStatus;
  designVariant: StorefrontDesignVariantCompat;
  releaseNotes: string;
  rollbackVersion?: string;
  deprecatedReason?: string;
}

export interface TemplateMetadataEntry {
  templateId: string;
  name: string;
  domain: TemplateDomain;
  templateType: TemplateType;
  defaultThemeId: string;
  supportedBusinessModes: readonly BusinessMode[];
  supportedLocales: readonly string[];
  minPackage: PackageType;
  supportedOverrideSlots: readonly TemplateOverrideSlot[];
  /** Non-empty when templateType === "custom"; restricts usage strictly to these tenant IDs */
  allowedTenantIds?: readonly string[];
  defaultVersion: string;
  versions: Record<string, TemplateVersionEntry>;
}

export interface OverrideMetadataEntry {
  overrideKey: string;
  slot: TemplateOverrideSlot;
  domain: TemplateDomain;
  name: string;
  description: string;
  overrideScope?: "reusable" | "tenant_private";
  /** When set (or when overrideScope === "tenant_private"), only these tenant IDs are authorized */
  allowedTenantIds?: readonly string[];
  minPackage?: PackageType;
}

export interface TenantTemplateAssignmentInput {
  tenantId: string;
  industryType: string;
  packageType: PackageType;
  entitledFeatures: readonly FeatureKey[];
  designVariant?: StorefrontDesignVariantCompat | string | null;
  templateId?: string | null;
  templateVersion?: string | null;
  themeId?: string | null;
  businessMode?: BusinessMode | string | null;
  defaultLocale?: string | null;
  supportedLocales?: readonly string[] | null;
  overrideBindings?: Record<string, string> | null;
}

export interface ResolvedTemplateMetadata {
  templateId: string;
  templateVersion: string;
  templateType: TemplateType;
  domain: TemplateDomain;
  designVariant: StorefrontDesignVariantCompat;
  themeId: string;
  businessMode: BusinessMode;
  businessModeSource: "configured" | "derived_from_entitlements";
  defaultLocale: string;
  supportedLocales: string[];
  overrideBindings: OverrideBindingMap;
  lifecycleStatus: TemplateLifecycleStatus;
  rollbackVersion?: string;
  fallbackApplied: boolean;
  fallbackReason?: string;
  validationWarnings: string[];
}

export interface TemplateValidationResult {
  ok: boolean;
  errors: string[];
}
