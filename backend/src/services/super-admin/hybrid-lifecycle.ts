import { and, desc, eq, inArray, max } from "drizzle-orm";
import { THEME_PRESETS } from "@/config/brand.config";
import { getPackageFeatures } from "@/config/features.config";
import {
  changeRequestCommits,
  changeRequestHistory,
  changeRequests,
  clientRequirementRevisions,
  deploymentBatches,
  deploymentBatchItems,
  domains,
  packages,
  subscriptions,
  tenantPrivateDocuments,
  tenants,
  tenantSettings,
} from "@/db/schema";
import { generateSecureToken } from "@/lib/auth/crypto";
import { requirePlatformSuperAdmin, type AuthGuardInput } from "@/lib/auth/guards";
import { recordAuditLog } from "@/lib/auth/session";
import {
  assertTenantOwnedR2Key,
  buildPrivateAgencyDocumentKey,
  computeSha256Hex,
  inspectPrivateDocumentMagicBytes,
  isAllowedPrivateDocMimeType,
  isPrivateAgencyDocumentKey,
  MAX_MEDIA_UPLOAD_BYTES,
} from "@/lib/media/r2";
import {
  OVERRIDE_METADATA_REGISTRY,
  resolveTenantTemplateSelection,
  TEMPLATE_METADATA_REGISTRY,
  validateTenantTemplateAssignment,
} from "@/lib/templates/metadata";
import type { BusinessMode } from "@/lib/templates/contracts";
import type { PackageType } from "@/types/platform";
import type { SuperAdminResult } from "./service";

export const VALID_CR_CLASSIFICATIONS = new Set([
  "content_update",
  "branding_theme",
  "layout_config",
  "component_override",
  "custom_template",
  "shared_feature",
  "bug_fix",
  "business_logic",
]);

export const VALID_CR_SOURCES = new Set(["whatsapp", "phone", "email", "meeting", "admin"]);
export const VALID_CR_PRIORITIES = new Set(["low", "medium", "high", "urgent"]);
export const VALID_CR_STATUSES = new Set([
  "requested",
  "analysis",
  "estimated",
  "approved",
  "in_development",
  "testing",
  "client_review",
  "ready_for_deployment",
  "deployed",
  "completed",
  "rejected",
  "cancelled",
  "on_hold",
]);

const CR_DEPLOYED_OR_DONE = new Set(["deployed", "completed"]);

const VALID_CR_APPROVALS = new Set([
  "pending",
  "approved",
  "rejected",
  "changes_requested",
]);

const VALID_REQ_APPROVAL_STATUSES = new Set([
  "draft",
  "pending_approval",
  "approved",
  "superseded",
]);

const VALID_DEV_STATUSES = new Set([
  "discovery",
  "in_build",
  "staging_review",
  "live",
  "maintenance",
]);

async function requireVerifiedSuperAdmin(guardInput: AuthGuardInput) {
  return requirePlatformSuperAdmin(guardInput);
}

/**
 * 1. Template Library & Override Metadata Catalog (read-only metadata + preview metadata)
 */
export async function listSuperAdminTemplates(
  guardInput: AuthGuardInput
): Promise<SuperAdminResult> {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, body: { error: admin.message, code: admin.code } };
  }

  return {
    status: 200,
    body: {
      ok: true,
      templates: Object.values(TEMPLATE_METADATA_REGISTRY),
      overrides: Object.values(OVERRIDE_METADATA_REGISTRY),
      themes: THEME_PRESETS.map((t) => ({ id: t.id, name: t.name, description: t.description, colors: t.colors })),
    },
  };
}

/**
 * 2. Client Workspace Summary & Template/Theme/Mode/Locale/Override Assignment
 */
