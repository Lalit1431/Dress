import type { FeatureKey, PackageType } from "@/types/platform";
import type {
  BusinessMode,
  OverrideBindingMap,
  OverrideMetadataEntry,
  ResolvedTemplateMetadata,
  StorefrontDesignVariantCompat,
  TemplateDomain,
  TemplateMetadataEntry,
  TemplateOverrideSlot,
  TemplateValidationResult,
  TenantTemplateAssignmentInput,
} from "./contracts";

export const VALID_BUSINESS_MODES = new Set<BusinessMode>([
  "catalogue_only",
  "catalogue_whatsapp",
  "ecommerce",
]);

export const VALID_OVERRIDE_SLOTS = new Set<TemplateOverrideSlot>([
  "Hero",
  "Header",
  "Footer",
  "ProductCard",
  "ProductDetailLayout",
  "HeroAnimation",
]);

const PACKAGE_RANK: Record<PackageType, number> = {
  starter: 1,
  business: 2,
  premium: 3,
};

/**
 * Compile-time serializable registry of platform-approved templates and versions.
 * Custom/private templates remain isolated via `templateType: "custom"` + `allowedTenantIds`.
 */
export const TEMPLATE_METADATA_REGISTRY: Record<string, TemplateMetadataEntry> = {
  "basic-essential": {
    templateId: "basic-essential",
    name: "Essential Storefront",
    domain: "general",
    templateType: "reusable",
    defaultThemeId: "burgundy-gold",
    supportedBusinessModes: ["catalogue_only", "catalogue_whatsapp", "ecommerce"],
    supportedLocales: ["en"],
    minPackage: "starter",
    supportedOverrideSlots: ["Hero", "Header", "Footer", "ProductCard", "ProductDetailLayout"],
    defaultVersion: "1.0.0",
    versions: {
      "1.0.0": {
        version: "1.0.0",
        status: "active",
        designVariant: "basic",
        releaseNotes: "Clean static-friendly essential storefront with lightweight transitions.",
      },
    },
  },
  "fashion-couture": {
    templateId: "fashion-couture",
    name: "Royal Ethnic Couture",
    domain: "fashion",
    templateType: "reusable",
    defaultThemeId: "burgundy-gold",
    supportedBusinessModes: ["catalogue_only", "catalogue_whatsapp", "ecommerce"],
    supportedLocales: ["en"],
    minPackage: "business",
    supportedOverrideSlots: [
      "Hero",
      "Header",
      "Footer",
      "ProductCard",
      "ProductDetailLayout",
      "HeroAnimation",
    ],
    defaultVersion: "1.0.0",
    versions: {
      "1.0.0": {
        version: "1.0.0",
        status: "active",
        designVariant: "premium",
        releaseNotes: "GSAP cinematic couture hero and ethnic bento grid storefront.",
      },
      "1.1.0": {
        version: "1.1.0",
        status: "active",
        designVariant: "premium",
        rollbackVersion: "1.0.0",
        releaseNotes: "Editorial campaign pacing refinement preserving v1.0.0 layout compatibility.",
      },
    },
  },
  "jewellery-maison": {
    templateId: "jewellery-maison",
    name: "Royal Maharashtrian Bridal & Jewellery",
    domain: "jewellery",
    templateType: "reusable",
    defaultThemeId: "royal-maharashtrian",
    supportedBusinessModes: ["catalogue_only", "catalogue_whatsapp", "ecommerce"],
    supportedLocales: ["en", "mr", "hi"],
    minPackage: "starter",
    supportedOverrideSlots: [
      "Hero",
      "Header",
      "Footer",
      "ProductCard",
      "ProductDetailLayout",
      "HeroAnimation",
    ],
    defaultVersion: "2.0.0",
    versions: {
      "1.0.0": {
        version: "1.0.0",
        status: "active",
        designVariant: "jewellery",
        releaseNotes:
          "Legacy Luxury & Fashion Jewellery Maison layout preserved for existing pinned tenants.",
      },
      "2.0.0": {
        version: "2.0.0",
        status: "active",
        designVariant: "jewellery",
        rollbackVersion: "1.0.0",
        releaseNotes:
          "Royal Maharashtrian Bridal Jewellery experience with bilingual EN/Marathi support, antique gold filigree framing, Instagram-style catalogue and WhatsApp enquiry flows.",
      },
    },
  },
};

