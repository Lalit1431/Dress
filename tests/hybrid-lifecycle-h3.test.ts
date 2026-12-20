import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import test from "node:test";
import { createDb } from "../backend/src/database/index.ts";
import {
  domains,
  memberships,
  sessions,
  tenants,
  users,
} from "../backend/src/database/schema.ts";
import { createTenantDb } from "../backend/src/database/tenant.ts";
import { generateSecureToken, hashPassword, sha256Base64Url } from "../backend/src/auth/crypto.ts";
import {
  readPublicStorefrontMediaObject,
  readTenantScopedMediaObject,
} from "../backend/src/services/media/r2.ts";
import { getPackageFeatures } from "../backend/src/config/features.config.ts";
import {
  applyBusinessModeToEntitlements,
  resolveTenantTemplateSelection,
} from "../backend/src/config/metadata.ts";
import { assertPackageFeature } from "../backend/src/services/store-admin/service.ts";
import {
  assignTenantTemplateConfiguration,
  attachChangeRequestCommit,
  createSuperAdminChangeRequest,
  createSuperAdminDeploymentBatch,
  createTenantRequirementRevision,
  downloadPrivateTenantDocument,
  getSuperAdminChangeRequestDetail,
  getSuperAdminClientWorkspace,
  updateSuperAdminChangeRequest,
  uploadPrivateTenantDocument,
} from "../backend/src/services/super-admin/hybrid-lifecycle.ts";

function setupH3TestEnv() {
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

  const store = new Map<string, { body: Uint8Array; httpMetadata?: Record<string, string> }>();
  const mockBucket = {
    async put(key: string, value: Uint8Array, opts?: { httpMetadata?: Record<string, string> }) {
      store.set(key, { body: value, httpMetadata: opts?.httpMetadata });
    },
    async get(key: string) {
      const entry = store.get(key);
      if (!entry) return null;
      return {
        body: new Blob([entry.body as BlobPart]).stream(),
        arrayBuffer: async () => entry.body.buffer.slice(entry.body.byteOffset, entry.body.byteOffset + entry.body.byteLength),
        httpMetadata: entry.httpMetadata ?? {},
      };
    },
    async delete(key: string) {
      store.delete(key);
    },
  } as unknown as R2Bucket;

  return { db: createDb(d1), bucket: mockBucket };
}