export async function getSuperAdminClientWorkspace(
  guardInput: AuthGuardInput,
  tenantId: string
): Promise<SuperAdminResult> {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, body: { error: admin.message, code: admin.code } };
  }

  const cleanId = tenantId.trim();
  const [tenantRows, domainRows, settingsRows, subRows, reqRows, crRows, docRows, deployRows] =
    await Promise.all([
      guardInput.db.select().from(tenants).where(eq(tenants.id, cleanId)).limit(1),
      guardInput.db.select().from(domains).where(eq(domains.tenantId, cleanId)),
      guardInput.db.select().from(tenantSettings).where(eq(tenantSettings.tenantId, cleanId)).limit(1),
      guardInput.db
        .select({ sub: subscriptions, pkg: packages })
        .from(subscriptions)
        .innerJoin(packages, eq(subscriptions.packageId, packages.id))
        .where(eq(subscriptions.tenantId, cleanId))
        .limit(1),
      guardInput.db
        .select()
        .from(clientRequirementRevisions)
        .where(eq(clientRequirementRevisions.tenantId, cleanId))
        .orderBy(desc(clientRequirementRevisions.revisionNumber)),
      guardInput.db
        .select()
        .from(changeRequests)
        .where(eq(changeRequests.tenantId, cleanId))
        .orderBy(desc(changeRequests.createdAt)),
      guardInput.db
        .select()
        .from(tenantPrivateDocuments)
        .where(eq(tenantPrivateDocuments.tenantId, cleanId))
        .orderBy(desc(tenantPrivateDocuments.createdAt)),
      guardInput.db
        .select({ item: deploymentBatchItems, batch: deploymentBatches })
        .from(deploymentBatchItems)
        .innerJoin(deploymentBatches, eq(deploymentBatchItems.deploymentBatchId, deploymentBatches.id))
        .where(eq(deploymentBatchItems.tenantId, cleanId))
        .orderBy(desc(deploymentBatches.deployedAt)),
    ]);

  const tenant = tenantRows[0];
  if (!tenant) {
    return { status: 404, body: { error: "Tenant not found." } };
  }

  const settings = settingsRows[0];
  let overrideBindings: Record<string, string> = {};
  let homepageJson: Record<string, unknown> = {};
  try {
    overrideBindings = JSON.parse(settings?.overrideBindingsJson ?? "{}") as Record<string, string>;
  } catch {
    overrideBindings = {};
  }
  try {
    homepageJson = JSON.parse(settings?.homepageJson ?? "{}") as Record<string, unknown>;
  } catch {
    homepageJson = {};
  }
  let supportedLocales: string[] = ["en"];
  try {
    supportedLocales = JSON.parse(tenant.supportedLocalesJson) as string[];
  } catch {
    supportedLocales = ["en"];
  }

  const pkg = (tenant.packageId as PackageType) ?? "basic";
  const resolvedTemplate = resolveTenantTemplateSelection({
    tenantId: tenant.id,
    industryType: tenant.industryType,
    packageType: pkg,
    entitledFeatures: getPackageFeatures(pkg),
    designVariant:
      typeof homepageJson.designVariant === "string" ? homepageJson.designVariant : undefined,
    templateId: tenant.templateId ?? (typeof homepageJson.templateId === "string" ? homepageJson.templateId : undefined),
    templateVersion:
      tenant.templateVersion ?? (typeof homepageJson.templateVersion === "string" ? homepageJson.templateVersion : undefined),
    themeId: tenant.themeId ?? (typeof homepageJson.themeId === "string" ? homepageJson.themeId : undefined),
    businessMode:
      (tenant.businessMode as BusinessMode | null) ??
      (typeof homepageJson.businessMode === "string" ? homepageJson.businessMode : undefined),
    defaultLocale: tenant.defaultLocale,
    supportedLocales,
    overrideBindings,
  });

  return {
    status: 200,
    body: {
      ok: true,
      tenant,
      domains: domainRows,
      resolvedTemplate,
      subscription: subRows[0]
        ? {
            ...subRows[0].sub,
            packageName: subRows[0].pkg.name,
          }
        : null,
      requirements: reqRows,
      changeRequests: crRows,
      privateDocuments: docRows,
      deployments: deployRows.map((d) => ({
        ...d.item,
        environment: d.batch.environment,
        deploymentRef: d.batch.deploymentRef,
        gitCommitSha: d.batch.gitCommitSha,
        batchStatus: d.batch.status,
        deployedAt: d.batch.deployedAt,
      })),
    },
  };
}