/**
 * Compile-time allowlist of build-time component override keys.
 * Tenant-private overrides enforce `allowedTenantIds` strictly; reusable overrides
 * may be bound across compatible domain tenants via Super Admin.
 */
export const OVERRIDE_METADATA_REGISTRY: Record<string, OverrideMetadataEntry> = {
  "fashion-minimal-header": {
    overrideKey: "fashion-minimal-header",
    slot: "Header",
    domain: "fashion",
    name: "Minimal Editorial Header",
    description: "Streamlined single-row boutique navigation bar.",
    overrideScope: "reusable",
  },
  "fashion-royal-hero": {
    overrideKey: "fashion-royal-hero",
    slot: "Hero",
    domain: "fashion",
    name: "Deep Burgundy Atelier Hero",
    description: "Centered high-contrast deep burgundy typographic campaign hero.",
    overrideScope: "reusable",
  },
  "fashion-subtle-motion": {
    overrideKey: "fashion-subtle-motion",
    slot: "HeroAnimation",
    domain: "fashion",
    name: "Subtle Couture Motion Emblem",
    description: "Restrained champagne filigree motion indicator for Hero headings.",
    overrideScope: "reusable",
  },
  "jewellery-vault-hero": {
    overrideKey: "jewellery-vault-hero",
    slot: "Hero",
    domain: "jewellery",
    name: "Private Vault Hero",
    description: "Editorial salon vault hero focused on bridal kundan & gold collections.",
    overrideScope: "reusable",
  },
  "jewellery-minimal-footer": {
    overrideKey: "jewellery-minimal-footer",
    slot: "Footer",
    domain: "jewellery",
    name: "Concierge Minimal Footer",
    description: "Compact single-band WhatsApp concierge luxury footer.",
    overrideScope: "reusable",
  },
  "jewellery-hallmark-card": {
    overrideKey: "jewellery-hallmark-card",
    slot: "ProductCard",
    domain: "jewellery",
    name: "Square Hallmark Spec Card",
    description: "1:1 macro jewellery product card highlighting metal purity and price.",
    overrideScope: "reusable",
  },
  "jewellery-atelier-pdp": {
    overrideKey: "jewellery-atelier-pdp",
    slot: "ProductDetailLayout",
    domain: "jewellery",
    name: "Atelier Concierge PDP",
    description: "Split-grid concierge product showcase layout.",
    overrideScope: "reusable",
  },
};

export function mapIndustryToTemplateDomain(industryType: string | null | undefined): TemplateDomain {
  const norm = (industryType ?? "").trim().toLowerCase();
  if (norm === "jewellery") return "jewellery";
  if (norm === "saree") return "saree";
  if (norm === "footwear") return "footwear";
  if (norm === "clothing" || norm === "fashion-boutique" || norm === "fashion") return "fashion";
  return "general";
}

/**
 * Backward-compatible derivation of BusinessMode from an existing tenant's active entitlements.
 * Never overrides existing cart-enabled storefronts to `catalogue_whatsapp`.
 */
export function deriveBusinessModeFromEntitlements(
  entitledFeatures: readonly FeatureKey[]
): BusinessMode {
  const set = new Set<FeatureKey>(entitledFeatures);
  if (set.has("shoppingCart") || set.has("paymentGateway")) {
    return "ecommerce";
  }
  if (set.has("whatsappEnquiry") || set.has("whatsappOrdering")) {
    return "catalogue_whatsapp";
  }
  return "catalogue_only";
}

/**
 * Enforces configured/derived BusinessMode server-side across entitlement sets,
 * guaranteeing restricted workflows cannot execute even if package_features has extra flags.
 */
export function applyBusinessModeToEntitlements(
  entitledFeatures: readonly FeatureKey[],
  businessMode: BusinessMode
): FeatureKey[] {
  if (businessMode === "catalogue_only") {
    return entitledFeatures.filter(
      (f) =>
        f !== "shoppingCart" &&
        f !== "paymentGateway" &&
        f !== "customerAuth" &&
        f !== "orderTracking" &&
        f !== "couponManagement" &&
        f !== "whatsappOrdering" &&
        f !== "whatsappEnquiry"
    );
  }
  if (businessMode === "catalogue_whatsapp") {
    return entitledFeatures.filter(
      (f) =>
        f !== "shoppingCart" &&
        f !== "paymentGateway" &&
        f !== "customerAuth" &&
        f !== "orderTracking" &&
        f !== "couponManagement"
    );
  }
  return [...entitledFeatures];
}

