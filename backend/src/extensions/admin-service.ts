import { and, desc, eq } from "drizzle-orm";
import { auditLogs, extensionRegistry, tenantExtensions, tenants } from "@/db/schema";
import { getPackageEntitlements } from "@/db/tenant";
import { generateSecureToken } from "@/lib/auth/crypto";
import {
  requirePlatformSuperAdmin,
  requireStoreMember,
  requireTenantMembership,
  type AuthGuardInput,
} from "@/lib/auth/guards";
import { recordAuditLog } from "@/lib/auth/session";
import type { PackageType } from "@/types/platform";
import {
  EXTENSION_LIMITS,
  type ExtensionLifecycleStatus,
} from "@shared/extensions/types";
import type {
  SuperAdminAssignExtensionPayload,
  SuperAdminExtensionRegistryItem,
} from "@shared/extensions/contracts";
import {
  getRegisteredExtension,
  listRegisteredExtensions,
  normalizeExtensionLifecycleStatus,
  syncExtensionRegistryRows,
} from "./registry";
import { resolveAllExtensionsForTenant } from "./resolver";

export interface ExtensionServiceResult {
  status: number;
  body: Record<string, unknown>;
}

export async function listSuperAdminExtensions(
  input: AuthGuardInput
): Promise<ExtensionServiceResult> {
  const auth = await requirePlatformSuperAdmin(input);
  if (!auth.ok) return { status: auth.status, body: { error: auth.message, code: auth.code } };

  await syncExtensionRegistryRows(input.db);
  const [regRows, assignments] = await Promise.all([
    input.db.select().from(extensionRegistry),
    input.db.select().from(tenantExtensions),
  ]);
  const regMap = new Map(regRows.map((r) => [r.key, r]));

  const items: SuperAdminExtensionRegistryItem[] = listRegisteredExtensions().map((mod) => {
    const reg = regMap.get(mod.manifest.key);
    const matching = assignments.filter((a) => a.extensionKey === mod.manifest.key);
    return {
      manifest: mod.manifest,
      globalStatus: reg
        ? normalizeExtensionLifecycleStatus(reg.globalStatus)
        : "disabled",
      assignedTenantCount: matching.length,
      enabledTenantCount: matching.filter((a) => Boolean(a.isEnabled)).length,
      updatedAt: reg?.updatedAt ?? null,
    };
  });

  return { status: 200, body: { items } };
}

export async function updateSuperAdminExtensionGlobalStatus(
  input: AuthGuardInput,
  extensionKey: string,
  payload: { globalStatus?: ExtensionLifecycleStatus }
): Promise<ExtensionServiceResult> {
  const auth = await requirePlatformSuperAdmin(input);
  if (!auth.ok) return { status: auth.status, body: { error: auth.message, code: auth.code } };

  const mod = getRegisteredExtension(extensionKey);
  if (!mod) {
    return {
      status: 404,
      body: { error: "Extension not found in trusted registry.", code: "EXTENSION_NOT_AVAILABLE" },
    };
  }

  const nextStatus = payload.globalStatus;
  if (
    nextStatus !== "active" &&
    nextStatus !== "disabled" &&
    nextStatus !== "deprecated" &&
    nextStatus !== "available"
  ) {
    return {
      status: 400,
      body: { error: "Invalid globalStatus value.", code: "VALIDATION_ERROR" },
    };
  }

  await syncExtensionRegistryRows(input.db);
  const now = new Date().toISOString();
  await input.db
    .update(extensionRegistry)
    .set({ globalStatus: nextStatus, updatedAt: now })
    .where(eq(extensionRegistry.key, extensionKey));

  await recordAuditLog(input.db, {
    actorUserId: auth.user.id,
    scope: "platform",
    action: "extension.global_status.update",
    targetType: "extension_registry",
    targetId: extensionKey,
    metadata: { globalStatus: nextStatus },
  });

  return { status: 200, body: { ok: true, key: extensionKey, globalStatus: nextStatus } };
}