export async function assignTenantTemplateConfiguration(
  guardInput: AuthGuardInput,
  tenantId: string,
  payload: {
    templateId?: unknown;
    templateVersion?: unknown;
    themeId?: unknown;
    businessMode?: unknown;
    defaultLocale?: unknown;
    supportedLocales?: unknown;
    overrideBindings?: unknown;
    devStatus?: unknown;
  }
): Promise<SuperAdminResult> {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, body: { error: admin.message, code: admin.code } };
  }

  const cleanId = tenantId.trim();
  const tenantRows = await guardInput.db
    .select()
    .from(tenants)
    .where(eq(tenants.id, cleanId))
    .limit(1);
  const tenant = tenantRows[0];
  if (!tenant) {
    return { status: 404, body: { error: "Tenant not found." } };
  }

  const pkg = tenant.packageId as PackageType;
  const templateId =
    typeof payload.templateId === "string" ? payload.templateId.trim() : tenant.templateId;
  const templateVersion =
    typeof payload.templateVersion === "string"
      ? payload.templateVersion.trim()
      : tenant.templateVersion;
  const themeId = typeof payload.themeId === "string" ? payload.themeId.trim() : tenant.themeId;
  const businessMode =
    typeof payload.businessMode === "string" && payload.businessMode.trim()
      ? payload.businessMode.trim()
      : tenant.businessMode;
  const defaultLocale =
    typeof payload.defaultLocale === "string" && payload.defaultLocale.trim()
      ? payload.defaultLocale.trim().toLowerCase()
      : tenant.defaultLocale;
  const supportedLocales = Array.isArray(payload.supportedLocales)
    ? payload.supportedLocales
        .filter((l): l is string => typeof l === "string" && Boolean(l.trim()))
        .map((l) => l.trim().toLowerCase())
    : (JSON.parse(tenant.supportedLocalesJson || '["en"]') as string[]);
  const overrideBindings =
    payload.overrideBindings && typeof payload.overrideBindings === "object"
      ? (payload.overrideBindings as Record<string, string>)
      : undefined;

  if (
    typeof payload.devStatus === "string" &&
    !VALID_DEV_STATUSES.has(payload.devStatus.trim())
  ) {
    return { status: 400, body: { error: "Invalid devStatus." } };
  }

  const validation = validateTenantTemplateAssignment({
    tenantId: tenant.id,
    industryType: tenant.industryType,
    packageType: pkg,
    entitledFeatures: getPackageFeatures(pkg),
    templateId,
    templateVersion,
    themeId,
    businessMode,
    defaultLocale,
    supportedLocales,
    overrideBindings,
  });

  if (!validation.ok) {
    return {
      status: 403,
      body: { error: validation.errors.join(" "), code: "TEMPLATE_ASSIGNMENT_FORBIDDEN" },
    };
  }

  const resolved = resolveTenantTemplateSelection({
    tenantId: tenant.id,
    industryType: tenant.industryType,
    packageType: pkg,
    entitledFeatures: getPackageFeatures(pkg),
    templateId,
    templateVersion,
    themeId,
    businessMode,
    defaultLocale,
    supportedLocales,
    overrideBindings,
  });

  const nowIso = new Date().toISOString();
  await guardInput.db
    .update(tenants)
    .set({
      templateId: resolved.templateId,
      templateVersion: resolved.templateVersion,
      themeId: resolved.themeId,
      businessMode: resolved.businessMode,
      defaultLocale: resolved.defaultLocale,
      supportedLocalesJson: JSON.stringify(resolved.supportedLocales),
      ...(typeof payload.devStatus === "string" ? { devStatus: payload.devStatus.trim() } : {}),
      updatedAt: nowIso,
    })
    .where(eq(tenants.id, tenant.id));

  // Keep tenant_settings synchronized so pre-existing settings readers & theme presets stay coherent
  const settingsRows = await guardInput.db
    .select()
    .from(tenantSettings)
    .where(eq(tenantSettings.tenantId, tenant.id))
    .limit(1);
  const existingSettings = settingsRows[0];
  let brandJsonObj: Record<string, unknown> = { businessName: tenant.businessName };
  let homepageJsonObj: Record<string, unknown> = {};
  try {
    if (existingSettings?.brandJson) brandJsonObj = JSON.parse(existingSettings.brandJson);
    if (existingSettings?.homepageJson) homepageJsonObj = JSON.parse(existingSettings.homepageJson);
  } catch {
    // ignore malformed json
  }

  const matchedTheme = THEME_PRESETS.find((t) => t.id === resolved.themeId);
  if (matchedTheme) {
    brandJsonObj = {
      ...brandJsonObj,
      colors: matchedTheme.colors,
    };
  }
  homepageJsonObj = {
    ...homepageJsonObj,
    designVariant: resolved.designVariant,
    templateId: resolved.templateId,
    templateVersion: resolved.templateVersion,
    themeId: resolved.themeId,
    businessMode: resolved.businessMode,
    defaultLocale: resolved.defaultLocale,
    supportedLocales: resolved.supportedLocales,
    overrideBindings: resolved.overrideBindings,
  };

  if (existingSettings) {
    await guardInput.db
      .update(tenantSettings)
      .set({
        brandJson: JSON.stringify(brandJsonObj),
        homepageJson: JSON.stringify(homepageJsonObj),
        overrideBindingsJson: JSON.stringify(resolved.overrideBindings),
        updatedAt: nowIso,
      })
      .where(eq(tenantSettings.tenantId, tenant.id));
  } else {
    await guardInput.db.insert(tenantSettings).values({
      id: `tset_${generateSecureToken(10)}`,
      tenantId: tenant.id,
      brandJson: JSON.stringify(brandJsonObj),
      contactJson: "{}",
      homepageJson: JSON.stringify(homepageJsonObj),
      seoJson: "{}",
      policiesJson: "{}",
      overrideBindingsJson: JSON.stringify(resolved.overrideBindings),
      updatedAt: nowIso,
    });
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: admin.user.id,
    tenantId: tenant.id,
    scope: "platform",
    action: "platform.tenant_template_assigned",
    targetType: "tenant",
    targetId: tenant.id,
    host: admin.trustedHostname,
    metadata: {
      previousTemplateId: tenant.templateId,
      previousTemplateVersion: tenant.templateVersion,
      templateId: resolved.templateId,
      templateVersion: resolved.templateVersion,
      themeId: resolved.themeId,
      businessMode: resolved.businessMode,
      overrideBindings: resolved.overrideBindings,
    },
  });

  return { status: 200, body: { ok: true, resolvedTemplate: resolved } };
}

/**
 * 3. Client Requirement Management (Append-Only Revision History Preserving Original Brief)
 */
export async function listTenantRequirementRevisions(
  guardInput: AuthGuardInput,
  tenantId: string
): Promise<SuperAdminResult> {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, body: { error: admin.message, code: admin.code } };
  }

  const rows = await guardInput.db
    .select()
    .from(clientRequirementRevisions)
    .where(eq(clientRequirementRevisions.tenantId, tenantId.trim()))
    .orderBy(desc(clientRequirementRevisions.revisionNumber));

  return { status: 200, body: { ok: true, revisions: rows } };
}

export async function createTenantRequirementRevision(
  guardInput: AuthGuardInput,
  tenantId: string,
  payload: {
    title?: unknown;
    requirementsSummary?: unknown;
    designBrief?: unknown;
    approvalStatus?: unknown;
    approvalRef?: unknown;
    internalNotes?: unknown;
  }
): Promise<SuperAdminResult> {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, body: { error: admin.message, code: admin.code } };
  }

  const cleanId = tenantId.trim();
  const tenantRows = await guardInput.db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.id, cleanId))
    .limit(1);
  if (!tenantRows[0]) {
    return { status: 404, body: { error: "Tenant not found." } };
  }

  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const summary =
    typeof payload.requirementsSummary === "string" ? payload.requirementsSummary.trim() : "";
  if (title.length < 3 || summary.length < 10) {
    return {
      status: 400,
      body: { error: "Title (3+ chars) and requirementsSummary (10+ chars) are required." },
    };
  }

  const approvalStatus =
    typeof payload.approvalStatus === "string" ? payload.approvalStatus.trim() : "draft";
  if (!VALID_REQ_APPROVAL_STATUSES.has(approvalStatus)) {
    return { status: 400, body: { error: "Invalid approvalStatus." } };
  }

  const maxRevRows = await guardInput.db
    .select({ maxRev: max(clientRequirementRevisions.revisionNumber) })
    .from(clientRequirementRevisions)
    .where(eq(clientRequirementRevisions.tenantId, cleanId));
  const nextRevision = (maxRevRows[0]?.maxRev ?? 0) + 1;
  const isOriginal = nextRevision === 1;
  const nowIso = new Date().toISOString();
  const revId = `reqrev_${generateSecureToken(10)}`;

  const record = {
    id: revId,
    tenantId: cleanId,
    revisionNumber: nextRevision,
    isOriginal,
    title,
    requirementsSummary: summary,
    designBriefJson: JSON.stringify(
      payload.designBrief && typeof payload.designBrief === "object" ? payload.designBrief : {}
    ),
    approvalStatus,
    approvalRef: typeof payload.approvalRef === "string" ? payload.approvalRef.trim() || null : null,
    approvedByUserId: approvalStatus === "approved" ? admin.user.id : null,
    approvedAt: approvalStatus === "approved" ? nowIso : null,
    internalNotes: typeof payload.internalNotes === "string" ? payload.internalNotes.trim() : "",
    createdByUserId: admin.user.id,
    createdAt: nowIso,
  };

  // Never overwrite previous approved revisions — only append a new numbered revision
  await guardInput.db.insert(clientRequirementRevisions).values(record);

  await recordAuditLog(guardInput.db, {
    actorUserId: admin.user.id,
    tenantId: cleanId,
    scope: "platform",
    action: "platform.requirement_revision_created",
    targetType: "client_requirement_revision",
    targetId: revId,
    host: admin.trustedHostname,
    metadata: { revisionNumber: nextRevision, isOriginal, approvalStatus },
  });

  return { status: 201, body: { ok: true, revision: record } };
}