/**
 * Picks ONLY an approved reusable template as safe fallback — never a private/custom template.
 */
export function selectDefaultReusableTemplateId(params: {
  industryType: string;
  packageType: PackageType;
  designVariant?: StorefrontDesignVariantCompat | string | null;
  templates?: Record<string, TemplateMetadataEntry>;
}): string {
  const registry = params.templates ?? TEMPLATE_METADATA_REGISTRY;
  const pickReusable = (candidateId: string): string | null => {
    const entry = registry[candidateId];
    return entry && entry.templateType === "reusable" ? entry.templateId : null;
  };

  if (params.designVariant === "basic") {
    return pickReusable("basic-essential") ?? "basic-essential";
  }
  if (params.designVariant === "jewellery") {
    return pickReusable("jewellery-maison") ?? "jewellery-maison";
  }
  if (params.designVariant === "premium") {
    return pickReusable("fashion-couture") ?? "fashion-couture";
  }

  if (params.packageType === "starter") {
    return pickReusable("basic-essential") ?? "basic-essential";
  }

  const domain = mapIndustryToTemplateDomain(params.industryType);
  if (domain === "jewellery") {
    return pickReusable("jewellery-maison") ?? "jewellery-maison";
  }
  return pickReusable("fashion-couture") ?? "fashion-couture";
}

function isTemplateOwnedByTenant(entry: TemplateMetadataEntry, tenantId: string): boolean {
  if (entry.templateType === "reusable") return true;
  if (!tenantId) return false;
  return Boolean(entry.allowedTenantIds?.includes(tenantId));
}

function isOverrideOwnedByTenant(entry: OverrideMetadataEntry, tenantId: string): boolean {
  if (entry.allowedTenantIds && entry.allowedTenantIds.length > 0) {
    return Boolean(tenantId && entry.allowedTenantIds.includes(tenantId));
  }
  if (entry.overrideScope === "tenant_private") {
    return false; // Private overrides without explicit allowedTenantIds must deny by default
  }
  return entry.overrideScope === "reusable";
}

/**
 * Server-side validation helper for Super Admin / Store Admin template & override assignments.
 */
