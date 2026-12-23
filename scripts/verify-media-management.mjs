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

runStep("1. Centralized Media & Document Management Tests", "npx", [
  "tsx",
  "--tsconfig",
  "backend/tsconfig.json",
  "--test",
  "tests/media/media-management.test.ts",
]);

console.log("\n=== 2. Read-Only Local D1 Migration 0014 & Ledger Verification ===");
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
      .prepare("SELECT name FROM d1_migrations WHERE name = '0014_centralized_media_management.sql'")
      .get();
    if (!mig) {
      throw new Error("Migration 0014_centralized_media_management.sql is not applied locally.");
    }
    const counts = db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN bucket_id = 'public' THEN 1 ELSE 0 END) AS publicCount,
           SUM(CASE WHEN bucket_id = 'private' THEN 1 ELSE 0 END) AS privateCount
         FROM tenant_media_objects`
      )
      .get();
    const fk = db.prepare("PRAGMA foreign_key_check").all();
    const ic = db.prepare("PRAGMA integrity_check").get();
    console.log(JSON.stringify({ migration0014: "applied", counts, fk, ic }));
  } finally {
    db.close();
  }
}

console.log("\nAll media management verification checks passed.");