/**
 * 4. Change Request Management (8 Classifications, Full Lifecycle, Append-Only History, Multi-Commit)
 */
export async function listSuperAdminChangeRequests(
  guardInput: AuthGuardInput,
  params: {
    tenantId?: string | null;
    status?: string | null;
    classification?: string | null;
    priority?: string | null;
  } = {}
): Promise<SuperAdminResult> {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, body: { error: admin.message, code: admin.code } };
  }

  const conditions = [];
  if (params.tenantId?.trim()) {
    conditions.push(eq(changeRequests.tenantId, params.tenantId.trim()));
  }
  if (params.status?.trim() && VALID_CR_STATUSES.has(params.status.trim())) {
    conditions.push(eq(changeRequests.status, params.status.trim()));
  }
  if (params.classification?.trim() && VALID_CR_CLASSIFICATIONS.has(params.classification.trim())) {
    conditions.push(eq(changeRequests.classification, params.classification.trim()));
  }
  if (params.priority?.trim() && VALID_CR_PRIORITIES.has(params.priority.trim())) {
    conditions.push(eq(changeRequests.priority, params.priority.trim()));
  }

  const rows = await guardInput.db
    .select({ cr: changeRequests, tenantName: tenants.businessName, tenantSlug: tenants.slug })
    .from(changeRequests)
    .innerJoin(tenants, eq(changeRequests.tenantId, tenants.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(changeRequests.createdAt));

  return {
    status: 200,
    body: {
      ok: true,
      changeRequests: rows.map((r) => ({
        ...r.cr,
        tenantName: r.tenantName,
        tenantSlug: r.tenantSlug,
      })),
    },
  };
}

export async function getSuperAdminChangeRequestDetail(
  guardInput: AuthGuardInput,
  changeRequestId: string
): Promise<SuperAdminResult> {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, body: { error: admin.message, code: admin.code } };
  }

  const crRows = await guardInput.db
    .select()
    .from(changeRequests)
    .where(eq(changeRequests.id, changeRequestId.trim()))
    .limit(1);
  const cr = crRows[0];
  if (!cr) {
    return { status: 404, body: { error: "Change request not found." } };
  }

  const [historyRows, commitRows, deployRows, docRows] = await Promise.all([
    guardInput.db
      .select()
      .from(changeRequestHistory)
      .where(and(eq(changeRequestHistory.changeRequestId, cr.id), eq(changeRequestHistory.tenantId, cr.tenantId)))
      .orderBy(desc(changeRequestHistory.createdAt)),
    guardInput.db
      .select()
      .from(changeRequestCommits)
      .where(and(eq(changeRequestCommits.changeRequestId, cr.id), eq(changeRequestCommits.tenantId, cr.tenantId)))
      .orderBy(desc(changeRequestCommits.createdAt)),
    guardInput.db
      .select({ item: deploymentBatchItems, batch: deploymentBatches })
      .from(deploymentBatchItems)
      .innerJoin(deploymentBatches, eq(deploymentBatchItems.deploymentBatchId, deploymentBatches.id))
      .where(and(eq(deploymentBatchItems.changeRequestId, cr.id), eq(deploymentBatchItems.tenantId, cr.tenantId))),
    guardInput.db
      .select()
      .from(tenantPrivateDocuments)
      .where(and(eq(tenantPrivateDocuments.changeRequestId, cr.id), eq(tenantPrivateDocuments.tenantId, cr.tenantId))),
  ]);

  return {
    status: 200,
    body: {
      ok: true,
      changeRequest: cr,
      history: historyRows,
      commits: commitRows,
      deployments: deployRows.map((d) => ({
        ...d.item,
        environment: d.batch.environment,
        deploymentRef: d.batch.deploymentRef,
        gitCommitSha: d.batch.gitCommitSha,
        batchStatus: d.batch.status,
        deployedAt: d.batch.deployedAt,
      })),
      documents: docRows,
    },
  };
}

