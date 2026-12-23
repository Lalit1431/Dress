import assert from "node:assert/strict";
import test from "node:test";
import { getPackageFeatures } from "../webbharari-website/src/config/features.config.ts";
import type { OverrideMetadataEntry, TemplateMetadataEntry } from "../webbharari-website/src/lib/templates/contracts.ts";
import {
  applyBusinessModeToEntitlements,
  deriveBusinessModeFromEntitlements,
  resolveTenantTemplateSelection,
  TEMPLATE_METADATA_REGISTRY,
  validateTenantTemplateAssignment,
} from "../webbharari-website/src/lib/templates/metadata.ts";
import { resolveTemplateHomeComponent } from "../webbharari-website/src/lib/templates/component-registry.tsx";
import { BasicHomepage } from "../webbharari-website/src/components/shared/basic/BasicHomepage.tsx";
import { PremiumHomepageV110 } from "../webbharari-website/src/components/fashion/templates/couture/PremiumHomepageV110.tsx";
import { JewelleryHomepage } from "../webbharari-website/src/components/jewellery/templates/maison/JewelleryHomepage.tsx";
import { JewelleryHomepageV2 } from "../webbharari-website/src/components/jewellery/templates/maison/v2/JewelleryHomepageV2.tsx";
import { buildStaticFallbackStorefront } from "../webbharari-website/src/lib/storefront/tenant-data.ts";

test("Phase H1 derives existing BusinessMode without breaking Premium/Advanced cart and enforces explicit restrictions", () => {
  const basicFeatures = getPackageFeatures("starter");
  const premiumFeatures = getPackageFeatures("business");
  const advancedFeatures = getPackageFeatures("premium");

  // Backward compatibility: Basic -> catalogue_whatsapp, Premium/Advanced -> ecommerce
  assert.equal(deriveBusinessModeFromEntitlements(basicFeatures), "catalogue_whatsapp");
  assert.equal(deriveBusinessModeFromEntitlements(premiumFeatures), "ecommerce");
  assert.equal(deriveBusinessModeFromEntitlements(advancedFeatures), "ecommerce");

  // Explicit catalogue_whatsapp restricts cart & payment even on Premium package
  const whatsappRestricted = applyBusinessModeToEntitlements(
    premiumFeatures,
    "catalogue_whatsapp"
  );
  assert.equal(whatsappRestricted.includes("shoppingCart"), false);
  assert.equal(whatsappRestricted.includes("paymentGateway"), false);
  assert.equal(whatsappRestricted.includes("whatsappEnquiry"), true);
  assert.equal(whatsappRestricted.includes("whatsappOrdering"), true);

  // Explicit catalogue_only disables both cart and WhatsApp ordering/enquiry
  const catalogueOnlyRestricted = applyBusinessModeToEntitlements(
    premiumFeatures,
    "catalogue_only"
  );
  assert.equal(catalogueOnlyRestricted.includes("shoppingCart"), false);
  assert.equal(catalogueOnlyRestricted.includes("whatsappEnquiry"), false);
  assert.equal(catalogueOnlyRestricted.includes("whatsappOrdering"), false);
  assert.equal(catalogueOnlyRestricted.includes("productCatalogue"), true);
});

test("Phase H1 preserves designVariant compatibility and multi-version pinning + rollback", () => {
  const premiumFeatures = getPackageFeatures("business");

  const resolvedBasic = resolveTenantTemplateSelection({
    tenantId: "t_basic",
    industryType: "clothing",
    packageType: "starter",
    entitledFeatures: getPackageFeatures("starter"),
    designVariant: "basic",
  });
  assert.equal(resolvedBasic.templateId, "basic-essential");
  assert.equal(resolvedBasic.designVariant, "basic");
  assert.equal(resolvedBasic.businessMode, "catalogue_whatsapp");
  assert.equal(resolvedBasic.businessModeSource, "derived_from_entitlements");
  assert.equal(resolveTemplateHomeComponent(resolvedBasic, "starter"), BasicHomepage);

  const resolvedFashionPinned = resolveTenantTemplateSelection({
    tenantId: "t_fashion",
    industryType: "clothing",
    packageType: "business",
    entitledFeatures: premiumFeatures,
    designVariant: "premium",
    templateId: "fashion-couture",
    templateVersion: "1.1.0",
  });
  assert.equal(resolvedFashionPinned.templateId, "fashion-couture");
  assert.equal(resolvedFashionPinned.templateVersion, "1.1.0");
  assert.equal(resolvedFashionPinned.rollbackVersion, "1.0.0");
  assert.equal(resolvedFashionPinned.businessMode, "ecommerce");
  assert.equal(resolveTemplateHomeComponent(resolvedFashionPinned, "premium"), PremiumHomepageV110);

  const resolvedJewellery = resolveTenantTemplateSelection({
    tenantId: "t_jewel",
    industryType: "jewellery",
    packageType: "business",
    entitledFeatures: premiumFeatures,
    designVariant: "jewellery",
  });
  assert.equal(resolvedJewellery.templateId, "jewellery-maison");
  assert.equal(resolvedJewellery.templateVersion, "2.0.0");
  assert.equal(resolvedJewellery.designVariant, "jewellery");
  assert.equal(resolveTemplateHomeComponent(resolvedJewellery, "jewellery"), JewelleryHomepageV2);

  const resolvedJewelleryPinnedV1 = resolveTenantTemplateSelection({
    tenantId: "t_jewel_legacy",
    industryType: "jewellery",
    packageType: "business",
    entitledFeatures: premiumFeatures,
    templateId: "jewellery-maison",
    templateVersion: "1.0.0",
  });
  assert.equal(resolveTemplateHomeComponent(resolvedJewelleryPinnedV1, "jewellery"), JewelleryHomepage);

  // Unknown version falls back safely to template's defaultVersion cleanly
  const unknownVersion = resolveTenantTemplateSelection({
    tenantId: "t_fashion",
    industryType: "clothing",
    packageType: "business",
    entitledFeatures: premiumFeatures,
    templateId: "fashion-couture",
    templateVersion: "9.9.9",
  });
  assert.equal(unknownVersion.templateVersion, "1.0.0");
  assert.equal(unknownVersion.fallbackApplied, true);
});