export function validateTenantTemplateAssignment(
  input: TenantTemplateAssignmentInput,
  registries?: {
    templates?: Record<string, TemplateMetadataEntry>;
    overrides?: Record<string, OverrideMetadataEntry>;
  }
): TemplateValidationResult {
  const templates = registries?.templates ?? TEMPLATE_METADATA_REGISTRY;
  const overrides = registries?.overrides ?? OVERRIDE_METADATA_REGISTRY;
  const errors: string[] = [];

  if (input.templateId !== undefined && input.templateId !== null && input.templateId !== "") {
    const tpl = templates[input.templateId];
    if (!tpl) {
      errors.push(`Unknown template '${input.templateId}'.`);
    } else {
      if (!isTemplateOwnedByTenant(tpl, input.tenantId)) {
        errors.push(`Tenant '${input.tenantId}' is not authorized to use private template '${tpl.templateId}'.`);
      }

      if (PACKAGE_RANK[input.packageType] < PACKAGE_RANK[tpl.minPackage]) {
        errors.push(
          `Package '${input.packageType}' does not meet minimum requirement '${tpl.minPackage}' for template '${tpl.templateId}'.`
        );
      }

      const verKey = input.templateVersion?.trim() || tpl.defaultVersion;
      const verEntry = tpl.versions[verKey];
      if (!verEntry) {
        errors.push(`Unknown version '${verKey}' for template '${tpl.templateId}'.`);
      } else if (verEntry.status === "sunset") {
        errors.push(`Template version '${tpl.templateId}@${verKey}' is sunset and cannot be assigned.`);
      }

      if (
        input.businessMode &&
        !tpl.supportedBusinessModes.includes(input.businessMode as BusinessMode)
      ) {
        errors.push(
          `Template '${tpl.templateId}' does not support businessMode '${input.businessMode}'.`
        );
      }

      if (input.overrideBindings) {
        for (const [slotRaw, overrideKey] of Object.entries(input.overrideBindings)) {
          if (!VALID_OVERRIDE_SLOTS.has(slotRaw as TemplateOverrideSlot)) {
            errors.push(`Unsupported override slot '${slotRaw}'.`);
            continue;
          }
          const slot = slotRaw as TemplateOverrideSlot;
          if (!tpl.supportedOverrideSlots.includes(slot)) {
            errors.push(`Template '${tpl.templateId}' does not support override slot '${slot}'.`);
          }
          const ovEntry = overrides[overrideKey];
          if (!ovEntry) {
            errors.push(`Unregistered override key '${overrideKey}'.`);
            continue;
          }
          if (ovEntry.slot !== slot) {
            errors.push(
              `Override '${overrideKey}' targets slot '${ovEntry.slot}', not '${slot}'.`
            );
          }
          if (!isOverrideOwnedByTenant(ovEntry, input.tenantId)) {
            errors.push(
              `Tenant '${input.tenantId}' is not authorized to use override '${overrideKey}'.`
            );
          }
          if (ovEntry.minPackage && PACKAGE_RANK[input.packageType] < PACKAGE_RANK[ovEntry.minPackage]) {
            errors.push(
              `Override '${overrideKey}' requires at least package '${ovEntry.minPackage}'.`
            );
          }
        }
      }
    }
  } else if (input.overrideBindings && Object.keys(input.overrideBindings).length > 0) {
    for (const [slotRaw, overrideKey] of Object.entries(input.overrideBindings)) {
      const ovEntry = overrides[overrideKey];
      if (!ovEntry || ovEntry.slot !== slotRaw || !isOverrideOwnedByTenant(ovEntry, input.tenantId)) {
        errors.push(`Unauthorized or invalid override '${overrideKey}' for slot '${slotRaw}'.`);
      }
    }
  }

  if (
    input.businessMode !== undefined &&
    input.businessMode !== null &&
    input.businessMode !== "" &&
    !VALID_BUSINESS_MODES.has(input.businessMode as BusinessMode)
  ) {
    errors.push(`Invalid businessMode '${input.businessMode}'.`);
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Resolves a tenant's effective serializable template, version, overrides, locales, and businessMode.
 * Always falls back safely ONLY to an approved reusable template when an assignment is invalid/unowned.
 */
export function resolveTenantTemplateSelection(
  input: TenantTemplateAssignmentInput,
  registries?: {
    templates?: Record<string, TemplateMetadataEntry>;
    overrides?: Record<string, OverrideMetadataEntry>;
  }
): ResolvedTemplateMetadata {
  const templates = registries?.templates ?? TEMPLATE_METADATA_REGISTRY;
  const overrides = registries?.overrides ?? OVERRIDE_METADATA_REGISTRY;
  const warnings: string[] = [];

  const fallbackReusableId = selectDefaultReusableTemplateId({
    industryType: input.industryType,
    packageType: input.packageType,
    designVariant: input.designVariant,
    templates,
  });

  const derivedBusinessMode = deriveBusinessModeFromEntitlements(input.entitledFeatures);
  let effectiveBusinessMode: BusinessMode = derivedBusinessMode;
  let businessModeSource: "configured" | "derived_from_entitlements" = "derived_from_entitlements";

  if (input.businessMode && VALID_BUSINESS_MODES.has(input.businessMode as BusinessMode)) {
    effectiveBusinessMode = input.businessMode as BusinessMode;
    businessModeSource = "configured";
  } else if (input.businessMode) {
    warnings.push(`Invalid configured businessMode '${input.businessMode}', derived from entitlements.`);
  }

  let selectedEntry: TemplateMetadataEntry | undefined;
  let fallbackApplied = false;
  let fallbackReason: string | undefined;

  if (input.templateId && input.templateId.trim()) {
    const requestedId = input.templateId.trim();
    const candidate = templates[requestedId];
    if (!candidate) {
      fallbackApplied = true;
      fallbackReason = `Unregistered templateId '${requestedId}'; fell back to reusable '${fallbackReusableId}'.`;
      warnings.push(fallbackReason);
    } else if (!isTemplateOwnedByTenant(candidate, input.tenantId)) {
      fallbackApplied = true;
      fallbackReason = `Unauthorized private template '${requestedId}' for tenant '${input.tenantId}'; fell back to reusable '${fallbackReusableId}'.`;
      warnings.push(fallbackReason);
    } else if (PACKAGE_RANK[input.packageType] < PACKAGE_RANK[candidate.minPackage]) {
      fallbackApplied = true;
      fallbackReason = `Package '${input.packageType}' is insufficient for '${requestedId}'; fell back to reusable '${fallbackReusableId}'.`;
      warnings.push(fallbackReason);
    } else {
      selectedEntry = candidate;
    }
  }

  if (!selectedEntry) {
    selectedEntry = templates[fallbackReusableId] ?? TEMPLATE_METADATA_REGISTRY["fashion-couture"];
  }

  // Version pinning with safe rollback/default protection (sunset versions fall back to defaultVersion)
  const requestedVersion = input.templateVersion?.trim() || selectedEntry.defaultVersion;
  let versionEntry = selectedEntry.versions[requestedVersion];
  if (!versionEntry || versionEntry.status === "sunset") {
    const reason = !versionEntry
      ? `Unknown template version '${requestedVersion}' on '${selectedEntry.templateId}'; pinned to default '${selectedEntry.defaultVersion}'.`
      : `Template version '${selectedEntry.templateId}@${requestedVersion}' is sunset; fell back to '${selectedEntry.defaultVersion}'.`;
    warnings.push(reason);
    fallbackApplied = true;
    fallbackReason = fallbackReason ?? reason;
    versionEntry = selectedEntry.versions[selectedEntry.defaultVersion];
  }

  // Verify businessMode is supported by the resolved template
  if (!selectedEntry.supportedBusinessModes.includes(effectiveBusinessMode)) {
    warnings.push(
      `BusinessMode '${effectiveBusinessMode}' unsupported by '${selectedEntry.templateId}'; using '${derivedBusinessMode}'.`
    );
    effectiveBusinessMode = selectedEntry.supportedBusinessModes.includes(derivedBusinessMode)
      ? derivedBusinessMode
      : selectedEntry.supportedBusinessModes[0];
  }

  // Validate approved override bindings strictly per slot & tenant ownership
  const safeOverrides: OverrideBindingMap = {};
  if (input.overrideBindings) {
    for (const [slotRaw, overrideKey] of Object.entries(input.overrideBindings)) {
      if (!VALID_OVERRIDE_SLOTS.has(slotRaw as TemplateOverrideSlot)) {
        warnings.push(`Ignored invalid override slot '${slotRaw}'.`);
        continue;
      }
      const slot = slotRaw as TemplateOverrideSlot;
      if (!selectedEntry.supportedOverrideSlots.includes(slot)) {
        warnings.push(`Ignored unsupported override slot '${slot}' for '${selectedEntry.templateId}'.`);
        continue;
      }
      const ovEntry = overrides[overrideKey];
      if (!ovEntry || ovEntry.slot !== slot || !isOverrideOwnedByTenant(ovEntry, input.tenantId)) {
        warnings.push(`Rejected unauthorized or unknown override '${overrideKey}' on slot '${slot}'.`);
        continue;
      }
      if (ovEntry.minPackage && PACKAGE_RANK[input.packageType] < PACKAGE_RANK[ovEntry.minPackage]) {
        warnings.push(`Rejected override '${overrideKey}': requires package '${ovEntry.minPackage}'.`);
        continue;
      }
      safeOverrides[slot] = ovEntry.overrideKey;
    }
  }

  const rawLocales = (input.supportedLocales ?? [])
    .map((l) => l.trim().toLowerCase())
    .filter(Boolean);
  const supportedLocales =
    rawLocales.length > 0 ? Array.from(new Set(rawLocales)) : [...selectedEntry.supportedLocales];
  const reqDefaultLocale = (input.defaultLocale ?? "").trim().toLowerCase();
  const defaultLocale =
    reqDefaultLocale && supportedLocales.includes(reqDefaultLocale)
      ? reqDefaultLocale
      : supportedLocales[0] ?? "en";

  return {
    templateId: selectedEntry.templateId,
    templateVersion: versionEntry.version,
    templateType: selectedEntry.templateType,
    domain: selectedEntry.domain,
    designVariant: versionEntry.designVariant,
    themeId: input.themeId?.trim() || selectedEntry.defaultThemeId,
    businessMode: effectiveBusinessMode,
    businessModeSource,
    defaultLocale,
    supportedLocales,
    overrideBindings: safeOverrides,
    lifecycleStatus: versionEntry.status,
    rollbackVersion: versionEntry.rollbackVersion,
    fallbackApplied,
    fallbackReason,
    validationWarnings: warnings,
  };
}