export async function createSuperAdminChangeRequest(
  guardInput: AuthGuardInput,
  payload: {
    tenantId?: unknown;
    requirementRevisionId?: unknown;
    crCode?: unknown;
    title?: unknown;
    description?: unknown;
    source?: unknown;
    priority?: unknown;
    classification?: unknown;
    affectedTemplateId?: unknown;
    affectedTemplateVersion?: unknown;
    affectedPaths?: unknown;
    configDiff?: unknown;
    estimatedMinutes?: unknown;
    estimatedCostMinor?: unknown;
    currency?: unknown;
    requestedByName?: unknown;
  }
): Promise<SuperAdminResult> {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, body: { error: admin.message, code: admin.code } };
  }

  const tenantId = typeof payload.tenantId === "string" ? payload.tenantId.trim() : "";
  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const description = typeof payload.description === "string" ? payload.description.trim() : "";
  const classification =
    typeof payload.classification === "string" ? payload.classification.trim() : "";
  const source = typeof payload.source === "string" ? payload.source.trim() : "admin";
  const priority = typeof payload.priority === "string" ? payload.priority.trim() : "medium";

  if (!tenantId || title.length < 3 || description.length < 5) {
    return {
      status: 400,
      body: { error: "tenantId, title (3+ chars), and description (5+ chars) are required." },
    };
  }
  if (!VALID_CR_CLASSIFICATIONS.has(classification)) {
    return { status: 400, body: { error: "Invalid change request classification." } };
  }
  if (!VALID_CR_SOURCES.has(source) || !VALID_CR_PRIORITIES.has(priority)) {
    return { status: 400, body: { error: "Invalid CR source or priority." } };
  }

  const tenantRows = await guardInput.db
    .select()
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  const tenant = tenantRows[0];
  if (!tenant) {
    return { status: 404, body: { error: "Tenant not found." } };
  }

  let requirementRevisionId: string | null = null;
  if (typeof payload.requirementRevisionId === "string" && payload.requirementRevisionId.trim()) {
    const revRows = await guardInput.db
      .select({ id: clientRequirementRevisions.id, tenantId: clientRequirementRevisions.tenantId })
      .from(clientRequirementRevisions)
      .where(eq(clientRequirementRevisions.id, payload.requirementRevisionId.trim()))
      .limit(1);
    if (!revRows[0] || revRows[0].tenantId !== tenant.id) {
      return {
        status: 403,
        body: { error: "Cross-tenant or unknown requirementRevisionId rejected." },
      };
    }
    requirementRevisionId = revRows[0].id;
  }

  const estMinutes = Number.isInteger(payload.estimatedMinutes)
    ? Math.max(0, Number(payload.estimatedMinutes))
    : 0;
  const estCostMinor = Number.isInteger(payload.estimatedCostMinor)
    ? Math.max(0, Number(payload.estimatedCostMinor))
    : 0;

  const crId = `cr_${generateSecureToken(10)}`;
  const rawCode =
    typeof payload.crCode === "string" && payload.crCode.trim()
      ? payload.crCode.trim().toUpperCase()
      : `CR-${tenant.slug.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)}-${generateSecureToken(3).toUpperCase()}`;

  const nowIso = new Date().toISOString();
  await guardInput.db.insert(changeRequests).values({
    id: crId,
    crCode: rawCode,
    tenantId: tenant.id,
    requirementRevisionId,
    title,
    description,
    source,
    priority,
    classification,
    status: "requested",
    affectedTemplateId:
      typeof payload.affectedTemplateId === "string"
        ? payload.affectedTemplateId.trim() || tenant.templateId
        : tenant.templateId,
    affectedTemplateVersion:
      typeof payload.affectedTemplateVersion === "string"
        ? payload.affectedTemplateVersion.trim() || tenant.templateVersion
        : tenant.templateVersion,
    affectedPathsJson: JSON.stringify(Array.isArray(payload.affectedPaths) ? payload.affectedPaths : []),
    configDiffJson: JSON.stringify(
      payload.configDiff && typeof payload.configDiff === "object" ? payload.configDiff : {}
    ),
    estimatedMinutes: estMinutes,
    estimatedCostMinor: estCostMinor,
    currency: typeof payload.currency === "string" && payload.currency.trim() ? payload.currency.trim().toUpperCase() : "INR",
    clientApprovalStatus: "pending",
    requestedByName: typeof payload.requestedByName === "string" ? payload.requestedByName.trim() : "",
    createdByUserId: admin.user.id,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await guardInput.db.insert(changeRequestHistory).values({
    id: `crh_${generateSecureToken(10)}`,
    changeRequestId: crId,
    tenantId: tenant.id,
    entryType: "status_change",
    fromStatus: null,
    toStatus: "requested",
    body: `Change request ${rawCode} created from ${source}.`,
    actorUserId: admin.user.id,
    isInternal: true,
    createdAt: nowIso,
  });

  await recordAuditLog(guardInput.db, {
    actorUserId: admin.user.id,
    tenantId: tenant.id,
    scope: "platform",
    action: "platform.change_request_created",
    targetType: "change_request",
    targetId: crId,
    host: admin.trustedHostname,
    metadata: { crCode: rawCode, classification, priority },
  });

  return { status: 201, body: { ok: true, id: crId, crCode: rawCode } };
}

export async function updateSuperAdminChangeRequest(
  guardInput: AuthGuardInput,
  changeRequestId: string,
  payload: {
    status?: unknown;
    clientApprovalStatus?: unknown;
    estimatedMinutes?: unknown;
    estimatedCostMinor?: unknown;
    assignedDeveloperUserId?: unknown;
    commentBody?: unknown;
    confirmDeploymentEvidence?: unknown;
  }
): Promise<SuperAdminResult> {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, body: { error: admin.message, code: admin.code } };
  }

  const crRows = await guardInput.db
    .select()
    .from(changeRequests)
    .where(eq(changeRequests.id, changeRequestId.trim()))
    .limit(1);
  const existing = crRows[0];
  if (!existing) {
    return { status: 404, body: { error: "Change request not found." } };
  }

  const nowIso = new Date().toISOString();
  const nextStatus = typeof payload.status === "string" ? payload.status.trim() : existing.status;
  if (!VALID_CR_STATUSES.has(nextStatus)) {
    return { status: 400, body: { error: "Invalid change request status." } };
  }

  const nextApproval =
    typeof payload.clientApprovalStatus === "string"
      ? payload.clientApprovalStatus.trim()
      : existing.clientApprovalStatus;
  if (!VALID_CR_APPROVALS.has(nextApproval)) {
    return { status: 400, body: { error: "Invalid clientApprovalStatus." } };
  }

  // Enforce traceability gate before marking deployed or completed
  if (CR_DEPLOYED_OR_DONE.has(nextStatus) && nextStatus !== existing.status) {
    if (payload.confirmDeploymentEvidence !== true) {
      return {
        status: 400,
        body: {
          error:
            "Cannot mark change request deployed/completed without explicit deployment evidence confirmation (`confirmDeploymentEvidence: true`).",
        },
      };
    }
    const [commits, deployments] = await Promise.all([
      guardInput.db
        .select({ id: changeRequestCommits.id })
        .from(changeRequestCommits)
        .where(eq(changeRequestCommits.changeRequestId, existing.id))
        .limit(1),
      guardInput.db
        .select({ id: deploymentBatchItems.id })
        .from(deploymentBatchItems)
        .where(eq(deploymentBatchItems.changeRequestId, existing.id))
        .limit(1),
    ]);
    if (commits.length === 0 && deployments.length === 0) {
      return {
        status: 400,
        body: {
          error:
            "Cannot mark change request deployed/completed without at least one recorded Git commit or Deployment batch record.",
        },
      };
    }
  }

  const patch: Partial<typeof changeRequests.$inferInsert> = {
    status: nextStatus,
    clientApprovalStatus: nextApproval,
    updatedAt: nowIso,
    ...(nextStatus === "completed" && !existing.completedAt ? { completedAt: nowIso } : {}),
  };

  if (Number.isInteger(payload.estimatedMinutes)) {
    patch.estimatedMinutes = Math.max(0, Number(payload.estimatedMinutes));
  }
  if (Number.isInteger(payload.estimatedCostMinor)) {
    patch.estimatedCostMinor = Math.max(0, Number(payload.estimatedCostMinor));
  }
  if (typeof payload.assignedDeveloperUserId === "string") {
    patch.assignedDeveloperUserId = payload.assignedDeveloperUserId.trim() || null;
  }

  await guardInput.db
    .update(changeRequests)
    .set(patch)
    .where(and(eq(changeRequests.id, existing.id), eq(changeRequests.tenantId, existing.tenantId)));

  // Append-only history records
  if (nextStatus !== existing.status) {
    await guardInput.db.insert(changeRequestHistory).values({
      id: `crh_${generateSecureToken(10)}`,
      changeRequestId: existing.id,
      tenantId: existing.tenantId,
      entryType: "status_change",
      fromStatus: existing.status,
      toStatus: nextStatus,
      body:
        typeof payload.commentBody === "string" && payload.commentBody.trim()
          ? payload.commentBody.trim()
          : `Status moved from ${existing.status} to ${nextStatus}.`,
      actorUserId: admin.user.id,
      isInternal: true,
      createdAt: nowIso,
    });
  } else if (nextApproval !== existing.clientApprovalStatus) {
    await guardInput.db.insert(changeRequestHistory).values({
      id: `crh_${generateSecureToken(10)}`,
      changeRequestId: existing.id,
      tenantId: existing.tenantId,
      entryType: "approval",
      fromStatus: existing.clientApprovalStatus,
      toStatus: nextApproval,
      body: `Client approval updated to ${nextApproval}.`,
      actorUserId: admin.user.id,
      isInternal: false,
      createdAt: nowIso,
    });
  } else if (typeof payload.commentBody === "string" && payload.commentBody.trim()) {
    await guardInput.db.insert(changeRequestHistory).values({
      id: `crh_${generateSecureToken(10)}`,
      changeRequestId: existing.id,
      tenantId: existing.tenantId,
      entryType: "comment",
      fromStatus: null,
      toStatus: null,
      body: payload.commentBody.trim(),
      actorUserId: admin.user.id,
      isInternal: true,
      createdAt: nowIso,
    });
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: admin.user.id,
    tenantId: existing.tenantId,
    scope: "platform",
    action: "platform.change_request_updated",
    targetType: "change_request",
    targetId: existing.id,
    host: admin.trustedHostname,
    metadata: { fromStatus: existing.status, toStatus: nextStatus, clientApprovalStatus: nextApproval },
  });

  return { status: 200, body: { ok: true, id: existing.id, status: nextStatus } };
}

