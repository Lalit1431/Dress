import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { extensionRegistry, tenantExtensions, tenants } from "@/db/schema";
import { getPackageEntitlements } from "@/db/tenant";
import type { PackageType } from "@/types/platform";
import type {
  EffectiveExtensionAvailability,
  ExtensionLifecycleStatus,
} from "@shared/extensions/types";
import {
  detectExtensionDependencyCycles,
  getRegisteredExtension,
  listRegisteredExtensions,
  normalizeExtensionLifecycleStatus,
  syncExtensionRegistryRows,
} from "./registry";

export interface ResolveExtensionContext {
  tenantId: string;
  tenantStatus?: string;
  packageId?: string;
  enabledFeatures?: ReadonlySet<string>;
  userPermissions?: ReadonlySet<string>;
}

function parseConfigSafe(rawJson: string | null | undefined): Record<string, unknown> {
  if (!rawJson) return {};
  try {
    const parsed = JSON.parse(rawJson);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export async function resolveAllExtensionsForTenant(
  db: AppDatabase,
  ctx: ResolveExtensionContext
): Promise<EffectiveExtensionAvailability[]> {
  await syncExtensionRegistryRows(db);

  const cycleCheck = detectExtensionDependencyCycles();
  let tenantStatus = ctx.tenantStatus;
  let packageId = ctx.packageId;
  if (!tenantStatus || !packageId) {
    const [tenantRow] = await db
      .select({ status: tenants.status, packageId: tenants.packageId })
      .from(tenants)
      .where(eq(tenants.id, ctx.tenantId))
      .limit(1);
    tenantStatus = tenantRow?.status ?? "suspended";
    packageId = tenantRow?.packageId ?? "starter";
  }

  const enabledFeatures =
    ctx.enabledFeatures ?? (await getPackageEntitlements(db, packageId as PackageType));

  const [registryRows, assignmentRows] = await Promise.all([
    db.select().from(extensionRegistry),
    db
      .select()
      .from(tenantExtensions)
      .where(eq(tenantExtensions.tenantId, ctx.tenantId)),
  ]);

  const registryByKey = new Map(registryRows.map((r) => [r.key, r]));
  const assignmentByKey = new Map(assignmentRows.map((r) => [r.extensionKey, r]));

  // First pass: evaluate intrinsic eligibility without dependency chain
  const modules = listRegisteredExtensions();
  const baseResults = new Map<string, EffectiveExtensionAvailability>();

  for (const mod of modules) {
    const m = mod.manifest;
    const regRow = registryByKey.get(m.key);
    const globalStatus: ExtensionLifecycleStatus = regRow
      ? normalizeExtensionLifecycleStatus(regRow.globalStatus)
      : "disabled";
    const assignment = assignmentByKey.get(m.key);
    const assigned = Boolean(assignment);
    const tenantEnabled = Boolean(assignment?.isEnabled);

    const parsedConfig = assignment
      ? parseConfigSafe(assignment.configJson)
      : mod.defaultConfig();
    const configCheck = mod.validateConfig(parsedConfig);

    const missingFeatures = m.requiredFeatures.filter((f) => !enabledFeatures.has(f));
    const missingPermissions = ctx.userPermissions
      ? m.requiredPermissions.filter((p) => !ctx.userPermissions!.has(p))
      : [];

    let reasonCode: EffectiveExtensionAvailability["reasonCode"] = null;
    if (!cycleCheck.ok) {
      reasonCode = "EXTENSION_DEPENDENCY_MISSING";
    } else if (tenantStatus !== "active") {
      reasonCode = "TENANT_INACTIVE";
    } else if (globalStatus === "disabled") {
      reasonCode = "EXTENSION_NOT_AVAILABLE";
    } else if (!assigned) {
      reasonCode = "EXTENSION_NOT_ASSIGNED";
    } else if (!tenantEnabled) {
      reasonCode = "EXTENSION_DISABLED";
    } else if (missingFeatures.length > 0) {
      reasonCode = "FEATURE_NOT_ENABLED";
    } else if (missingPermissions.length > 0) {
      reasonCode = "FORBIDDEN";
    } else if (!configCheck.valid) {
      reasonCode = "EXTENSION_CONFIGURATION_INVALID";
    }

    baseResults.set(m.key, {
      key: m.key,
      manifest: m,
      globalStatus,
      assigned,
      tenantEnabled,
      dependenciesSatisfied: true,
      missingDependencies: [],
      missingFeatures,
      missingPermissions,
      configValid: configCheck.valid,
      configErrors: configCheck.errors,
      effectiveEnabled: reasonCode === null,
      reasonCode,
      config: configCheck.valid ? configCheck.sanitizedConfig : parsedConfig,
      configVersion: assignment?.configVersion ?? m.configSchemaVersion,
      notes: assignment?.notes ?? "",
      assignedAt: assignment?.assignedAt ?? null,
      updatedAt: assignment?.updatedAt ?? null,
    });
  }

  // Second pass: resolve dependency satisfaction (fail closed on missing/disabled/invalid dependencies)
  const resolvedList: EffectiveExtensionAvailability[] = [];
  for (const mod of modules) {
    const base = baseResults.get(mod.manifest.key)!;
    const missingDependencies: string[] = [];
    for (const depKey of mod.manifest.dependencies) {
      const dep = baseResults.get(depKey);
      if (!dep || !dep.effectiveEnabled) {
        missingDependencies.push(depKey);
      }
    }

    const dependenciesSatisfied = cycleCheck.ok && missingDependencies.length === 0;
    let reasonCode = base.reasonCode;
    if (!dependenciesSatisfied && (!reasonCode || reasonCode === null)) {
      reasonCode = "EXTENSION_DEPENDENCY_MISSING";
    }

    resolvedList.push({
      ...base,
      dependenciesSatisfied,
      missingDependencies,
      effectiveEnabled: reasonCode === null && dependenciesSatisfied,
      reasonCode: dependenciesSatisfied ? reasonCode : reasonCode ?? "EXTENSION_DEPENDENCY_MISSING",
    });
  }

  return resolvedList;
}

export async function resolveExtensionAvailability(
  db: AppDatabase,
  ctx: ResolveExtensionContext,
  extensionKey: string
): Promise<EffectiveExtensionAvailability | null> {
  if (!getRegisteredExtension(extensionKey)) {
    return null;
  }
  const all = await resolveAllExtensionsForTenant(db, ctx);
  return all.find((e) => e.key === extensionKey) ?? null;
}
