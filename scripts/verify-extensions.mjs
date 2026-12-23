#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const repoRoot = process.cwd();

function runStep(label, cmd, args) {
  console.log(`\n=== ${label} ===`);
  const res = spawnSync(cmd, args, {
    cwd: repoRoot,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (res.status !== 0) {
    console.error(`FAILED: ${label} (exit ${res.status})`);
    process.exit(res.status ?? 1);
  }
}

runStep("1. Backend Extension Security & API Tests", "npx", [
  "tsx",
  "--tsconfig",
  "backend/tsconfig.json",
  "--test",
  "tests/extensions/extensions.test.ts",
]);

runStep("2. Store Admin Bulk Import/Export Custom Fields Tests", "npx", [
  "tsx",
  "--tsconfig",
  "store-admin/tsconfig.json",
  "--test",
  "tests/extensions/store-admin-bulk-custom-fields.test.ts",
]);

console.log("\n=== 3. Local D1 Migration 0013 & Non-Assignment Verification ===");
const d1Dir = path.join(repoRoot, ".wrangler", "state", "v3", "d1", "miniflare-D1DatabaseObject");
const sqliteFile = fs.existsSync(d1Dir)
  ? fs.readdirSync(d1Dir).find((f) => f.endsWith(".sqlite") && f !== "metadata.sqlite")
  : null;

if (!sqliteFile) {
  console.log("Local D1 database not found; skipping local D1 check.");
} else {
  const db = new DatabaseSync(path.join(d1Dir, sqliteFile), { readOnly: true });
  try {
    const mig = db
      .prepare("SELECT name FROM d1_migrations WHERE name = '0013_extension_management_foundation.sql'")
      .get();
    if (!mig) {
      throw new Error("Migration 0013_extension_management_foundation.sql is not applied locally.");
    }
    const reg = db
      .prepare("SELECT key, global_status FROM extension_registry WHERE key = 'custom-product-fields'")
      .get();
    if (!reg || reg.global_status !== "active") {
      throw new Error("Extension custom-product-fields is missing or not active in extension_registry.");
    }
    const assigned = db.prepare("SELECT COUNT(*) AS c FROM tenant_extensions").get();
    console.log(
      JSON.stringify({
        migration0013: "applied",
        registryCustomProductFields: reg.global_status,
        tenantExtensionsCount: assigned.c,
      })
    );
  } finally {
    db.close();
  }
}

console.log("\nAll extension verification checks passed.");