export async function listSuperAdminExtensionAuditLogs(
  input: AuthGuardInput,
  extensionKey?: string
): Promise<ExtensionServiceResult> {
  const auth = await requirePlatformSuperAdmin(input);
  if (!auth.ok) return { status: auth.status, body: { error: auth.message, code: auth.code } };

  const rows = await input.db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(200);

  const filtered = rows
    .filter((r) => {
      if (!r.action.startsWith("extension.")) return false;
      if (!extensionKey) return true;
      if (r.targetId === extensionKey) return true;
      return r.metadataJson.includes(extensionKey);
    })
    .slice(0, 60)
    .map((r) => ({
      id: r.id,
      actorUserId: r.actorUserId,
      tenantId: r.tenantId,
      action: r.action,
      targetType: r.targetType,
      targetId: r.targetId,
      metadataJson: r.metadataJson,
      createdAt: r.createdAt,
    }));

  return { status: 200, body: { items: filtered } };
}

export async function listSuperAdminTenantExtensions(
  input: AuthGuardInput,
  tenantId: string
): Promise<ExtensionServiceResult> {
  const auth = await requirePlatformSuperAdmin(input);
  if (!auth.ok) return { status: auth.status, body: { error: auth.message, code: auth.code } };

  const [tenantRow] = await input.db
    .select()
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!tenantRow) {
    return { status: 404, body: { error: "Tenant not found.", code: "NOT_FOUND" } };
  }

  const items = await resolveAllExtensionsForTenant(input.db, {
    tenantId: tenantRow.id,
    tenantStatus: tenantRow.status,
    packageId: tenantRow.packageId,
  });

  return {
    status: 200,
    body: {
      tenant: {
        id: tenantRow.id,
        businessName: tenantRow.businessName,
        slug: tenantRow.slug,
        packageId: tenantRow.packageId,
        status: tenantRow.status,
      },
      items: items.map((item) => ({ ...item, tenantId })),
    },
  };
}