export async function attachChangeRequestCommit(
  guardInput: AuthGuardInput,
  changeRequestId: string,
  payload: { commitSha?: unknown; commitMessage?: unknown; branchName?: unknown }
): Promise<SuperAdminResult> {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, body: { error: admin.message, code: admin.code } };
  }

  const crRows = await guardInput.db
    .select()
    .from(changeRequests)
    .where(eq(changeRequests.id, changeRequestId.trim()))
    .limit(1);
  const cr = crRows[0];
  if (!cr) {
    return { status: 404, body: { error: "Change request not found." } };
  }

  const commitSha = typeof payload.commitSha === "string" ? payload.commitSha.trim() : "";
  const commitMessage =
    typeof payload.commitMessage === "string" ? payload.commitMessage.trim() : "";
  if (!/^[a-fA-F0-9]{7,40}$/.test(commitSha) || commitMessage.length < 4) {
    return {
      status: 400,
      body: { error: "Valid Git commit SHA (7-40 hex chars) and commitMessage are required." },
    };
  }

  const id = `crc_${generateSecureToken(10)}`;
  await guardInput.db
    .insert(changeRequestCommits)
    .values({
      id,
      changeRequestId: cr.id,
      tenantId: cr.tenantId,
      commitSha,
      commitMessage,
      branchName:
        typeof payload.branchName === "string" && payload.branchName.trim()
          ? payload.branchName.trim()
          : "feature/multi-tenant-saas",
      recordedByUserId: admin.user.id,
    })
    .onConflictDoNothing();

  await recordAuditLog(guardInput.db, {
    actorUserId: admin.user.id,
    tenantId: cr.tenantId,
    scope: "platform",
    action: "platform.change_request_commit_linked",
    targetType: "change_request",
    targetId: cr.id,
    host: admin.trustedHostname,
    metadata: { commitSha, commitMessage },
  });

  return { status: 201, body: { ok: true, id, commitSha } };
}

