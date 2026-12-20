import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import test from "node:test";
import { createDb } from "../backend/src/database/index.ts";
import { domains, memberships, sessions, tenants, users } from "../backend/src/database/schema.ts";
import { generateSecureToken, hashPassword, sha256Base64Url } from "../backend/src/auth/crypto.ts";
import {
  assignTenantTemplateConfiguration,
  createSuperAdminChangeRequest,
  createSuperAdminDeploymentBatch,
  createTenantRequirementRevision,
  getSuperAdminClientWorkspace,
  listPrivateTenantDocuments,
  listSuperAdminChangeRequests,
  listSuperAdminDeploymentBatches,
  listSuperAdminTemplates,
  listTenantRequirementRevisions,
} from "../backend/src/services/super-admin/hybrid-lifecycle.ts";

function setupH4TestDb() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");
  const migrationsDir = path.resolve(process.cwd(), "backend/migrations");
  for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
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

test("Phase H4 Super Admin lifecycle UI & API handlers: template library, workspace isolation, CR/deployment listings & ownership enforcement", async () => {
  const db = setupH4TestDb();
  const pwHash = await hashPassword("SuperSecret!99");
  const expiresAt = new Date(Date.now() + 3600_000).toISOString();

  await db.insert(users).values([
    {
      id: "u_super",
      email: "super@platform.example",
      passwordHash: pwHash,
      fullName: "Platform Super Admin",
      isPlatformAdmin: true,
      mfaEnabled: true,
      status: "active",
    },
    {
      id: "u_store",
      email: "owner@store-a.example",
      passwordHash: pwHash,
      fullName: "Store A Owner",
      isPlatformAdmin: false,
      mfaEnabled: false,
      status: "active",
    },
  ]);

  await db.insert(tenants).values([
    {
      id: "ten_alpha",
      slug: "alpha-couture",
      businessName: "Alpha Couture",
      industryType: "clothing",
      packageId: "premium",
      status: "active",
    },
    {
      id: "ten_beta",
      slug: "beta-jewels",
      businessName: "Beta Jewels",
      industryType: "jewellery",
      packageId: "advanced",
      status: "active",
    },
  ]);

  await db.insert(domains).values({
    id: "dom_alpha",
    tenantId: "ten_alpha",
    hostname: "alpha.example",
    domainType: "custom_domain",
    isPrimary: true,
    verificationStatus: "verified",
    sslStatus: "active",
  });

  await db.insert(memberships).values({
    id: "mem_alpha",
    userId: "u_store",
    tenantId: "ten_alpha",
    roleId: "store_owner",
    status: "active",
  });

  const superToken = generateSecureToken(24);
  const superCsrf = generateSecureToken(16);
  const storeToken = generateSecureToken(24);
  const storeCsrf = generateSecureToken(16);

  await db.insert(sessions).values([
    {
      id: "ses_super",
      userId: "u_super",
      tokenHash: await sha256Base64Url(superToken),
      host: "localhost",
      hostKind: "platform_admin",
      csrfTokenHash: await sha256Base64Url(superCsrf),
      mfaVerified: true,
      expiresAt,
    },
    {
      id: "ses_store",
      userId: "u_store",
      tokenHash: await sha256Base64Url(storeToken),
      host: "alpha.example",
      hostKind: "tenant_custom_domain",
      activeTenantId: "ten_alpha",
      csrfTokenHash: await sha256Base64Url(storeCsrf),
      mfaVerified: false,
      expiresAt,
    },
  ]);

  const superGuard = {
    db,
    requestUrl: "https://localhost/api/super-admin/templates",
    hostHeader: "localhost",
    headers: new Headers({
      cookie: `__Host-ddo_session=${superToken}`,
      "x-csrf-token": superCsrf,
      origin: "https://localhost",
    }),
    method: "POST",
    resolveTenantByHost: async () => ({ status: "unknown" as const }),
  };

  const storeGuard = {
    db,
    requestUrl: "https://alpha.example/api/super-admin/templates",
    hostHeader: "alpha.example",
    headers: new Headers({
      cookie: `__Host-ddo_session=${storeToken}`,
      "x-csrf-token": storeCsrf,
      origin: "https://alpha.example",
    }),
    method: "POST",
    resolveTenantByHost: async (h: string) =>
      h === "alpha.example"
        ? {
            status: "verified_active" as const,
            tenant: { tenantId: "ten_alpha", tenantSlug: "alpha-couture", packageId: "premium" as const, hostname: "alpha.example" },
          }
        : { status: "unknown" as const },
  };

  // 1. Non-Super-Admin must be blocked from all H4 Super Admin lifecycle handlers
  assert.equal((await listSuperAdminTemplates(storeGuard)).status, 403);
  assert.equal((await getSuperAdminClientWorkspace(storeGuard, "ten_alpha")).status, 403);
  assert.equal((await listSuperAdminChangeRequests(storeGuard, {})).status, 403);
  assert.equal((await listSuperAdminDeploymentBatches(storeGuard)).status, 403);
  assert.equal((await listPrivateTenantDocuments(storeGuard, "ten_alpha")).status, 403);

  // 2. Super Admin Template Library returns serializable metadata & theme catalog (no functions/components)
  const tplListRes = await listSuperAdminTemplates(superGuard);
  assert.equal(tplListRes.status, 200);
  const templates = tplListRes.body.templates as Array<{
    templateId: string;
    versions: Record<string, { version: string }>;
  }>;
  const overrides = tplListRes.body.overrides as Array<{ overrideKey: string }>;
  const fashionTpl = templates.find((t) => t.templateId === "fashion-couture");
  assert.ok(fashionTpl);
  assert.ok(fashionTpl.versions["1.0.0"]);
  assert.ok(fashionTpl.versions["1.1.0"]);
  assert.ok(templates.some((t) => t.templateId === "jewellery-maison"));
  assert.ok(overrides.some((o) => o.overrideKey === "fashion-minimal-header"));
  assert.equal(typeof JSON.stringify(tplListRes.body), "string");

  // 3. Reject assigning private custom template to an unauthorized tenant
  const unauthorizedCustom = await assignTenantTemplateConfiguration(superGuard, "ten_alpha", {
    templateId: "shine-bridal-jewellery",
    templateVersion: "1.0.0",
  });
  assert.equal(unauthorizedCustom.status, 403);

  // 4. Valid template + override + businessMode + locale assignment persists to workspace
  const assignAlpha = await assignTenantTemplateConfiguration(superGuard, "ten_alpha", {
    templateId: "fashion-couture",
    templateVersion: "1.1.0",
    themeId: "burgundy-gold",
    businessMode: "catalogue_whatsapp",
    defaultLocale: "en",
    supportedLocales: ["en"],
    devStatus: "in_build",
    overrideBindings: { Header: "fashion-minimal-header" },
  });
  assert.equal(assignAlpha.status, 200);

  const reqAlpha = await createTenantRequirementRevision(superGuard, "ten_alpha", {
    title: "Initial Alpha Couture Brief",
    requirementsSummary: "Build luxury bridal & designer ethnic boutique storefront.",
    approvalStatus: "approved",
  });
  assert.equal(reqAlpha.status, 201);

  const reqListAlpha = await listTenantRequirementRevisions(superGuard, "ten_alpha");
  assert.equal(reqListAlpha.status, 200);
  assert.equal((reqListAlpha.body.revisions as unknown[]).length, 1);

  const crAlpha = await createSuperAdminChangeRequest(superGuard, {
    tenantId: "ten_alpha",
    title: "Switch homepage header to minimal couture variant",
    description: "Assign reusable minimal header override for boutique showcase.",
    classification: "component_override",
    estimatedCostMinor: 250000,
  });
  assert.equal(crAlpha.status, 201);

  const crBeta = await createSuperAdminChangeRequest(superGuard, {
    tenantId: "ten_beta",
    title: "Configure gold showcase collection layout",
    description: "Update jewellery showcase layout section.",
    classification: "layout_config",
  });
  assert.equal(crBeta.status, 201);

  // Filter change requests strictly by tenantId without cross-tenant contamination
  const filteredAlphaCrs = await listSuperAdminChangeRequests(superGuard, { tenantId: "ten_alpha" });
  assert.equal(filteredAlphaCrs.status, 200);
  const filteredList = filteredAlphaCrs.body.changeRequests as Array<{ tenantId: string }>;
  assert.equal(filteredList.length, 1);
  assert.equal(filteredList[0]?.tenantId, "ten_alpha");

  const batch = await createSuperAdminDeploymentBatch(superGuard, {
    environment: "staging",
    deploymentRef: "cf-workers-staging-h4-001",
    gitCommitSha: "deadbeef1234",
    changeRequestIds: [String(crAlpha.body.id)],
  });
  assert.equal(batch.status, 201);

  const batches = await listSuperAdminDeploymentBatches(superGuard);
  assert.equal(batches.status, 200);
  assert.equal((batches.body.batches as unknown[]).length, 1);

  const wsAlpha = await getSuperAdminClientWorkspace(superGuard, "ten_alpha");
  assert.equal(wsAlpha.status, 200);
  assert.equal((wsAlpha.body.tenant as { templateId: string }).templateId, "fashion-couture");
  assert.equal((wsAlpha.body.tenant as { templateVersion: string }).templateVersion, "1.1.0");
  assert.equal((wsAlpha.body.tenant as { businessMode: string }).businessMode, "catalogue_whatsapp");

  // 5. Verify SuperAdminApp wires all H4 panels & API routes expose expected handlers
  const superAdminAppSource = fs.readFileSync(
    path.resolve(process.cwd(), "components/shared/super-admin/SuperAdminApp.tsx"),
    "utf8"
  );
  assert.ok(superAdminAppSource.includes("TemplateLibraryPanel"));
  assert.ok(superAdminAppSource.includes("ChangeRequestsPanel"));
  assert.ok(superAdminAppSource.includes("DeploymentsPanel"));
  assert.ok(superAdminAppSource.includes("ClientWorkspaceView"));
  assert.ok(superAdminAppSource.includes("Open Workspace"));

  const h4RoutePaths = [
    "app/api/super-admin/templates/route.ts",
    "app/api/super-admin/tenants/[id]/workspace/route.ts",
    "app/api/super-admin/tenants/[id]/template/route.ts",
    "app/api/super-admin/tenants/[id]/requirements/route.ts",
    "app/api/super-admin/tenants/[id]/documents/route.ts",
    "app/api/super-admin/tenants/[id]/documents/[docId]/route.ts",
    "app/api/super-admin/change-requests/route.ts",
    "app/api/super-admin/change-requests/[id]/route.ts",
    "app/api/super-admin/change-requests/[id]/commits/route.ts",
    "app/api/super-admin/deployments/route.ts",
  ];
  for (const relPath of h4RoutePaths) {
    assert.ok(fs.existsSync(path.resolve(process.cwd(), relPath)), `Missing H4 route: ${relPath}`);
  }
});