export async function upsertSuperAdminTenantExtension(
  input: AuthGuardInput,
  tenantId: string,
  extensionKey: string,
  payload: SuperAdminAssignExtensionPayload
): Promise<ExtensionServiceResult> {
  const auth = await requirePlatformSuperAdmin(input);
  if (!auth.ok) return { status: auth.status, body: { error: auth.message, code: auth.code } };

  const mod = getRegisteredExtension(extensionKey);
  if (!mod) {
    return {
      status: 404,
      body: { error: "Extension not found in trusted registry.", code: "EXTENSION_NOT_AVAILABLE" },
    };
  }

  const [tenantRow] = await input.db
    .select()
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!tenantRow) {
    return { status: 404, body: { error: "Tenant not found.", code: "NOT_FOUND" } };
  }

  await syncExtensionRegistryRows(input.db);

  const [existing] = await input.db
    .select()
    .from(tenantExtensions)
    .where(
      and(
        eq(tenantExtensions.tenantId, tenantId),
        eq(tenantExtensions.extensionKey, extensionKey)
      )
    )
    .limit(1);

  let nextConfigObj: Record<string, unknown>;
  if (payload.config !== undefined) {
    const serializedLen = JSON.stringify(payload.config).length;
    if (serializedLen > EXTENSION_LIMITS.MAX_CONFIG_PAYLOAD_BYTES) {
      return {
        status: 413,
        body: { error: "Extension configuration payload too large.", code: "PAYLOAD_TOO_LARGE" },
      };
    }
    const check = mod.validateConfig(payload.config);
    if (!check.valid) {
      return {
        status: 400,
        body: {
          error: check.errors[0] ?? "Invalid extension configuration.",
          code: "EXTENSION_CONFIGURATION_INVALID",
          details: check.errors,
        },
      };
    }
    nextConfigObj = check.sanitizedConfig;
  } else if (existing) {
    try {
      nextConfigObj = JSON.parse(existing.configJson) as Record<string, unknown>;
    } catch {
      nextConfigObj = mod.defaultConfig();
    }
  } else {
    nextConfigObj = mod.defaultConfig();
  }

  const notes =
    typeof payload.notes === "string"
      ? payload.notes.trim().slice(0, EXTENSION_LIMITS.MAX_ASSIGNMENT_NOTES_LENGTH)
      : existing?.notes ?? "";

  const isEnabled =
    payload.isEnabled !== undefined
      ? Boolean(payload.isEnabled)
      : existing
        ? Boolean(existing.isEnabled)
        : false;

  const now = new Date().toISOString();
  if (!existing) {
    await input.db.insert(tenantExtensions).values({
      id: `tex_${generateSecureToken(12)}`,
      tenantId,
      extensionKey,
      isEnabled,
      configJson: JSON.stringify(nextConfigObj),
      configVersion: mod.manifest.configSchemaVersion,
      notes,
      assignedByUserId: auth.user.id,
      assignedAt: now,
      updatedAt: now,
    });
    await recordAuditLog(input.db, {
      actorUserId: auth.user.id,
      tenantId,
      scope: "platform",
      action: "extension.tenant.assign",
      targetType: "tenant_extension",
      targetId: extensionKey,
      metadata: { isEnabled, configVersion: mod.manifest.configSchemaVersion },
    });
  } else {
    await input.db
      .update(tenantExtensions)
      .set({
        isEnabled,
        configJson: JSON.stringify(nextConfigObj),
        configVersion: mod.manifest.configSchemaVersion,
        notes,
        updatedAt: now,
      })
      .where(eq(tenantExtensions.id, existing.id));
    await recordAuditLog(input.db, {
      actorUserId: auth.user.id,
      tenantId,
      scope: "platform",
      action:
        payload.isEnabled !== undefined && payload.isEnabled !== Boolean(existing.isEnabled)
          ? isEnabled
            ? "extension.tenant.enable"
            : "extension.tenant.disable"
          : "extension.tenant.config_update",
      targetType: "tenant_extension",
      targetId: extensionKey,
      metadata: { isEnabled, configVersion: mod.manifest.configSchemaVersion },
    });
  }

  const updated = await resolveAllExtensionsForTenant(input.db, {
    tenantId,
    tenantStatus: tenantRow.status,
    packageId: tenantRow.packageId,
  });

  return {
    status: 200,
    body: {
      ok: true,
      item: updated.find((e) => e.key === extensionKey) ?? null,
    },
  };
}

export async function revokeSuperAdminTenantExtension(
  input: AuthGuardInput,
  tenantId: string,
  extensionKey: string
): Promise<ExtensionServiceResult> {
  const auth = await requirePlatformSuperAdmin(input);
  if (!auth.ok) return { status: auth.status, body: { error: auth.message, code: auth.code } };

  const [existing] = await input.db
    .select()
    .from(tenantExtensions)
    .where(
      and(
        eq(tenantExtensions.tenantId, tenantId),
        eq(tenantExtensions.extensionKey, extensionKey)
      )
    )
    .limit(1);

  if (!existing) {
    return {
      status: 404,
      body: { error: "Extension assignment not found.", code: "EXTENSION_NOT_ASSIGNED" },
    };
  }

  await input.db.delete(tenantExtensions).where(eq(tenantExtensions.id, existing.id));

  await recordAuditLog(input.db, {
    actorUserId: auth.user.id,
    tenantId,
    scope: "platform",
    action: "extension.tenant.revoke",
    targetType: "tenant_extension",
    targetId: extensionKey,
    metadata: { preservedData: true },
  });

  return { status: 200, body: { ok: true, key: extensionKey, revoked: true } };
}