/**
 * 5. Shared Multi-Tenant Deployment Batches (1 deployment can include multiple tenant CRs)
 */
export async function listSuperAdminDeploymentBatches(
  guardInput: AuthGuardInput
): Promise<SuperAdminResult> {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, body: { error: admin.message, code: admin.code } };
  }

  const batches = await guardInput.db
    .select()
    .from(deploymentBatches)
    .orderBy(desc(deploymentBatches.deployedAt))
    .limit(50);

  const items = await guardInput.db
    .select({ item: deploymentBatchItems, crCode: changeRequests.crCode, tenantName: tenants.businessName })
    .from(deploymentBatchItems)
    .innerJoin(changeRequests, eq(deploymentBatchItems.changeRequestId, changeRequests.id))
    .innerJoin(tenants, eq(deploymentBatchItems.tenantId, tenants.id));

  return {
    status: 200,
    body: {
      ok: true,
      batches: batches.map((b) => ({
        ...b,
        items: items.filter((i) => i.item.deploymentBatchId === b.id).map((i) => ({
          ...i.item,
          crCode: i.crCode,
          tenantName: i.tenantName,
        })),
      })),
    },
  };
}

export async function createSuperAdminDeploymentBatch(
  guardInput: AuthGuardInput,
  payload: {
    environment?: unknown;
    deploymentRef?: unknown;
    gitCommitSha?: unknown;
    releaseNotes?: unknown;
    changeRequestIds?: unknown;
  }
): Promise<SuperAdminResult> {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, body: { error: admin.message, code: admin.code } };
  }

  const env = typeof payload.environment === "string" ? payload.environment.trim() : "staging";
  const deploymentRef =
    typeof payload.deploymentRef === "string" ? payload.deploymentRef.trim() : "";
  const gitCommitSha = typeof payload.gitCommitSha === "string" ? payload.gitCommitSha.trim() : "";
  const crIds = Array.isArray(payload.changeRequestIds)
    ? Array.from(new Set(payload.changeRequestIds.filter((x): x is string => typeof x === "string" && Boolean(x.trim())).map((s) => s.trim())))
    : [];

  if (!["preview", "staging", "production"].includes(env) || !deploymentRef || !/^[a-fA-F0-9]{7,40}$/.test(gitCommitSha)) {
    return { status: 400, body: { error: "environment, deploymentRef and valid gitCommitSha are required." } };
  }
  if (crIds.length === 0) {
    return { status: 400, body: { error: "At least one changeRequestId must be linked to a deployment batch." } };
  }

  const matchedCrs = await guardInput.db
    .select()
    .from(changeRequests)
    .where(inArray(changeRequests.id, crIds));
  if (matchedCrs.length !== crIds.length) {
    return { status: 404, body: { error: "One or more changeRequestIds do not exist." } };
  }

  const batchId = `dep_${generateSecureToken(10)}`;
  const nowIso = new Date().toISOString();
  await guardInput.db.insert(deploymentBatches).values({
    id: batchId,
    environment: env,
    deploymentRef,
    gitCommitSha,
    releaseNotes: typeof payload.releaseNotes === "string" ? payload.releaseNotes.trim() : "",
    status: "verified",
    deployedByUserId: admin.user.id,
    deployedAt: nowIso,
  });

  for (const cr of matchedCrs) {
    await guardInput.db.insert(deploymentBatchItems).values({
      id: `depi_${generateSecureToken(10)}`,
      deploymentBatchId: batchId,
      tenantId: cr.tenantId,
      changeRequestId: cr.id,
      templateId: cr.affectedTemplateId,
      templateVersion: cr.affectedTemplateVersion,
      verifiedAt: nowIso,
    });
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: admin.user.id,
    tenantId: matchedCrs.length === 1 ? matchedCrs[0].tenantId : null,
    scope: "platform",
    action: "platform.deployment_batch_recorded",
    targetType: "deployment_batch",
    targetId: batchId,
    host: admin.trustedHostname,
    metadata: { environment: env, gitCommitSha, crCount: matchedCrs.length },
  });

  return { status: 201, body: { ok: true, id: batchId, linkedCount: matchedCrs.length } };
}

/**
 * 6. Private Agency R2 Document Storage (Strictly Super Admin + MFA + Audit Logged)
 */
export async function listPrivateTenantDocuments(
  guardInput: AuthGuardInput,
  tenantId: string
): Promise<SuperAdminResult> {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, body: { error: admin.message, code: admin.code } };
  }

  const docs = await guardInput.db
    .select()
    .from(tenantPrivateDocuments)
    .where(eq(tenantPrivateDocuments.tenantId, tenantId.trim()))
    .orderBy(desc(tenantPrivateDocuments.createdAt));

  return { status: 200, body: { ok: true, documents: docs } };
}