test("Phase H3 lifecycle: requirement revisions, CR workflow, traceability, private R2 isolation & server businessMode gates", async () => {
  const { db, bucket } = setupH3TestEnv();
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
      id: "ten_a",
      slug: "store-a",
      businessName: "Store A Jewels",
      industryType: "jewellery",
      packageId: "premium",
      status: "active",
    },
    {
      id: "ten_b",
      slug: "store-b",
      businessName: "Store B Silks",
      industryType: "clothing",
      packageId: "basic",
      status: "active",
    },
  ]);

  await db.insert(domains).values({
    id: "dom_a",
    tenantId: "ten_a",
    hostname: "store-a.example",
    domainType: "custom_domain",
    isPrimary: true,
    verificationStatus: "verified",
    sslStatus: "active",
  });

  await db.insert(memberships).values({
    id: "mem_a",
    userId: "u_store",
    tenantId: "ten_a",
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
      host: "store-a.example",
      hostKind: "tenant_custom_domain",
      activeTenantId: "ten_a",
      csrfTokenHash: await sha256Base64Url(storeCsrf),
      mfaVerified: false,
      expiresAt,
    },
  ]);

  const superGuard = {
    db,
    requestUrl: "https://localhost/api/super-admin/tenants",
    hostHeader: "localhost",
    headers: new Headers({
      cookie: `__Host-ddo_session=${superToken}`,
      origin: "https://localhost",
      "x-csrf-token": superCsrf,
    }),
    method: "POST",
    resolveTenantByHost: async () => ({ status: "unknown" as const }),
  };

  const storeGuard = {
    db,
    requestUrl: "https://store-a.example/api/store-admin/customization",
    hostHeader: "store-a.example",
    headers: new Headers({
      cookie: `__Host-ddo_session=${storeToken}`,
      origin: "https://store-a.example",
      "x-csrf-token": storeCsrf,
    }),
    method: "POST",
    resolveTenantByHost: async (h: string) =>
      h === "store-a.example"
        ? {
            status: "verified_active" as const,
            tenant: { tenantId: "ten_a", tenantSlug: "store-a", packageId: "premium" as const, hostname: "store-a.example" },
          }
        : { status: "unknown" as const },
  };

  // 1. Store owner blocked from Super Admin operations
  const nonAdminTemplate = await assignTenantTemplateConfiguration(storeGuard, "ten_a", {
    templateId: "jewellery-maison",
  });
  assert.equal(nonAdminTemplate.status, 403);

  // 2. Super Admin assigns template + theme + businessMode + locales + overrides
  const assignRes = await assignTenantTemplateConfiguration(superGuard, "ten_a", {
    templateId: "jewellery-maison",
    templateVersion: "1.0.0",
    themeId: "jewellery-ivory-emerald-gold",
    businessMode: "catalogue_whatsapp",
    defaultLocale: "mr",
    supportedLocales: ["en", "mr"],
    overrideBindings: { Hero: "jewellery-vault-hero" },
  });
  assert.equal(assignRes.status, 200);

  // Server operation boundary enforces businessMode: shoppingCart is restricted despite Premium package
  const cartCheck = await assertPackageFeature(storeGuard, "premium", "shoppingCart", {
    id: "ten_a",
    businessMode: "catalogue_whatsapp",
  });
  assert.equal(cartCheck.ok, false);

  // 3. Append-only requirement history: original preserved cleanly
  const rev1 = await createTenantRequirementRevision(superGuard, "ten_a", {
    title: "Initial Discovery Brief",
    requirementsSummary: "Store A wants bridal catalogue in English and Marathi with WhatsApp enquiries.",
    approvalStatus: "approved",
    approvalRef: "WA-APPROVAL-001",
    internalNotes: "CONFIDENTIAL-MARGIN-NOTE",
  });
  assert.equal(rev1.status, 201);
  const rev1Obj = rev1.body.revision as { id: string; revisionNumber: number; isOriginal: boolean };
  assert.equal(rev1Obj.revisionNumber, 1);
  assert.equal(rev1Obj.isOriginal, true);

  const rev2 = await createTenantRequirementRevision(superGuard, "ten_a", {
    title: "Updated Bridal Section Scope",
    requirementsSummary: "Add custom vault hero slot override and Marathi translations.",
    approvalStatus: "approved",
    approvalRef: "WA-APPROVAL-002",
  });
  assert.equal(rev2.status, 201);
  assert.equal((rev2.body.revision as { revisionNumber: number }).revisionNumber, 2);

  // 4. Change Request workflow, cross-tenant rejection, commit + batch deployment evidence gates
  const crossTenantCr = await createSuperAdminChangeRequest(superGuard, {
    tenantId: "ten_b",
    requirementRevisionId: rev1Obj.id, // Owned by ten_a! Must reject!
    title: "Attempt cross-tenant link",
    description: "Should fail because rev1 belongs to ten_a.",
    classification: "content_update",
  });
  assert.equal(crossTenantCr.status, 403);

  const crA = await createSuperAdminChangeRequest(superGuard, {
    tenantId: "ten_a",
    requirementRevisionId: rev1Obj.id,
    crCode: "CR-STA-001",
    title: "Activate Jewellery Vault Hero Override",
    description: "Bind approved jewellery-vault-hero slot for bridal vault launch.",
    source: "whatsapp",
    priority: "high",
    classification: "component_override",
    estimatedMinutes: 90,
    estimatedCostMinor: 250000, // ₹2,500.00 in paise
  });
  assert.equal(crA.status, 201);
  const crAId = String(crA.body.id);

  const crB = await createSuperAdminChangeRequest(superGuard, {
    tenantId: "ten_b",
    crCode: "CR-STB-001",
    title: "Basic Homepage Banner Copy Tweaks",
    description: "Update Store B saree promotional headline.",
    classification: "content_update",
  });
  assert.equal(crB.status, 201);
  const crBId = String(crB.body.id);

  // Blocked from marking deployed without commit/deployment evidence or confirmation
  const prematureDeploy = await updateSuperAdminChangeRequest(superGuard, crAId, {
    status: "deployed",
  });
  assert.equal(prematureDeploy.status, 400);

  // Attach Git commit + shared deployment batch shipping both ten_a and ten_b CRs
  const commitRes = await attachChangeRequestCommit(superGuard, crAId, {
    commitSha: "a1b2c3d4e5f607",
    commitMessage: "feat(store-a): wire vault hero override [CR-STA-001]",
  });
  assert.equal(commitRes.status, 201);

  const batchRes = await createSuperAdminDeploymentBatch(superGuard, {
    environment: "staging",
    deploymentRef: "cf-workers-build-20261217",
    gitCommitSha: "a1b2c3d4e5f607",
    changeRequestIds: [crAId, crBId],
  });
  assert.equal(batchRes.status, 201);
  assert.equal(batchRes.body.linkedCount, 2);

  // Now marking deployed with explicit confirmation succeeds!
  const deployConfirm = await updateSuperAdminChangeRequest(superGuard, crAId, {
    status: "deployed",
    confirmDeploymentEvidence: true,
    commentBody: "Verified on staging build cf-workers-build-20261217.",
  });
  assert.equal(deployConfirm.status, 200);

  const crDetail = await getSuperAdminChangeRequestDetail(superGuard, crAId);
  assert.equal(crDetail.status, 200);
  assert.ok((crDetail.body.history as unknown[]).length >= 2);
  assert.equal((crDetail.body.commits as unknown[]).length, 1);
  assert.equal((crDetail.body.deployments as unknown[]).length, 1);

  // 5. Private R2 Document Upload + Strict Security Isolation
  const pdfBytes = new TextEncoder().encode("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF");
  const uploadDoc = await uploadPrivateTenantDocument(superGuard, "ten_a", {
    docKind: "requirement_brief",
    fileName: "store-a-brief.pdf",
    contentType: "application/pdf",
    bytes: pdfBytes,
    bucket,
    requirementRevisionId: rev1Obj.id,
    changeRequestId: crAId,
  });
  assert.equal(uploadDoc.status, 201);
  const docKey = String(uploadDoc.body.r2Key);
  assert.ok(docKey.startsWith("tenants/ten_a/agency-docs/requirement_brief/"));

  // Public storefront media endpoint rejects private agency-docs key
  const publicAttempt = await readPublicStorefrontMediaObject({
    db,
    requestUrl: "https://store-a.example/api/public/media?key=" + encodeURIComponent(docKey),
    hostHeader: "store-a.example",
    r2Key: docKey,
    bucket,
    resolveTenantByHost: storeGuard.resolveTenantByHost,
  });
  assert.equal(publicAttempt.status, 403);

  // Store Admin media endpoint also rejects private agency-docs key
  const storeAdminAttempt = await readTenantScopedMediaObject(storeGuard, {
    r2Key: docKey,
    bucket,
  });
  assert.equal(storeAdminAttempt.status, 403);

  // Super Admin MFA download succeeds
  const superDownload = await downloadPrivateTenantDocument(
    superGuard,
    "ten_a",
    String(uploadDoc.body.id),
    bucket
  );
  assert.equal(superDownload.status, 200);

  // Tenant settings & resolved template never expose internal agency notes, requirements, CRs or private docs
  const tenantDbA = createTenantDb(db, "ten_a");
  const tenantA = await tenantDbA.getTenantProfile();
  const settingsA = await tenantDbA.getSettings();
  assert.ok(tenantA && settingsA);
  const serializedStr = JSON.stringify({ tenantA, settingsA });
  assert.equal(serializedStr.includes("CONFIDENTIAL-MARGIN-NOTE"), false);
  assert.equal(serializedStr.includes("agency-docs"), false);
  const resolvedTpl = resolveTenantTemplateSelection({
    tenantId: tenantA.id,
    industryType: "jewellery",
    packageType: "premium",
    entitledFeatures: getPackageFeatures("premium"),
    templateId: tenantA.templateId,
    templateVersion: tenantA.templateVersion,
    themeId: tenantA.themeId,
    businessMode: tenantA.businessMode,
    overrideBindings: JSON.parse(settingsA.overrideBindingsJson || "{}"),
  });
  const effectiveFeatures = applyBusinessModeToEntitlements(
    getPackageFeatures("premium"),
    resolvedTpl.businessMode
  );
  assert.equal(resolvedTpl.templateId, "jewellery-maison");
  assert.equal(resolvedTpl.overrideBindings.Hero, "jewellery-vault-hero");
  assert.equal(effectiveFeatures.includes("shoppingCart"), false);

  // Super Admin workspace aggregates client cleanly without creating a separate CRM
  const ws = await getSuperAdminClientWorkspace(superGuard, "ten_a");
  assert.equal(ws.status, 200);
  assert.equal((ws.body.requirements as unknown[]).length, 2);
  assert.equal((ws.body.changeRequests as unknown[]).length, 1);
  assert.equal((ws.body.privateDocuments as unknown[]).length, 1);
  assert.equal((ws.body.deployments as unknown[]).length, 1);
});
