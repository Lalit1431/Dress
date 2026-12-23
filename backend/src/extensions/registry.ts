import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { extensionRegistry } from "@/db/schema";
import type { ExtensionLifecycleStatus } from "@shared/extensions/types";
import type { RegisteredExtensionModule } from "./contracts";
import { customProductFieldsModule } from "./custom-fields/manifest";

const TRUSTED_MODULES: readonly RegisteredExtensionModule[] = [
  customProductFieldsModule,
];

const REGISTRY_BY_KEY = new Map<string, RegisteredExtensionModule>(
  TRUSTED_MODULES.map((m) => [m.manifest.key, m])
);

export function getRegisteredExtension(key: string): RegisteredExtensionModule | null {
  return REGISTRY_BY_KEY.get(key) ?? null;
}

export function listRegisteredExtensions(): readonly RegisteredExtensionModule[] {
  return TRUSTED_MODULES;
}

export function detectExtensionDependencyCycles(
  modules: readonly RegisteredExtensionModule[] = TRUSTED_MODULES
): { ok: true } | { ok: false; cycle: string[] } {
  const byKey = new Map(modules.map((m) => [m.manifest.key, m]));
  const state = new Map<string, "visiting" | "visited">();

  const dfs = (key: string, stack: string[]): string[] | null => {
    const current = state.get(key);
    if (current === "visiting") {
      return [...stack, key];
    }
    if (current === "visited") {
      return null;
    }
    state.set(key, "visiting");
    const mod = byKey.get(key);
    if (mod) {
      for (const dep of mod.manifest.dependencies) {
        if (!byKey.has(dep)) {
          return [...stack, key, `missing:${dep}`];
        }
        const cycle = dfs(dep, [...stack, key]);
        if (cycle) return cycle;
      }
    }
    state.set(key, "visited");
    return null;
  };

  for (const mod of modules) {
    const cycle = dfs(mod.manifest.key, []);
    if (cycle) {
      return { ok: false, cycle };
    }
  }
  return { ok: true };
}

export function normalizeExtensionLifecycleStatus(raw: unknown): ExtensionLifecycleStatus {
  if (
    raw === "available" ||
    raw === "active" ||
    raw === "disabled" ||
    raw === "deprecated"
  ) {
    return raw;
  }
  return "disabled";
}

export async function syncExtensionRegistryRows(db: AppDatabase): Promise<void> {
  const existing = await db.select().from(extensionRegistry);
  const byKey = new Map(existing.map((r) => [r.key, r]));
  const now = new Date().toISOString();

  for (const mod of TRUSTED_MODULES) {
    const m = mod.manifest;
    const row = byKey.get(m.key);
    if (!row) {
      await db
        .insert(extensionRegistry)
        .values({
          key: m.key,
          name: m.name,
          description: m.description,
          version: m.version,
          category: m.category,
          globalStatus: "active",
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing();
    } else if (
      row.name !== m.name ||
      row.description !== m.description ||
      row.version !== m.version ||
      row.category !== m.category
    ) {
      await db
        .update(extensionRegistry)
        .set({
          name: m.name,
          description: m.description,
          version: m.version,
          category: m.category,
          updatedAt: now,
        })
        .where(eq(extensionRegistry.key, m.key));
    }
  }
}