export async function listStoreAdminExtensions(
  input: AuthGuardInput
): Promise<ExtensionServiceResult> {
  const auth = await requireTenantMembership(input);
  if (!auth.ok) return { status: auth.status, body: { error: auth.message, code: auth.code } };

  const enabledFeatures = await getPackageEntitlements(
    input.db,
    auth.tenant.packageId as PackageType
  );

  const items = await resolveAllExtensionsForTenant(input.db, {
    tenantId: auth.tenant.id,
    tenantStatus: auth.tenant.status,
    packageId: auth.tenant.packageId,
    enabledFeatures,
    userPermissions: auth.permissions,
  });

  return {
    status: 200,
    body: {
      extensions: items.filter((item) => item.assigned),
    },
  };
}

export async function updateStoreAdminExtensionSettings(
  input: AuthGuardInput,
  extensionKey: string,
  payload: { config?: Record<string, unknown> }
): Promise<ExtensionServiceResult> {
  const auth = await requireStoreMember(input, "store:settings:write");
  if (!auth.ok) return { status: auth.status, body: { error: auth.message, code: auth.code } };

  const mod = getRegisteredExtension(extensionKey);
  if (!mod) {
    return {
      status: 404,
      body: { error: "Extension not found.", code: "EXTENSION_NOT_AVAILABLE" },
    };
  }

  const enabledFeatures = await getPackageEntitlements(
    input.db,
    auth.tenant.packageId as PackageType
  );
  const resolved = (
    await resolveAllExtensionsForTenant(input.db, {
      tenantId: auth.tenant.id,
      tenantStatus: auth.tenant.status,
      packageId: auth.tenant.packageId,
      enabledFeatures,
      userPermissions: auth.permissions,
    })
  ).find((e) => e.key === extensionKey);

  if (!resolved || !resolved.assigned) {
    return {
      status: 403,
      body: { error: "This extension is not assigned to your store.", code: "EXTENSION_NOT_ASSIGNED" },
    };
  }
  if (resolved.globalStatus === "disabled") {
    return {
      status: 403,
      body: { error: "This extension is currently unavailable.", code: "EXTENSION_NOT_AVAILABLE" },
    };
  }
  if (!resolved.tenantEnabled) {
    return {
      status: 403,
      body: { error: "This extension is currently disabled for your store.", code: "EXTENSION_DISABLED" },
    };
  }

  const rawCfg = payload.config ?? {};
  if (JSON.stringify(rawCfg).length > EXTENSION_LIMITS.MAX_CONFIG_PAYLOAD_BYTES) {
    return {
      status: 413,
      body: { error: "Configuration payload too large.", code: "PAYLOAD_TOO_LARGE" },
    };
  }

  const check = mod.validateConfig(rawCfg);
  if (!check.valid) {
    return {
      status: 400,
      body: {
        error: check.errors[0] ?? "Invalid extension configuration.",
        code: "EXTENSION_CONFIGURATION_INVALID",
        details: check.errors,
      },
    };
  }

  const now = new Date().toISOString();
  await input.db
    .update(tenantExtensions)
    .set({
      configJson: JSON.stringify(check.sanitizedConfig),
      configVersion: mod.manifest.configSchemaVersion,
      updatedAt: now,
    })
    .where(
      and(
        eq(tenantExtensions.tenantId, auth.tenant.id),
        eq(tenantExtensions.extensionKey, extensionKey)
      )
    );

  await recordAuditLog(input.db, {
    actorUserId: auth.user.id,
    tenantId: auth.tenant.id,
    scope: "tenant",
    action: "extension.tenant.settings_update",
    targetType: "tenant_extension",
    targetId: extensionKey,
    metadata: { configVersion: mod.manifest.configSchemaVersion },
  });

  const refreshed = (
    await resolveAllExtensionsForTenant(input.db, {
      tenantId: auth.tenant.id,
      tenantStatus: auth.tenant.status,
      packageId: auth.tenant.packageId,
      enabledFeatures,
      userPermissions: auth.permissions,
    })
  ).find((e) => e.key === extensionKey);

  return { status: 200, body: { ok: true, item: refreshed ?? null } };
}
