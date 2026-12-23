import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { eq } from "drizzle-orm";
import {
  CANONICAL_PACKAGE_LABELS,
  CANONICAL_PACKAGE_META,
  CANONICAL_PACKAGE_ORDER,
  getCanonicalPackageLabel,
  isCanonicalPackageId,
} from "../../shared/contracts/packages.ts";
import { PACKAGES_CONFIG, PACKAGE_ORDER } from "../../backend/src/config/packages.config.ts";
import { packages } from "../../backend/src/database/schema.ts";
import {
  callStorefrontWorker,
  loginStoreOwner,
  setupEntitlementsTestContext,
} from "./fixtures.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

test("ENT-LBL-001: Canonical package IDs, labels, order, and helper match specification", () => {
  assert.deepEqual([...CANONICAL_PACKAGE_ORDER], ["starter", "business", "premium"]);
  assert.deepEqual(CANONICAL_PACKAGE_LABELS, {
    starter: "Starter",
    business: "Business",
    premium: "Premium",
  });
  assert.equal(CANONICAL_PACKAGE_META.starter.badge, "Small Businesses");
  assert.equal(CANONICAL_PACKAGE_META.business.badge, "Recommended");
  assert.equal(CANONICAL_PACKAGE_META.premium.badge, "Full Commerce Suite");

  assert.equal(isCanonicalPackageId("starter"), true);
  assert.equal(isCanonicalPackageId("business"), true);
  assert.equal(isCanonicalPackageId("premium"), true);
  assert.equal(isCanonicalPackageId("basic"), false);
  assert.equal(isCanonicalPackageId("advanced"), false);

  assert.equal(getCanonicalPackageLabel("starter"), "Starter");
  assert.equal(getCanonicalPackageLabel("business"), "Business");
  assert.equal(getCanonicalPackageLabel("premium"), "Premium");
  assert.equal(getCanonicalPackageLabel("unknown_tier", "Custom Plan"), "Custom Plan");
  assert.equal(getCanonicalPackageLabel(null), "Starter");
});

test("ENT-LBL-002: Backend and all frontend packages.config.ts keep aligned labels, prices, and preview CTAs", () => {
  assert.deepEqual([...PACKAGE_ORDER], ["starter", "business", "premium"]);
  assert.equal(PACKAGES_CONFIG.starter.name, "Starter");
  assert.equal(PACKAGES_CONFIG.starter.ctaPreviewLabel, "Preview Starter");
  assert.equal(PACKAGES_CONFIG.starter.pricing.oneTimePrice, 2999);
  assert.equal(PACKAGES_CONFIG.starter.pricing.monthlyMaintenance, 200);

  assert.equal(PACKAGES_CONFIG.business.name, "Business");
  assert.equal(PACKAGES_CONFIG.business.ctaPreviewLabel, "Preview Business");
  assert.equal(PACKAGES_CONFIG.business.pricing.oneTimePrice, 5999);
  assert.equal(PACKAGES_CONFIG.business.pricing.monthlyMaintenance, 400);
  assert.equal(
    PACKAGES_CONFIG.business.highlights.includes("All Starter package features"),
    true
  );

  assert.equal(PACKAGES_CONFIG.premium.name, "Premium");
  assert.equal(PACKAGES_CONFIG.premium.ctaPreviewLabel, "Preview Premium");
  assert.equal(PACKAGES_CONFIG.premium.pricing.oneTimePrice, 9999);
  assert.equal(PACKAGES_CONFIG.premium.pricing.monthlyMaintenance, 600);
  assert.equal(
    PACKAGES_CONFIG.premium.highlights.includes("All Business package features"),
    true
  );

  const backendSource = fs.readFileSync(
    path.join(REPO_ROOT, "backend/src/config/packages.config.ts"),
    "utf8"
  );
  assert.match(
    backendSource,
    /@shared\/contracts\/packages/,
    "backend/src/config/packages.config.ts should reuse canonical package mapping"
  );

  const configPaths = [
    "backend/src/config/packages.config.ts",
    "clients/demo-jewellery/src/config/packages.config.ts",
    "clients/designer-dresses/src/config/packages.config.ts",
    "webbharari-website/src/config/packages.config.ts",
  ];
  for (const rel of configPaths) {
    const source = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
    assert.match(source, /@shared\/contracts\/packages/, `${rel} should reference canonical package contract`);
    for (const stale of [
      "Preview Basic",
      "Preview Advanced",
      "All Basic package features",
      "All Premium package features",
    ]) {
      assert.equal(source.includes(stale), false, `${rel} still contains stale label: ${stale}`);
    }
    assert.equal(source.includes('ctaPreviewLabel: "Preview Starter"'), true);
    assert.equal(source.includes('ctaPreviewLabel: "Preview Business"'), true);
    assert.equal(source.includes('ctaPreviewLabel: "Preview Premium"'), true);
  }
});