export async function uploadPrivateTenantDocument(
  guardInput: AuthGuardInput,
  tenantId: string,
  params: {
    docKind: string;
    fileName: string;
    contentType: string;
    bytes: Uint8Array;
    bucket: R2Bucket;
    requirementRevisionId?: string | null;
    changeRequestId?: string | null;
  }
): Promise<SuperAdminResult> {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, body: { error: admin.message, code: admin.code } };
  }

  const cleanTenantId = tenantId.trim();
  const tenantRows = await guardInput.db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.id, cleanTenantId))
    .limit(1);
  if (!tenantRows[0]) {
    return { status: 404, body: { error: "Tenant not found." } };
  }

  const mime = params.contentType.split(";")[0].trim().toLowerCase();
  if (!isAllowedPrivateDocMimeType(mime)) {
    return { status: 400, body: { error: "Unsupported private document type. Allowed: PDF, JPEG, PNG, WebP, AVIF." } };
  }
  if (params.bytes.byteLength <= 0 || params.bytes.byteLength > MAX_MEDIA_UPLOAD_BYTES) {
    return { status: 400, body: { error: "Document size must be between 1 byte and 5 MB." } };
  }
  if (!inspectPrivateDocumentMagicBytes(params.bytes, mime)) {
    return { status: 400, body: { error: "Uploaded file header does not match declared file type." } };
  }

  if (params.requirementRevisionId?.trim()) {
    const rev = await guardInput.db
      .select({ tenantId: clientRequirementRevisions.tenantId })
      .from(clientRequirementRevisions)
      .where(eq(clientRequirementRevisions.id, params.requirementRevisionId.trim()))
      .limit(1);
    if (!rev[0] || rev[0].tenantId !== cleanTenantId) {
      return { status: 403, body: { error: "Cross-tenant requirementRevisionId rejected." } };
    }
  }
  if (params.changeRequestId?.trim()) {
    const cr = await guardInput.db
      .select({ tenantId: changeRequests.tenantId })
      .from(changeRequests)
      .where(eq(changeRequests.id, params.changeRequestId.trim()))
      .limit(1);
    if (!cr[0] || cr[0].tenantId !== cleanTenantId) {
      return { status: 403, body: { error: "Cross-tenant changeRequestId rejected." } };
    }
  }

  const keyRes = buildPrivateAgencyDocumentKey({
    tenantId: cleanTenantId,
    docKind: params.docKind,
    mimeType: mime,
  });
  if (!keyRes.ok) {
    return { status: 400, body: { error: keyRes.error } };
  }

  await params.bucket.put(keyRes.r2Key, params.bytes, {
    httpMetadata: { contentType: mime },
    customMetadata: { tenantId: cleanTenantId, visibility: "super_admin_private" },
  });

  const sha256Hex = await computeSha256Hex(params.bytes);
  const docId = `pdoc_${generateSecureToken(10)}`;
  const sanitizedFileName =
    params.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "document";

  await guardInput.db.insert(tenantPrivateDocuments).values({
    id: docId,
    tenantId: cleanTenantId,
    requirementRevisionId: params.requirementRevisionId?.trim() || null,
    changeRequestId: params.changeRequestId?.trim() || null,
    docKind: params.docKind,
    r2Key: keyRes.r2Key,
    fileName: sanitizedFileName,
    mimeType: mime,
    sizeBytes: params.bytes.byteLength,
    sha256Hex,
    uploadedByUserId: admin.user.id,
  });

  await recordAuditLog(guardInput.db, {
    actorUserId: admin.user.id,
    tenantId: cleanTenantId,
    scope: "platform",
    action: "platform.private_document_uploaded",
    targetType: "tenant_private_document",
    targetId: docId,
    host: admin.trustedHostname,
    metadata: { r2Key: keyRes.r2Key, mimeType: mime, sizeBytes: params.bytes.byteLength },
  });

  return { status: 201, body: { ok: true, id: docId, r2Key: keyRes.r2Key, fileName: sanitizedFileName } };
}

export async function downloadPrivateTenantDocument(
  guardInput: AuthGuardInput,
  tenantId: string,
  docId: string,
  bucket: R2Bucket
) {
  const admin = await requireVerifiedSuperAdmin(guardInput);
  if (!admin.ok) {
    return { status: admin.status, error: admin.message, object: null, doc: null };
  }

  const cleanTenantId = tenantId.trim();
  const rows = await guardInput.db
    .select()
    .from(tenantPrivateDocuments)
    .where(and(eq(tenantPrivateDocuments.id, docId.trim()), eq(tenantPrivateDocuments.tenantId, cleanTenantId)))
    .limit(1);
  const doc = rows[0];
  if (!doc) {
    return { status: 404 as const, error: "Private document not found for tenant.", object: null, doc: null };
  }

  if (!assertTenantOwnedR2Key(cleanTenantId, doc.r2Key) || !isPrivateAgencyDocumentKey(doc.r2Key)) {
    return { status: 403 as const, error: "Invalid private R2 key scope.", object: null, doc: null };
  }

  const obj = await bucket.get(doc.r2Key);
  if (!obj) {
    return { status: 404 as const, error: "Private R2 object missing.", object: null, doc: null };
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: admin.user.id,
    tenantId: cleanTenantId,
    scope: "platform",
    action: "platform.private_document_accessed",
    targetType: "tenant_private_document",
    targetId: doc.id,
    host: admin.trustedHostname,
  });

  return { status: 200 as const, error: null, object: obj, doc };
}
