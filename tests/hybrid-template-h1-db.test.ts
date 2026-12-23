import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import test from "node:test";
import { createDb } from "../backend/src/database/index.ts";
import * as schema from "../backend/src/database/schema.ts";
import { createTenantDb, getPackageEntitlements } from "../backend/src/database/tenant.ts";
import {
  applyBusinessModeToEntitlements,
  resolveTenantTemplateSelection,
} from "../webbharari-website/src/lib/templates/metadata.ts";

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
          return { results: stmt.all(...params) };
        },
        async first() {
          return stmt.get(...params) ?? null;
        },
        async run() {
          return { meta: stmt.run(...params) };
        },
      });
      return make();
    },
  } as unknown as D1Database;

  return createDb(d1);
}

test("Phase H1 D1 storefront loader integrates template metadata and businessMode restrictions without extra columns", async () => {
  const db = createTestD1Db();
  const tenantId = "ten_h1_jewel";
  await db.insert(schema.tenants).values({
    id: tenantId,
    slug: "h1-jewel",
    businessName: "H1 Fine Jewellers",
    industryType: "jewellery",
    packageId: "business",
    status: "active",
    businessMode: "catalogue_whatsapp",
    defaultLocale: "mr",
    supportedLocalesJson: JSON.stringify(["en", "mr"]),
    templateId: "jewellery-maison",
    templateVersion: "1.0.0",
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
  const baseEntitlements = Array.from(await getPackageEntitlements(db, "business"));
  const resolvedTemplate = resolveTenantTemplateSelection({
    tenantId: tenantRow.id,
    industryType: "jewellery",
    packageType: "business",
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
  assert.equal(payload.enabledFeatures.includes("shoppingCart"), false);
  assert.equal(payload.enabledFeatures.includes("whatsappOrdering"), true);

  const roundTripped = JSON.parse(JSON.stringify(payload));
  assert.equal(roundTripped.resolvedTemplate.templateId, "jewellery-maison");
});