test("ENT-LBL-003: Store Admin, Super Admin, and Feature Management Matrix reuse canonical package labels without stale keys", () => {
  const storeAdminTypes = fs.readFileSync(
    path.join(REPO_ROOT, "store-admin/src/components/dashboard/types.ts"),
    "utf8"
  );
  assert.match(storeAdminTypes, /@shared\/contracts\/packages/);
  assert.match(storeAdminTypes, /PACKAGE_LABELS.*= CANONICAL_PACKAGE_LABELS/);
  assert.match(storeAdminTypes, /getPackageLabel = getCanonicalPackageLabel/);

  const superAdminApp = fs.readFileSync(
    path.join(REPO_ROOT, "super-admin/src/components/SuperAdminApp.tsx"),
    "utf8"
  );
  assert.match(superAdminApp, /@shared\/contracts\/packages/);
  assert.match(superAdminApp, /formatPackageDisplayName = getCanonicalPackageLabel/);
  assert.equal(superAdminApp.includes('<option value="starter">Starter</option>'), true);
  assert.equal(superAdminApp.includes('<option value="business">Business</option>'), true);
  assert.equal(superAdminApp.includes('<option value="premium">Premium</option>'), true);

  const clientDetails = fs.readFileSync(
    path.join(REPO_ROOT, "super-admin/src/components/ClientDetailsView.tsx"),
    "utf8"
  );
  assert.match(clientDetails, /@shared\/contracts\/packages/);
  assert.match(clientDetails, /PACKAGE_LABELS.*= CANONICAL_PACKAGE_LABELS/);

  const matrix = fs.readFileSync(
    path.join(REPO_ROOT, "super-admin/src/components/FeatureManagementMatrix.tsx"),
    "utf8"
  );
  assert.match(matrix, /@shared\/contracts\/packages/);
  assert.match(matrix, /starter:\s*\{\s*label:\s*CANONICAL_PACKAGE_META\.starter\.name/);
  assert.match(matrix, /business:\s*\{\s*label:\s*CANONICAL_PACKAGE_META\.business\.name/);
  assert.match(matrix, /premium:\s*\{\s*label:\s*CANONICAL_PACKAGE_META\.premium\.name/);
  assert.equal(/^\s*basic:\s*\{/m.test(matrix), false);
  assert.equal(/^\s*advanced:\s*\{/m.test(matrix), false);
});

test("ENT-LBL-004: Store Admin context API returns aligned package IDs, names, quotas, and paymentGateway entitlements", async () => {
  const ctx = await setupEntitlementsTestContext();
  try {
    const dbPkgs = await ctx.db.select().from(packages);
    const byId = new Map(dbPkgs.map((p) => [p.id, p]));
    assert.equal(byId.get("starter")?.name, "Starter");
    assert.equal(byId.get("business")?.name, "Business");
    assert.equal(byId.get("premium")?.name, "Premium");
    assert.equal(byId.get("basic"), undefined);
    assert.equal(byId.get("advanced"), undefined);

    const cases = [
      {
        email: "starter@test.example",
        packageId: "starter",
        packageName: "Starter",
        maxProducts: 50,
        maxStaffUsers: 1,
        storageLimitMb: 500,
        hasPaymentGateway: false,
      },
      {
        email: "business@test.example",
        packageId: "business",
        packageName: "Business",
        maxProducts: 250,
        maxStaffUsers: 2,
        storageLimitMb: 2048,
        hasPaymentGateway: false,
      },
      {
        email: "premium@test.example",
        packageId: "premium",
        packageName: "Premium",
        maxProducts: 1000,
        maxStaffUsers: 10,
        storageLimitMb: 5120,
        hasPaymentGateway: true,
      },
    ] as const;

    for (const c of cases) {
      const [row] = await ctx.db.select().from(packages).where(eq(packages.id, c.packageId));
      assert.equal(row.maxProducts, c.maxProducts);
      assert.equal(row.maxStaffUsers, c.maxStaffUsers);
      assert.equal(row.storageLimitMb, c.storageLimitMb);

      const { res: loginRes, cookies } = await loginStoreOwner(ctx.env, c.email);
      assert.equal(loginRes.status, 200);
      const ctxRes = await callStorefrontWorker(ctx.env, "/api/store-admin/context", {
        method: "GET",
        host: "store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
      });
      assert.equal(ctxRes.status, 200);
      const body = (await ctxRes.json()) as {
        tenant: { packageId: string };
        usage?: { packageName?: string };
        enabledFeatures: string[];
      };
      assert.equal(body.tenant.packageId, c.packageId);
      assert.equal(body.usage?.packageName, c.packageName);
      assert.equal(body.enabledFeatures.includes("paymentGateway"), c.hasPaymentGateway);
    }
  } finally {
    ctx.close();
  }
});