test("Phase H1 enforces tenant ownership for private custom templates and overrides with safe reusable fallback", () => {
  const customTemplates: Record<string, TemplateMetadataEntry> = {
    ...TEMPLATE_METADATA_REGISTRY,
    "shine-bridal-jewellery": {
      templateId: "shine-bridal-jewellery",
      name: "Shine Bridal Bespoke",
      domain: "jewellery",
      templateType: "custom",
      defaultThemeId: "royal-luxury",
      supportedBusinessModes: ["catalogue_only", "catalogue_whatsapp"],
      supportedLocales: ["en", "mr"],
      minPackage: "starter",
      supportedOverrideSlots: ["Hero", "Header", "Footer"],
      allowedTenantIds: ["shine-bridal-jewellery"],
      defaultVersion: "1.0.0",
      versions: {
        "1.0.0": {
          version: "1.0.0",
          status: "active",
          designVariant: "jewellery",
          releaseNotes: "Custom Shine Bridal Jewellery design",
        },
      },
    },
  };

  const customOverrides: Record<string, OverrideMetadataEntry> = {
    "royal-gold-hero": {
      overrideKey: "royal-gold-hero",
      slot: "Hero",
      domain: "jewellery",
      name: "Royal Gold Hero",
      description: "Private hero override owned strictly by royal-gold",
      overrideScope: "tenant_private",
      allowedTenantIds: ["royal-gold"],
    },
  };

  const premiumFeatures = getPackageFeatures("business");

  // Authorized owner succeeds
  const authorized = resolveTenantTemplateSelection(
    {
      tenantId: "shine-bridal-jewellery",
      industryType: "jewellery",
      packageType: "starter",
      entitledFeatures: getPackageFeatures("starter"),
      templateId: "shine-bridal-jewellery",
      businessMode: "catalogue_whatsapp",
      defaultLocale: "mr",
      supportedLocales: ["en", "mr"],
    },
    { templates: customTemplates, overrides: customOverrides }
  );
  assert.equal(authorized.templateId, "shine-bridal-jewellery");
  assert.equal(authorized.templateType, "custom");
  assert.equal(authorized.fallbackApplied, false);
  assert.equal(authorized.defaultLocale, "mr");
  assert.deepEqual(authorized.supportedLocales, ["en", "mr"]);

  // Unauthorized tenant attempting to load Shine's private custom template OR Royal Gold's override
  const unauthorized = resolveTenantTemplateSelection(
    {
      tenantId: "attacker-store",
      industryType: "jewellery",
      packageType: "business",
      entitledFeatures: premiumFeatures,
      templateId: "shine-bridal-jewellery",
      overrideBindings: { Hero: "royal-gold-hero" },
    },
    { templates: customTemplates, overrides: customOverrides }
  );
  assert.equal(unauthorized.templateId, "jewellery-maison");
  assert.equal(unauthorized.templateType, "reusable");
  assert.equal(unauthorized.fallbackApplied, true);
  assert.equal(unauthorized.overrideBindings.Hero, undefined);

  // Server validation rejects unauthorized private assignments
  const validation = validateTenantTemplateAssignment(
    {
      tenantId: "attacker-store",
      industryType: "jewellery",
      packageType: "business",
      entitledFeatures: premiumFeatures,
      templateId: "shine-bridal-jewellery",
      overrideBindings: { Hero: "royal-gold-hero" },
    },
    { templates: customTemplates, overrides: customOverrides }
  );
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.length >= 2);

  // Static fallback preserves existing Demo Mode resolution cleanly
  const demoStatic = buildStaticFallbackStorefront("demo");
  assert.ok(demoStatic.resolvedTemplate);
  assert.equal(demoStatic.resolvedTemplate.templateType, "reusable");
});
