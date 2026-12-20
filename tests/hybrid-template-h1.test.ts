import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import test from "node:test";
import { createDb } from "../backend/src/database/index.ts";
import * as schema from "../backend/src/database/schema.ts";
import { createTenantDb, getPackageEntitlements } from "../backend/src/database/tenant.ts";
import { getPackageFeatures } from "../backend/src/config/features.config.ts";
import type { OverrideMetadataEntry, TemplateMetadataEntry } from "../backend/src/config/contracts.ts";
import {
  applyBusinessModeToEntitlements,
  deriveBusinessModeFromEntitlements,
  resolveTenantTemplateSelection,
  TEMPLATE_METADATA_REGISTRY,
  validateTenantTemplateAssignment,
} from "../backend/src/config/metadata.ts";
import { resolveTemplateHomeComponent } from "../webbharari-website/src/lib/templates/component-registry.tsx";
import { BasicHomepage } from "../webbharari-website/src/components/shared/basic/BasicHomepage.tsx";
import { PremiumHomepageV110 } from "../webbharari-website/src/components/fashion/templates/couture/PremiumHomepageV110.tsx";
import { JewelleryHomepage } from "../webbharari-website/src/components/jewellery/templates/maison/JewelleryHomepage.tsx";
import { JewelleryHomepageV2 } from "../webbharari-website/src/components/jewellery/templates/maison/v2/JewelleryHomepageV2.tsx";
import { buildStaticFallbackStorefront } from "../webbharari-website/src/lib/storefront/tenant-data.ts";

function createTestD1Db() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");
  const migrationsDir = path.resolve(process.cwd(), "backend/migrations");
  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of sqlFiles) {
    const sqlText = fs
      .readFileSync(path.join(migrationsDir, file), "utf8")
      .replace(/--> statement-breakpoint/g, "");
    sqlite.exec(sqlText);
  }

  const d1 = {
    prepare(query: string) {
      const stmt = sqlite.prepare(query);
      const make = (params: SQLInputValue[] = []) => ({
        bind(...vals: unknown[]) {
          return make(
            vals.map((v) =>
              v === undefined || v === null
                ? null
                : typeof v === "boolean"
                  ? v
                    ? 1
                    : 0
                  : (v as SQLInputValue)
            )
          );
        },
        async raw() {
          stmt.setReturnArrays(true);
          try {
            return stmt.all(...params);
          } finally {
            stmt.setReturnArrays(false);
          }
        },
        async all() {
          return { success: true, results: stmt.all(...params), meta: {} };
        },
        async run() {
          const info = stmt.run(...params);
          return {
            success: true,
            results: [],
            meta: { changes: Number(info.changes ?? 0) },
          };
        },
      });
      return make();
    },
  } as unknown as D1Database;

  return createDb(d1);
}

test("Phase H1 derives existing BusinessMode without breaking Premium/Advanced cart and enforces explicit restrictions", () => {
  const basicFeatures = getPackageFeatures("basic");
  const premiumFeatures = getPackageFeatures("premium");
  const advancedFeatures = getPackageFeatures("advanced");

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
  const premiumFeatures = getPackageFeatures("premium");

  const resolvedBasic = resolveTenantTemplateSelection({
    tenantId: "t_basic",
    industryType: "clothing",
    packageType: "basic",
    entitledFeatures: getPackageFeatures("basic"),
    designVariant: "basic",
  });
  assert.equal(resolvedBasic.templateId, "basic-essential");
  assert.equal(resolvedBasic.designVariant, "basic");
  assert.equal(resolvedBasic.businessMode, "catalogue_whatsapp");
  assert.equal(resolvedBasic.businessModeSource, "derived_from_entitlements");
  assert.equal(resolveTemplateHomeComponent(resolvedBasic, "basic"), BasicHomepage);

  const resolvedFashionPinned = resolveTenantTemplateSelection({
    tenantId: "t_fashion",
    industryType: "clothing",
    packageType: "premium",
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
    packageType: "premium",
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
    packageType: "premium",
    entitledFeatures: premiumFeatures,
    templateId: "jewellery-maison",
    templateVersion: "1.0.0",
  });
  assert.equal(resolveTemplateHomeComponent(resolvedJewelleryPinnedV1, "jewellery"), JewelleryHomepage);

  // Unknown version falls back safely to template's defaultVersion cleanly
  const unknownVersion = resolveTenantTemplateSelection({
    tenantId: "t_fashion",
    industryType: "clothing",
    packageType: "premium",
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
      minPackage: "basic",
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

  const premiumFeatures = getPackageFeatures("premium");

  // Authorized owner succeeds
  const authorized = resolveTenantTemplateSelection(
    {
      tenantId: "shine-bridal-jewellery",
      industryType: "jewellery",
      packageType: "basic",
      entitledFeatures: getPackageFeatures("basic"),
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
      packageType: "premium",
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
      packageType: "premium",
      entitledFeatures: premiumFeatures,
      templateId: "shine-bridal-jewellery",
      overrideBindings: { Hero: "royal-gold-hero" },
    },
    { templates: customTemplates, overrides: customOverrides }
  );
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.length >= 2);
});

test("Phase H1 D1 storefront loader integrates template metadata and businessMode restrictions without extra columns", async () => {
  const db = createTestD1Db();
  const tenantId = "ten_h1_jewel";
  await db.insert(schema.tenants).values({
    id: tenantId,
    slug: "h1-jewel",
    businessName: "H1 Fine Jewellers",
    industryType: "jewellery",
    packageId: "premium",
    status: "active",
  });
  await db.insert(schema.tenantSettings).values({
    id: "tset_h1_jewel",
    tenantId,
    brandJson: JSON.stringify({ businessName: "H1 Fine Jewellers" }),
    contactJson: JSON.stringify({}),
    homepageJson: JSON.stringify({
      designVariant: "jewellery",
      templateId: "jewellery-maison",
      templateVersion: "1.0.0",
      businessMode: "catalogue_whatsapp",
      defaultLocale: "mr",
      supportedLocales: ["en", "mr"],
    }),
    seoJson: JSON.stringify({}),
    policiesJson: JSON.stringify({}),
  });

  const tenantDb = createTenantDb(db, tenantId);
  const tenantRow = await tenantDb.getTenantProfile();
  const settingsRow = await tenantDb.getSettings();
  assert.ok(tenantRow && settingsRow);
  const baseEntitlements = await getPackageEntitlements(db, "premium");
  const resolvedTemplate = resolveTenantTemplateSelection({
    tenantId: tenantRow.id,
    industryType: "jewellery",
    packageType: "premium",
    entitledFeatures: baseEntitlements,
    templateId: tenantRow.templateId,
    templateVersion: tenantRow.templateVersion,
    themeId: tenantRow.themeId,
    businessMode: tenantRow.businessMode,
    defaultLocale: tenantRow.defaultLocale,
    supportedLocales: JSON.parse(tenantRow.supportedLocalesJson || '["en"]'),
    overrideBindings: JSON.parse(settingsRow.overrideBindingsJson || "{}"),
  });
  const enabledFeatures = applyBusinessModeToEntitlements(
    baseEntitlements,
    resolvedTemplate.businessMode
  );
  const payload = {
    designVariant: resolvedTemplate.designVariant,
    resolvedTemplate,
    enabledFeatures,
  };
  assert.equal(payload.designVariant, "jewellery");
  assert.equal(payload.resolvedTemplate?.templateId, "jewellery-maison");
  assert.equal(payload.resolvedTemplate?.businessMode, "catalogue_whatsapp");
  assert.equal(payload.resolvedTemplate?.defaultLocale, "mr");
  // Server-side restriction verified: Premium package narrowed to exclude shoppingCart in catalogue_whatsapp mode
  assert.equal(payload.enabledFeatures.includes("shoppingCart"), false);
  assert.equal(payload.enabledFeatures.includes("whatsappOrdering"), true);

  // Serialization boundary check: entire payload cleanly round-trips through JSON
  const roundTripped = JSON.parse(JSON.stringify(payload));
  assert.equal(roundTripped.resolvedTemplate.templateId, "jewellery-maison");

  // Static fallback preserves existing Demo Mode resolution cleanly
  const demoStatic = buildStaticFallbackStorefront("demo");
  assert.ok(demoStatic.resolvedTemplate);
  assert.equal(demoStatic.resolvedTemplate.templateType, "reusable");
});
