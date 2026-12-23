/**
 * Core implementation for WebBharari Production-to-Local Client Clone Utility.
 * Pure TypeScript module with dependency-injected Wrangler/SQLite/prompt interfaces
 * for deterministic automated security and functional verification.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { generateSecureToken, hashPassword } from "../../backend/src/auth/crypto";

export const D1_DB_NAME = "dress-saas-db";
export const R2_BUCKET_NAME = "dress-saas-media";
export const DEFAULT_LOCAL_BACKEND_HEALTH_URL = "http://127.0.0.1:8787/health";

export const TENANT_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const ENV_NAME_REGEX = /^[a-zA-Z0-9_-]{1,32}$/;

const RESERVED_OR_LOCAL_ENV_NAMES = new Set([
  "local",
  "dev",
  "development",
  "localhost",
  "test",
  "testing",
  "remote",
]);

const SENSITIVE_CONTACT_KEYS = new Set([
  "apiKey",
  "webhookSecret",
  "accessToken",
  "refreshToken",
  "privateNotes",
  "ownerPassword",
  "passwordHash",
  "mfaSecret",
  "mfaSecretEncrypted",
  "sessionToken",
]);

export interface CliOptions {
  tenantSlug: string;
  dryRun: boolean;
  includeCatalogue: boolean;
  includeMedia: boolean;
  includeExtensions?: boolean;
  autoConfirm: boolean;
  promptOwnerPassword: boolean;
  envName?: string;
  ownerEmailOverride?: string;
}

export interface TenantRecord {
  id: string;
  slug: string;
  business_name: string;
  industry_type: string;
  package_id: string;
  status: string;
  business_mode: string | null;
  default_locale: string;
  supported_locales_json: string;
  dev_status: string;
  created_at: string;
  updated_at: string;
}

export interface TenantSettingsRecord {
  id: string;
  tenant_id: string;
  brand_json: string;
  contact_json: string;
  homepage_json: string;
  seo_json: string;
  policies_json: string;
  updated_at: string;
}

export interface PackageRecord {
  id: string;
  name: string;
  badge: string;
  one_time_price_inr: number;
  monthly_price_inr: number;
  max_products: number | null;
  max_staff_users: number;
  storage_limit_mb: number;
  free_hosting_months: number;
  is_active: number;
  updated_at: string;
}

export interface PackageFeatureRecord {
  id: string;
  package_id: string;
  feature_key: string;
  enabled: number;
  created_at: string;
}

export interface SubscriptionRecord {
  id: string;
  tenant_id: string;
  package_id: string;
  status: string;
  setup_fee_paid_inr: number;
  monthly_fee_inr: number;
  hosting_started_at: string | null;
  free_hosting_ends_at: string | null;
  next_billing_date: string | null;
  last_maintenance_at: string | null;
  notes: string | null;
  updated_at: string;
}

export interface CategoryRecord {
  id: string;
  tenant_id: string;
  slug: string;
  title: string;
  subtitle: string;
  image_url: string;
  grid_span: string;
  sort_order: number;
  is_active: number;
  created_at: string;
}

export interface ProductRecord {
  id: string;
  tenant_id: string;
  category_id: string;
  slug: string;
  code: string;
  name: string;
  price_inr: number;
  original_price_inr: number | null;
  short_description: string;
  craft_details_json: string;
  fabric: string;
  colors_json: string;
  sizes_json: string;
  is_new_arrival: number;
  is_best_seller: number;
  is_trending: number;
  is_active: number;
  created_at: string;
}

export interface ProductImageRecord {
  id: string;
  tenant_id: string;
  product_id: string;
  r2_key: string;
  url: string;
  sort_order: number;
  alt_text: string;
  color_id?: string | null;
  color_name?: string | null;
  variant_sku?: string | null;
  is_primary?: number | boolean | null;
}

export interface InventoryRecord {
  id: string;
  tenant_id: string;
  product_id: string;
  sku: string;
  size: string;
  color_name: string;
  color_id?: string | null;
  color_hex?: string | null;
  price_override_inr?: number | null;
  original_price_override_inr?: number | null;
  is_active?: number | boolean | null;
  quantity: number;
  reserved_quantity: number;
  low_stock_threshold: number;
  updated_at: string;
}

export interface WranglerExecutor {
  queryD1Json: <T = Record<string, unknown>>(params: {
    target: "remote" | "local";
    sql: string;
    envName?: string;
    persistDir: string;
    remoteToken?: string;
  }) => T[];
  executeLocalSqlFile: (params: {
    sqlFilePath: string;
    persistDir: string;
  }) => void;
  downloadRemoteR2: (params: {
    r2Key: string;
    destFile: string;
    envName?: string;
    remoteToken: string;
  }) => { ok: true } | { ok: false; error: string };
  localR2Exists: (params: {
    r2Key: string;
    persistDir: string;
    backupFile?: string;
  }) => boolean;
  putLocalR2: (params: {
    r2Key: string;
    srcFile: string;
    contentType: string;
    persistDir: string;
  }) => void;
  deleteLocalR2: (params: {
    r2Key: string;
    persistDir: string;
  }) => void;
}

export interface CloneDependencies {
  repoRoot?: string;
  backendDir?: string;
  migrationsDir?: string;
  localPersistDir?: string;
  backupDir?: string;
  env?: NodeJS.ProcessEnv;
  isTTY?: boolean;
  executor?: WranglerExecutor;
  confirmSlug?: (slug: string, tenantId: string) => Promise<boolean>;
  readHiddenPassword?: (promptText: string) => Promise<string>;
  checkLocalBackendRunning?: () => Promise<boolean>;
  log?: (msg: string) => void;
  warn?: (msg: string) => void;
}

export interface CloneResult {
  dryRun: boolean;
  tenantId: string;
  tenantSlug: string;
  businessName: string;
  packageId: string;
  backupPath: string | null;
  localOwnerEmail: string;
  localOwnerPasswordShown: boolean;
  counts: {
    settings: number;
    subscriptions: number;
    categories: number;
    products: number;
    productImages: number;
    inventory: number;
  };
  copiedMediaKeys: string[];
  newlyCreatedMediaKeys: string[];
  mediaFailures: Array<{ key: string; error: string }>;
  sanitizationNotes: string[];
  rolledBack: boolean;
}

/**
 * Strips ANSI color/control codes emitted by Wrangler v4 banners.
 */
function stripAnsi(input: string): string {
  return input.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "");
}

/**
 * Robust Wrangler v4 JSON array extractor.
 * Handles Wrangler CLI warning banners (`▲ [WARNING] ...`), `[notice]`, and string payloads
 * containing literal `[` / `]` brackets by scanning candidate `[` offsets until a valid
 * Wrangler D1 JSON response array is parsed.
 */
export function extractWranglerJsonArray(
  stdout: string
): Array<{ results?: unknown[]; success?: boolean }> {
  const clean = stripAnsi(stdout);
  let searchFrom = 0;

  while (searchFrom < clean.length) {
    const startIdx = clean.indexOf("[", searchFrom);
    if (startIdx < 0) break;

    let endIdx = clean.lastIndexOf("]");
    while (endIdx >= startIdx) {
      const candidate = clean.slice(startIdx, endIdx + 1);
      try {
        const parsed = JSON.parse(candidate);
        if (
          Array.isArray(parsed) &&
          parsed.length > 0 &&
          parsed.every(
            (item) =>
              item &&
              typeof item === "object" &&
              ("success" in item || "results" in item)
          )
        ) {
          return parsed as Array<{ results?: unknown[]; success?: boolean }>;
        }
      } catch {
        // Shrink window to previous ']' in case trailing logs contained brackets
      }
      endIdx = clean.lastIndexOf("]", endIdx - 1);
    }

    searchFrom = startIdx + 1;
  }

  throw new Error(`Unexpected Wrangler JSON output:\n${clean.slice(0, 600)}`);
}

export function assertReadOnlySelectSql(sql: string): void {
  const normalized = sql.trim().replace(/\s+/g, " ");
  if (!normalized) {
    throw new Error("Security guard: empty SQL query rejected on production D1.");
  }
  if (normalized.includes(";")) {
    throw new Error("Security guard: multi-statement SQL is forbidden on production D1.");
  }
  if (normalized.includes("--") || normalized.includes("/*")) {
    throw new Error("Security guard: SQL comments are forbidden on production D1 queries.");
  }
  if (!/^SELECT\s+/i.test(normalized)) {
    throw new Error("Security guard: only read-only SELECT statements are permitted on production D1.");
  }
  const forbiddenKeywords =
    /\b(INSERT|UPDATE|DELETE|REPLACE|DROP|ALTER|CREATE|ATTACH|DETACH|PRAGMA|VACUUM|REINDEX|TRIGGER)\b/i;
  if (forbiddenKeywords.test(normalized)) {
    throw new Error("Security guard: write or DDL keyword rejected in production query.");
  }
}

export function assertRemoteReadOnlyWranglerArgs(args: readonly string[]): void {
  if (!args.includes("--remote")) {
    throw new Error("Security guard: remote Wrangler invocation missing required --remote flag.");
  }
  if (args.includes("--local") || args.includes("--persist-to")) {
    throw new Error("Security guard: conflicting local flags detected on remote Wrangler command.");
  }

  if (args[0] === "d1" && args[1] === "execute") {
    if (args.includes("--file")) {
      throw new Error("Security guard: --file execution is forbidden against production D1.");
    }
    const cmdIdx = args.indexOf("--command");
    if (cmdIdx < 0 || typeof args[cmdIdx + 1] !== "string") {
      throw new Error("Security guard: remote D1 execution must pass an inline --command SELECT.");
    }
    assertReadOnlySelectSql(args[cmdIdx + 1]);
    return;
  }

  if (args[0] === "r2" && args[1] === "object" && args[2] === "get") {
    const objArg = args[3] ?? "";
    if (!objArg.startsWith(`${R2_BUCKET_NAME}/tenants/`)) {
      throw new Error(`Security guard: remote R2 key outside tenant scope rejected (${objArg}).`);
    }
    return;
  }

  throw new Error(`Security guard: forbidden remote Wrangler command: ${args.slice(0, 4).join(" ")}`);
}

export function assertLocalOnlyWranglerArgs(args: readonly string[], expectedPersistDir: string): void {
  if (args.includes("--remote")) {
    throw new Error("Security guard: --remote flag is forbidden on local destination operations.");
  }
  if (!args.includes("--local")) {
    throw new Error("Security guard: local Wrangler command missing required --local flag.");
  }
  const persistIdx = args.indexOf("--persist-to");
  if (persistIdx < 0 || !args[persistIdx + 1]) {
    throw new Error("Security guard: local Wrangler command missing required --persist-to flag.");
  }
  const resolvedArg = path.resolve(args[persistIdx + 1]);
  const resolvedExpected = path.resolve(expectedPersistDir);
  if (resolvedArg !== resolvedExpected) {
    throw new Error(
      `Security guard: unexpected local --persist-to path "${resolvedArg}" (expected "${resolvedExpected}").`
    );
  }
}

export function sqlVal(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`Invalid non-finite SQL number: ${value}`);
    }
    return String(value);
  }
  if (typeof value === "boolean") {
    return value ? "1" : "0";
  }
  const clean = String(value).replace(/\0/g, "");
  return `'${clean.replace(/'/g, "''")}'`;
}

export function parseCliArgs(argv: readonly string[]): CliOptions {
  let tenantSlug = "";
  let dryRun = false;
  let includeCatalogue = false;
  let includeMedia = false;
  let includeExtensions = false;
  let autoConfirm = false;
  let promptOwnerPassword = false;
  let envName: string | undefined;
  let ownerEmailOverride: string | undefined;

  for (const arg of argv) {
    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (arg === "--include-catalogue") {
      includeCatalogue = true;
      continue;
    }
    if (arg === "--include-media") {
      includeMedia = true;
      continue;
    }
    if (arg === "--include-extensions") {
      includeExtensions = true;
      continue;
    }
    if (arg === "--yes" || arg === "--confirm") {
      autoConfirm = true;
      continue;
    }
    if (arg === "--prompt-owner-password") {
      promptOwnerPassword = true;
      continue;
    }
    if (arg === "--owner-password" || arg.startsWith("--owner-password=")) {
      throw new Error(
        "Security error: plaintext --owner-password CLI arguments are forbidden. Omit the flag to auto-generate a secure local password, or use --prompt-owner-password for masked input."
      );
    }
    if (
      arg === "--remote" ||
      arg === "--local" ||
      arg.startsWith("--persist-to") ||
      arg.startsWith("--file") ||
      arg.startsWith("--command") ||
      arg.startsWith("--db")
    ) {
      throw new Error(`Security error: direct Wrangler/database override flag "${arg}" is forbidden.`);
    }
    if (arg.startsWith("--tenant=")) {
      tenantSlug = arg.slice("--tenant=".length).trim().toLowerCase();
      continue;
    }
    if (arg.startsWith("--owner-email=")) {
      ownerEmailOverride = arg.slice("--owner-email=".length).trim().toLowerCase();
      continue;
    }
    if (arg.startsWith("--env=")) {
      envName = arg.slice("--env=".length).trim();
      continue;
    }
    throw new Error(`Unknown or unsupported CLI argument: "${arg}".`);
  }

  if (!tenantSlug || !TENANT_SLUG_REGEX.test(tenantSlug)) {
    throw new Error(
      `Invalid or missing --tenant=<slug>. Expected lowercase alphanumeric slug (got "${tenantSlug}").`
    );
  }

  if (ownerEmailOverride && !EMAIL_REGEX.test(ownerEmailOverride)) {
    throw new Error(`Invalid --owner-email address: "${ownerEmailOverride}".`);
  }

  if (envName !== undefined) {
    if (!ENV_NAME_REGEX.test(envName) || RESERVED_OR_LOCAL_ENV_NAMES.has(envName.toLowerCase())) {
      throw new Error(
        `Invalid production source --env="${envName}". Source environment must name a production Wrangler environment (not local/dev).`
      );
    }
  }

  return {
    tenantSlug,
    dryRun,
    includeCatalogue,
    includeMedia,
    includeExtensions,
    autoConfirm,
    promptOwnerPassword,
    envName,
    ownerEmailOverride,
  };
}

export function requireProdReadOnlyToken(env: NodeJS.ProcessEnv): string {
  const token = (env.WEBBHARARI_PROD_READONLY_API_TOKEN ?? "").trim();
  if (!token) {
    throw new Error(
      "Missing WEBBHARARI_PROD_READONLY_API_TOKEN. Dedicated read-only production Cloudflare API credentials are required; fallback to cached 'wrangler login' OAuth credentials is disabled."
    );
  }
  if (token.length < 16 || /\s/.test(token)) {
    throw new Error("Invalid WEBBHARARI_PROD_READONLY_API_TOKEN format.");
  }
  return token;
}

/**
 * Isolated environment for `--remote` child processes:
 * Forces token-only auth via CLOUDFLARE_API_TOKEN and neutralizes HOME/APPDATA/XDG_CONFIG_HOME
 * so Wrangler cannot read any cached privileged `wrangler login` OAuth profile.
 */
export function buildRemoteReadOnlyEnv(
  baseEnv: NodeJS.ProcessEnv,
  remoteToken: string,
  isolatedHomeDir: string
): NodeJS.ProcessEnv {
  return {
    PATH: baseEnv.PATH ?? "",
    SystemRoot: baseEnv.SystemRoot ?? "",
    COMSPEC: baseEnv.COMSPEC ?? "",
    PATHEXT: baseEnv.PATHEXT ?? "",
    TEMP: os.tmpdir(),
    TMP: os.tmpdir(),
    HOME: isolatedHomeDir,
    USERPROFILE: isolatedHomeDir,
    APPDATA: isolatedHomeDir,
    LOCALAPPDATA: isolatedHomeDir,
    XDG_CONFIG_HOME: isolatedHomeDir,
    CLOUDFLARE_API_TOKEN: remoteToken,
    ...(baseEnv.CLOUDFLARE_ACCOUNT_ID ? { CLOUDFLARE_ACCOUNT_ID: baseEnv.CLOUDFLARE_ACCOUNT_ID } : {}),
    WRANGLER_SEND_METRICS: "false",
    WRANGLER_HIDE_BANNER: "true",
  };
}

/**
 * Isolated environment for `--local` child processes:
 * Explicitly strips any remote Cloudflare API tokens so local writes cannot touch remote resources.
 */
export function buildLocalOnlyEnv(baseEnv: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const clean: NodeJS.ProcessEnv = { ...baseEnv };
  delete clean.CLOUDFLARE_API_TOKEN;
  delete clean.WEBBHARARI_PROD_READONLY_API_TOKEN;
  delete clean.CF_API_TOKEN;
  clean.WRANGLER_SEND_METRICS = "false";
  return clean;
}

export function validateLocalDatabasePath(params: {
  repoRoot: string;
  localPersistDir: string;
}): string {
  const resolvedRoot = path.resolve(params.repoRoot);
  const resolvedPersist = path.resolve(params.localPersistDir);
  const relPersist = path.relative(resolvedRoot, resolvedPersist);
  if (!relPersist || relPersist.startsWith("..") || path.isAbsolute(relPersist)) {
    throw new Error(
      `Security error: local Wrangler persist path (${resolvedPersist}) must reside inside repository root (${resolvedRoot}).`
    );
  }

  const d1Dir = path.join(resolvedPersist, "v3", "d1", "miniflare-D1DatabaseObject");
  if (!fs.existsSync(d1Dir)) {
    throw new Error(
      `Local D1 storage directory not found at ${d1Dir}. Run "npm run db:migrate:local" first.`
    );
  }

  const sqliteFiles = fs
    .readdirSync(d1Dir)
    .filter((f) => f.endsWith(".sqlite") && !f.startsWith("metadata"));

  if (sqliteFiles.length === 0) {
    throw new Error(`No local D1 SQLite database file found in ${d1Dir}. Run "npm run db:migrate:local" first.`);
  }
  if (sqliteFiles.length > 1) {
    throw new Error(
      `Multiple local D1 SQLite files detected in ${d1Dir} (${sqliteFiles.join(", ")}). Aborting to avoid ambiguity.`
    );
  }

  const dbPath = path.join(d1Dir, sqliteFiles[0]);
  const realDbPath = fs.realpathSync(dbPath);
  const realRoot = fs.realpathSync(resolvedRoot);
  const relReal = path.relative(realRoot, realDbPath);
  if (!relReal || relReal.startsWith("..") || path.isAbsolute(relReal)) {
    throw new Error(`Security error: local D1 SQLite target resolves outside repository (${realDbPath}).`);
  }

  return dbPath;
}

export async function defaultCheckLocalBackendRunning(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 450);
  try {
    const res = await fetch(DEFAULT_LOCAL_BACKEND_HEALTH_URL, {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const body = (await res.json().catch(() => ({}))) as { service?: string };
    return body?.service === "webbharari-api" || res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function defaultReadHiddenPassword(promptText: string): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error(
      "--prompt-owner-password requires an interactive TTY terminal. Omit it to auto-generate strong random local credentials."
    );
  }

  return new Promise<string>((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    stdout.write(promptText);

    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();

    let value = "";
    const cleanup = () => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(Boolean(wasRaw));
      stdin.pause();
    };

    const onData = (buf: Buffer) => {
      const ch = buf.toString("utf8");
      if (ch === "\r" || ch === "\n") {
        cleanup();
        stdout.write("\n");
        resolve(value);
      } else if (ch === "\u0003") {
        cleanup();
        stdout.write("\n");
        reject(new Error("Password entry cancelled by user."));
      } else if (ch === "\u007f" || ch === "\b") {
        value = value.slice(0, -1);
      } else {
        value += ch;
      }
    };

    stdin.on("data", onData);
  });
}

function createDefaultWranglerExecutor(backendDir: string, baseEnv: NodeJS.ProcessEnv): WranglerExecutor {
  const wranglerBin = path.join(
    backendDir,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "wrangler.cmd" : "wrangler"
  );

  return {
    queryD1Json<T = Record<string, unknown>>({
      target,
      sql,
      envName,
      persistDir,
      remoteToken,
    }: Parameters<WranglerExecutor["queryD1Json"]>[0]): T[] {
      const args =
        target === "remote"
          ? [
              "d1",
              "execute",
              D1_DB_NAME,
              "--remote",
              ...(envName ? ["--env", envName] : []),
              "--json",
              "--command",
              sql,
            ]
          : [
              "d1",
              "execute",
              D1_DB_NAME,
              "--local",
              "--persist-to",
              persistDir,
              "--json",
              "--command",
              sql,
            ];

      let isolatedDir: string | null = null;
      try {
        let childEnv: NodeJS.ProcessEnv;
        if (target === "remote") {
          assertRemoteReadOnlyWranglerArgs(args);
          if (!remoteToken) throw new Error("Missing read-only production token.");
          isolatedDir = fs.mkdtempSync(path.join(os.tmpdir(), "wb-prod-ro-"));
          childEnv = buildRemoteReadOnlyEnv(baseEnv, remoteToken, isolatedDir);
        } else {
          assertLocalOnlyWranglerArgs(args, persistDir);
          childEnv = buildLocalOnlyEnv(baseEnv);
        }

        const stdout = execFileSync(wranglerBin, args, {
          cwd: backendDir,
          env: childEnv,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        });

        const parsed = extractWranglerJsonArray(stdout);
        const first = parsed[0];
        if (!first || first.success === false) {
          throw new Error(`Wrangler D1 query failed on ${target}`);
        }
        return (Array.isArray(first.results) ? first.results : []) as T[];
      } finally {
        if (isolatedDir) {
          fs.rmSync(isolatedDir, { recursive: true, force: true });
        }
      }
    },

    executeLocalSqlFile({ sqlFilePath, persistDir }) {
      const args = [
        "d1",
        "execute",
        D1_DB_NAME,
        "--local",
        "--persist-to",
        persistDir,
        "--file",
        sqlFilePath,
      ];
      assertLocalOnlyWranglerArgs(args, persistDir);
      execFileSync(wranglerBin, args, {
        cwd: backendDir,
        env: buildLocalOnlyEnv(baseEnv),
        stdio: "pipe",
      });
    },

    downloadRemoteR2({ r2Key, destFile, envName, remoteToken }) {
      const args = [
        "r2",
        "object",
        "get",
        `${R2_BUCKET_NAME}/${r2Key}`,
        "--remote",
        ...(envName ? ["--env", envName] : []),
        "--file",
        destFile,
      ];
      assertRemoteReadOnlyWranglerArgs(args);
      const isolatedDir = fs.mkdtempSync(path.join(os.tmpdir(), "wb-prod-r2-"));
      try {
        execFileSync(wranglerBin, args, {
          cwd: backendDir,
          env: buildRemoteReadOnlyEnv(baseEnv, remoteToken, isolatedDir),
          stdio: ["ignore", "pipe", "pipe"],
        });
        if (!fs.existsSync(destFile) || fs.statSync(destFile).size === 0) {
          return { ok: false, error: "Downloaded object is empty or missing." };
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      } finally {
        fs.rmSync(isolatedDir, { recursive: true, force: true });
      }
    },

    localR2Exists({ r2Key, persistDir, backupFile }) {
      const tmpProbeDir = fs.mkdtempSync(path.join(os.tmpdir(), "wb-r2-probe-"));
      const probeFile = path.join(tmpProbeDir, "probe.bin");
      const args = [
        "r2",
        "object",
        "get",
        `${R2_BUCKET_NAME}/${r2Key}`,
        "--local",
        "--persist-to",
        persistDir,
        "--file",
        probeFile,
      ];
      assertLocalOnlyWranglerArgs(args, persistDir);
      try {
        execFileSync(wranglerBin, args, {
          cwd: backendDir,
          env: buildLocalOnlyEnv(baseEnv),
          stdio: ["ignore", "pipe", "pipe"],
        });
        const exists = fs.existsSync(probeFile);
        if (exists && backupFile) {
          fs.copyFileSync(probeFile, backupFile);
        }
        return exists;
      } catch {
        return false;
      } finally {
        fs.rmSync(tmpProbeDir, { recursive: true, force: true });
      }
    },

    putLocalR2({ r2Key, srcFile, contentType, persistDir }) {
      const args = [
        "r2",
        "object",
        "put",
        `${R2_BUCKET_NAME}/${r2Key}`,
        "--file",
        srcFile,
        "--content-type",
        contentType,
        "--local",
        "--persist-to",
        persistDir,
      ];
      assertLocalOnlyWranglerArgs(args, persistDir);
      execFileSync(wranglerBin, args, {
        cwd: backendDir,
        env: buildLocalOnlyEnv(baseEnv),
        stdio: ["ignore", "pipe", "pipe"],
      });
    },

    deleteLocalR2({ r2Key, persistDir }) {
      const args = [
        "r2",
        "object",
        "delete",
        `${R2_BUCKET_NAME}/${r2Key}`,
        "--local",
        "--persist-to",
        persistDir,
      ];
      assertLocalOnlyWranglerArgs(args, persistDir);
      execFileSync(wranglerBin, args, {
        cwd: backendDir,
        env: buildLocalOnlyEnv(baseEnv),
        stdio: ["ignore", "pipe", "pipe"],
      });
    },
  };
}

export function safeParseJsonObject(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function assertSafeTenantR2Key(tenantId: string, candidate: unknown): string | null {
  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  if (!trimmed) return null;

  let extractedKey = trimmed;
  if (
    trimmed.startsWith("/api/public/media") ||
    trimmed.startsWith("/api/media/object") ||
    /^https?:\/\//i.test(trimmed)
  ) {
    try {
      const parsed = new URL(trimmed, "https://placeholder.local");
      extractedKey = parsed.searchParams.get("key")?.trim() ?? "";
    } catch {
      return null;
    }
  }

  if (!extractedKey) return null;
  if (extractedKey.includes("..") || extractedKey.includes("\\") || /[\x00-\x1f\x7f]/.test(extractedKey)) {
    return null;
  }

  const parts = extractedKey.split("/");
  if (parts[0] !== "tenants" || parts[1] !== tenantId || !parts[2]) {
    return null;
  }
  const privateClonePrefixes = new Set([
    "agency-docs",
    "business-documents",
    "customers",
    "orders",
    "extensions",
    "imports",
    "exports",
    "temporary",
  ]);
  if (privateClonePrefixes.has(parts[2] ?? "")) {
    return null;
  }
  return extractedKey;
}

export function inferContentTypeFromFile(r2Key: string, filePath: string): string {
  const bytes = fs.readFileSync(filePath).subarray(0, 16);
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  if (bytes.length >= 6 && bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && bytes[3] === 0x00) {
    return "image/x-icon";
  }
  if (bytes.length >= 12 && bytes.subarray(4, 8).toString("ascii") === "ftyp") {
    return "image/avif";
  }

  const ext = path.extname(r2Key).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".ico") return "image/x-icon";
  if (ext === ".avif") return "image/avif";
  return "image/jpeg";
}

export function sanitizeTenantSettingsForLocal(params: {
  tenantId: string;
  settings: TenantSettingsRecord;
  includeMedia: boolean;
  copiedMediaKeys: ReadonlySet<string>;
}): {
  sanitized: TenantSettingsRecord;
  warnings: string[];
} {
  const warnings: string[] = [];
  const rawBrand = safeParseJsonObject(params.settings.brand_json);
  const rawContact = safeParseJsonObject(params.settings.contact_json);
  const rawHomepage = safeParseJsonObject(params.settings.homepage_json);
  const rawSeo = safeParseJsonObject(params.settings.seo_json);
  const rawPolicies = safeParseJsonObject(params.settings.policies_json);

  const sanitizeMediaField = (
    container: Record<string, unknown>,
    urlField: string,
    keyField?: string
  ) => {
    const candidateKey =
      (keyField ? assertSafeTenantR2Key(params.tenantId, container[keyField]) : null) ??
      assertSafeTenantR2Key(params.tenantId, container[urlField]);

    if (!candidateKey) {
      if (
        typeof container[urlField] === "string" &&
        (String(container[urlField]).includes("/api/") || String(container[urlField]).startsWith("tenants/"))
      ) {
        warnings.push(`Cleared unowned or private media reference at ${urlField}.`);
        container[urlField] = "";
      }
      if (keyField && container[keyField]) {
        container[keyField] = "";
      }
      return;
    }

    if (!params.includeMedia || !params.copiedMediaKeys.has(candidateKey)) {
      warnings.push(
        `Cleared uncloned R2 reference "${candidateKey}" from ${urlField} so local dev does not hit broken media links.`
      );
      container[urlField] = "";
      if (keyField) container[keyField] = "";
    }
  };

  const nextBrand = { ...rawBrand };
  sanitizeMediaField(nextBrand, "logoUrl", "logoR2Key");
  sanitizeMediaField(nextBrand, "faviconUrl", "faviconR2Key");
  for (const key of SENSITIVE_CONTACT_KEYS) {
    if (key in nextBrand) delete nextBrand[key];
  }

  const nextSeo = { ...rawSeo };
  sanitizeMediaField(nextSeo, "ogImageUrl");

  const nextHomepage = { ...rawHomepage };
  if ("websiteConfig" in nextHomepage) {
    delete nextHomepage.websiteConfig;
    warnings.push(
      "Stripped production websiteConfig (prodWebsiteUrl/devWebsiteUrl); configure local website URL via Super Admin."
    );
  }
  sanitizeMediaField(nextHomepage, "heroImage");

  const nextContact = { ...rawContact };
  for (const key of SENSITIVE_CONTACT_KEYS) {
    if (key in nextContact) {
      delete nextContact[key];
      warnings.push(`Stripped sensitive contact key "${key}".`);
    }
  }

  return {
    sanitized: {
      ...params.settings,
      brand_json: JSON.stringify(nextBrand),
      contact_json: JSON.stringify(nextContact),
      homepage_json: JSON.stringify(nextHomepage),
      seo_json: JSON.stringify(nextSeo),
      policies_json: JSON.stringify(rawPolicies),
    },
    warnings,
  };
}

export function collectReferencedR2Keys(params: {
  tenantId: string;
  settings: TenantSettingsRecord | null;
  categories: CategoryRecord[];
  productImages: ProductImageRecord[];
}): { keys: string[]; rejectedKeys: string[] } {
  const keys = new Set<string>();
  const rejectedKeys: string[] = [];

  const inspect = (candidate: unknown) => {
    if (typeof candidate !== "string" || !candidate.trim()) return;
    const raw = candidate.trim();
    const isMediaLike =
      raw.startsWith("tenants/") ||
      raw.includes("/api/public/media") ||
      raw.includes("/api/media/object");
    if (!isMediaLike) return;

    const safeKey = assertSafeTenantR2Key(params.tenantId, raw);
    if (safeKey) {
      keys.add(safeKey);
    } else {
      rejectedKeys.push(raw);
    }
  };

  if (params.settings) {
    const brand = safeParseJsonObject(params.settings.brand_json);
    const seo = safeParseJsonObject(params.settings.seo_json);
    const homepage = safeParseJsonObject(params.settings.homepage_json);
    inspect(brand.logoR2Key);
    inspect(brand.logoUrl);
    inspect(brand.faviconR2Key);
    inspect(brand.faviconUrl);
    inspect(seo.ogImageUrl);
    inspect(homepage.heroImage);
  }

  for (const cat of params.categories) {
    inspect(cat.image_url);
  }
  for (const img of params.productImages) {
    inspect(img.r2_key || img.url);
  }

  return { keys: Array.from(keys), rejectedKeys };
}

function restoreLocalDatabaseBackup(params: {
  backupPath: string;
  localSqlitePath: string;
}): void {
  const walPath = `${params.localSqlitePath}-wal`;
  const shmPath = `${params.localSqlitePath}-shm`;
  if (fs.existsSync(walPath)) fs.rmSync(walPath, { force: true });
  if (fs.existsSync(shmPath)) fs.rmSync(shmPath, { force: true });
  fs.copyFileSync(params.backupPath, params.localSqlitePath);
}

export async function runClientClone(
  argv: readonly string[],
  deps: CloneDependencies = {}
): Promise<CloneResult> {
  const repoRoot = deps.repoRoot ?? path.resolve(__dirname, "..", "..");
  const backendDir = deps.backendDir ?? path.join(repoRoot, "backend");
  const migrationsDir = deps.migrationsDir ?? path.join(backendDir, "migrations");
  const localPersistDir = deps.localPersistDir ?? path.join(repoRoot, ".wrangler", "state");
  const backupDir = deps.backupDir ?? path.join(repoRoot, ".wrangler", "backups");
  const env = deps.env ?? process.env;
  const isTTY = deps.isTTY ?? Boolean(process.stdout.isTTY);
  const log = deps.log ?? ((m: string) => console.log(m));
  const warn = deps.warn ?? ((m: string) => console.warn(m));
  const executor = deps.executor ?? createDefaultWranglerExecutor(backendDir, env);
  const checkBackend = deps.checkLocalBackendRunning ?? defaultCheckLocalBackendRunning;

  const opts = parseCliArgs(argv);
  const remoteToken = requireProdReadOnlyToken(env);

  log("=== WebBharari Production -> Local Client Clone Utility ===");
  log(`Target Tenant Slug: ${opts.tenantSlug}`);
  log(
    `Mode: ${opts.dryRun ? "DRY-RUN (read-only preview)" : "LIVE LOCAL IMPORT"} | Catalogue: ${opts.includeCatalogue ? "yes" : "no"} | R2 Media: ${opts.includeMedia ? "yes" : "no"}`
  );

  // 1. Validate local D1 database path containment & ensure backend is stopped
  const localSqlitePath = validateLocalDatabasePath({ repoRoot, localPersistDir });

  if (!opts.dryRun && (await checkBackend())) {
    throw new Error(
      "Local backend dev server appears to be running on port 8787. Stop 'npm run dev:backend' / 'npm run dev:all' before cloning so D1 and R2 files are not locked or cached."
    );
  }

  // 2. Check Migration Compatibility (Repo + Production vs Local)
  const localMigrations = executor
    .queryD1Json<{ name: string }>({
      target: "local",
      sql: "SELECT name FROM d1_migrations ORDER BY name;",
      persistDir: localPersistDir,
    })
    .map((r) => r.name);

  const remoteMigrations = executor
    .queryD1Json<{ name: string }>({
      target: "remote",
      sql: "SELECT name FROM d1_migrations ORDER BY name",
      envName: opts.envName,
      persistDir: localPersistDir,
      remoteToken,
    })
    .map((r) => r.name);

  const localMigrationSet = new Set(localMigrations);
  const missingFromProd = remoteMigrations.filter((m) => !localMigrationSet.has(m));
  if (missingFromProd.length > 0) {
    throw new Error(
      `Schema incompatibility: local D1 is missing production migration(s):\n  - ${missingFromProd.join("\n  - ")}\nRun "npm run db:migrate:local" first.`
    );
  }

  if (fs.existsSync(migrationsDir)) {
    const repoMigrations = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    const unappliedLocal = repoMigrations.filter((m) => !localMigrationSet.has(m));
    if (unappliedLocal.length > 0) {
      throw new Error(
        `Local D1 has unapplied repository migrations:\n  - ${unappliedLocal.join("\n  - ")}\nRun "npm run db:migrate:local" first.`
      );
    }
  }

  // 3. Read-Only Production Tenant Extraction (allowlisted tables & columns only)
  const prodTenants = executor.queryD1Json<TenantRecord>({
    target: "remote",
    sql: `SELECT id, slug, business_name, industry_type, package_id, status, business_mode, default_locale, supported_locales_json, dev_status, created_at, updated_at FROM tenants WHERE slug = ${sqlVal(opts.tenantSlug)} LIMIT 1`,
    envName: opts.envName,
    persistDir: localPersistDir,
    remoteToken,
  });

  const prodTenant = prodTenants[0];
  if (!prodTenant) {
    throw new Error(`Tenant "${opts.tenantSlug}" was not found in production D1.`);
  }
  if (prodTenant.slug !== opts.tenantSlug) {
    throw new Error(
      `Tenant slug verification mismatch: requested "${opts.tenantSlug}", got "${prodTenant.slug}".`
    );
  }

  const tenantIdSql = sqlVal(prodTenant.id);
  const packageIdSql = sqlVal(prodTenant.package_id);

  const prodSettings =
    executor.queryD1Json<TenantSettingsRecord>({
      target: "remote",
      sql: `SELECT id, tenant_id, brand_json, contact_json, homepage_json, seo_json, policies_json, updated_at FROM tenant_settings WHERE tenant_id = ${tenantIdSql} LIMIT 1`,
      envName: opts.envName,
      persistDir: localPersistDir,
      remoteToken,
    })[0] ?? null;

  const prodPkg = executor.queryD1Json<PackageRecord>({
    target: "remote",
    sql: `SELECT id, name, badge, one_time_price_inr, monthly_price_inr, max_products, max_staff_users, storage_limit_mb, free_hosting_months, is_active, updated_at FROM packages WHERE id = ${packageIdSql} LIMIT 1`,
    envName: opts.envName,
    persistDir: localPersistDir,
    remoteToken,
  })[0];

  if (!prodPkg) {
    throw new Error(`Required package "${prodTenant.package_id}" missing in production D1.`);
  }

  const prodPkgFeatures = executor.queryD1Json<PackageFeatureRecord>({
    target: "remote",
    sql: `SELECT id, package_id, feature_key, enabled, created_at FROM package_features WHERE package_id = ${packageIdSql}`,
    envName: opts.envName,
    persistDir: localPersistDir,
    remoteToken,
  });

  const prodSubs = executor.queryD1Json<SubscriptionRecord>({
    target: "remote",
    sql: `SELECT id, tenant_id, package_id, status, setup_fee_paid_inr, monthly_fee_inr, hosting_started_at, free_hosting_ends_at, next_billing_date, last_maintenance_at, notes, updated_at FROM subscriptions WHERE tenant_id = ${tenantIdSql} LIMIT 1`,
    envName: opts.envName,
    persistDir: localPersistDir,
    remoteToken,
  });

  let prodCategories: CategoryRecord[] = [];
  let prodProducts: ProductRecord[] = [];
  let prodImages: ProductImageRecord[] = [];
  let prodInventory: InventoryRecord[] = [];
  let prodExtensions: Array<{
    id: string;
    tenant_id: string;
    extension_key: string;
    is_enabled: number;
    config_json: string;
    config_version: number;
    notes: string;
    assigned_at: string;
    updated_at: string;
  }> = [];
  let prodFieldDefs: Array<{
    id: string;
    tenant_id: string;
    entity_type: string;
    field_key: string;
    label: string;
    description: string;
    field_type: string;
    is_required: number;
    default_value_json: string | null;
    options_json: string;
    validation_rules_json: string;
    display_order: number;
    is_public: number;
    is_filterable: number;
    is_active: number;
    created_at: string;
    updated_at: string;
  }> = [];
  let prodFieldValues: Array<{
    id: string;
    tenant_id: string;
    field_definition_id: string;
    entity_type: string;
    entity_id: string;
    text_value: string | null;
    number_value: number | null;
    boolean_value: number | null;
    json_value: string | null;
    created_at: string;
    updated_at: string;
  }> = [];

  if (opts.includeCatalogue) {
    prodCategories = executor.queryD1Json<CategoryRecord>({
      target: "remote",
      sql: `SELECT id, tenant_id, slug, title, subtitle, image_url, grid_span, sort_order, is_active, created_at FROM categories WHERE tenant_id = ${tenantIdSql}`,
      envName: opts.envName,
      persistDir: localPersistDir,
      remoteToken,
    });
    prodProducts = executor.queryD1Json<ProductRecord>({
      target: "remote",
      sql: `SELECT id, tenant_id, category_id, slug, code, name, price_inr, original_price_inr, short_description, craft_details_json, fabric, colors_json, sizes_json, is_new_arrival, is_best_seller, is_trending, is_active, created_at FROM products WHERE tenant_id = ${tenantIdSql}`,
      envName: opts.envName,
      persistDir: localPersistDir,
      remoteToken,
    });
    prodImages = executor.queryD1Json<ProductImageRecord>({
      target: "remote",
      sql: `SELECT id, tenant_id, product_id, r2_key, url, sort_order, alt_text, color_id, color_name, variant_sku, is_primary FROM product_images WHERE tenant_id = ${tenantIdSql}`,
      envName: opts.envName,
      persistDir: localPersistDir,
      remoteToken,
    });
    prodInventory = executor.queryD1Json<InventoryRecord>({
      target: "remote",
      sql: `SELECT id, tenant_id, product_id, sku, size, color_name, color_id, color_hex, price_override_inr, original_price_override_inr, is_active, quantity, reserved_quantity, low_stock_threshold, updated_at FROM inventory WHERE tenant_id = ${tenantIdSql}`,
      envName: opts.envName,
      persistDir: localPersistDir,
      remoteToken,
    });
  }

  if (opts.includeExtensions) {
    prodExtensions = executor.queryD1Json({
      target: "remote",
      sql: `SELECT id, tenant_id, extension_key, is_enabled, config_json, config_version, notes, assigned_at, updated_at FROM tenant_extensions WHERE tenant_id = ${tenantIdSql}`,
      envName: opts.envName,
      persistDir: localPersistDir,
      remoteToken,
    });
    prodFieldDefs = executor.queryD1Json({
      target: "remote",
      sql: `SELECT id, tenant_id, entity_type, field_key, label, description, field_type, is_required, default_value_json, options_json, validation_rules_json, display_order, is_public, is_filterable, is_active, created_at, updated_at FROM custom_field_definitions WHERE tenant_id = ${tenantIdSql}`,
      envName: opts.envName,
      persistDir: localPersistDir,
      remoteToken,
    });
    if (opts.includeCatalogue) {
      prodFieldValues = executor.queryD1Json({
        target: "remote",
        sql: `SELECT id, tenant_id, field_definition_id, entity_type, entity_id, text_value, number_value, boolean_value, json_value, created_at, updated_at FROM custom_field_values WHERE tenant_id = ${tenantIdSql}`,
        envName: opts.envName,
        persistDir: localPersistDir,
        remoteToken,
      });
    }
  }

  // Enforce strict tenant isolation on extracted rows (defend against misbehaving source filters)
  const crossTenantRows = [
    ...(prodSettings && prodSettings.tenant_id !== prodTenant.id ? ["tenant_settings"] : []),
    ...prodSubs.filter((s) => s.tenant_id !== prodTenant.id).map(() => "subscriptions"),
    ...prodCategories.filter((c) => c.tenant_id !== prodTenant.id).map(() => "categories"),
    ...prodProducts.filter((p) => p.tenant_id !== prodTenant.id).map(() => "products"),
    ...prodImages.filter((i) => i.tenant_id !== prodTenant.id).map(() => "product_images"),
    ...prodInventory.filter((i) => i.tenant_id !== prodTenant.id).map(() => "inventory"),
    ...prodExtensions.filter((e) => e.tenant_id !== prodTenant.id).map(() => "tenant_extensions"),
    ...prodFieldDefs.filter((d) => d.tenant_id !== prodTenant.id).map(() => "custom_field_definitions"),
    ...prodFieldValues.filter((v) => v.tenant_id !== prodTenant.id).map(() => "custom_field_values"),
  ];
  if (crossTenantRows.length > 0) {
    throw new Error(
      `Security error: cross-tenant data detected in extracted records (${Array.from(new Set(crossTenantRows)).join(", ")}). Aborting.`
    );
  }

  // 4. Local Conflict Detection
  const conflicts: string[] = [];
  const existingLocalTenants = executor.queryD1Json<{ id: string; slug: string }>({
    target: "local",
    sql: `SELECT id, slug FROM tenants WHERE id = ${tenantIdSql} OR slug = ${sqlVal(prodTenant.slug)}`,
    persistDir: localPersistDir,
  });
  if (existingLocalTenants.length > 0) {
    conflicts.push(
      `Local tenant conflict: existing record(s) found (${existingLocalTenants.map((t) => `${t.id}:${t.slug}`).join(", ")}).`
    );
  }

  for (const tbl of [
    "tenant_settings",
    "subscriptions",
    "categories",
    "products",
    "product_images",
    "inventory",
  ]) {
    const cntRows = executor.queryD1Json<{ total: number }>({
      target: "local",
      sql: `SELECT COUNT(*) AS total FROM ${tbl} WHERE tenant_id = ${tenantIdSql};`,
      persistDir: localPersistDir,
    });
    if (Number(cntRows[0]?.total ?? 0) > 0) {
      conflicts.push(`Local table "${tbl}" already contains records for tenant "${prodTenant.id}".`);
    }
  }

  const localPkgRows = executor.queryD1Json<PackageRecord>({
    target: "local",
    sql: `SELECT id, name, badge, one_time_price_inr, monthly_price_inr, max_products, max_staff_users, storage_limit_mb, free_hosting_months, is_active, updated_at FROM packages WHERE id = ${packageIdSql} LIMIT 1`,
    persistDir: localPersistDir,
  });
  const localPkgMissing = localPkgRows.length === 0;
  if (!localPkgMissing) {
    const localPkg = localPkgRows[0];
    if (
      localPkg.max_products !== prodPkg.max_products ||
      localPkg.max_staff_users !== prodPkg.max_staff_users
    ) {
      conflicts.push(
        `Shared package "${prodPkg.id}" quota mismatch (local maxProducts=${localPkg.max_products}, staff=${localPkg.max_staff_users} vs prod maxProducts=${prodPkg.max_products}, staff=${prodPkg.max_staff_users}). Sync packages via migrations instead of overwriting silently.`
      );
    }
  }

  const localFeatures = executor.queryD1Json<{ feature_key: string; enabled: number }>({
    target: "local",
    sql: `SELECT feature_key, enabled FROM package_features WHERE package_id = ${packageIdSql}`,
    persistDir: localPersistDir,
  });
  const localFeatureMap = new Map(localFeatures.map((f) => [f.feature_key, Boolean(f.enabled)]));
  const missingFeatures = prodPkgFeatures.filter((f) => !localFeatureMap.has(f.feature_key));
  const mismatchedFeatures = prodPkgFeatures.filter(
    (f) =>
      localFeatureMap.has(f.feature_key) &&
      localFeatureMap.get(f.feature_key) !== Boolean(f.enabled)
  );
  if (mismatchedFeatures.length > 0) {
    conflicts.push(
      `Shared package_features mismatch for "${prodPkg.id}": ${mismatchedFeatures.map((f) => f.feature_key).join(", ")}.`
    );
  }

  const localOwnerEmail = opts.ownerEmailOverride ?? `${prodTenant.slug}-owner@local.webbharari.test`;
  const existingUsers = executor.queryD1Json<{ id: string }>({
    target: "local",
    sql: `SELECT id FROM users WHERE LOWER(email) = LOWER(${sqlVal(localOwnerEmail)}) LIMIT 1`,
    persistDir: localPersistDir,
  });
  if (existingUsers.length > 0) {
    conflicts.push(
      `Local test store owner email "${localOwnerEmail}" already exists. Provide a unique --owner-email=<email>.`
    );
  }

  if (opts.includeCatalogue) {
    const catIdSet = new Set(prodCategories.map((c) => c.id));
    const orphanProducts = prodProducts.filter((p) => !catIdSet.has(p.category_id));
    if (orphanProducts.length > 0) {
      conflicts.push(
        `Source foreign-key mismatch: ${orphanProducts.length} product(s) reference missing categories.`
      );
    }
    const prodIdSet = new Set(prodProducts.map((p) => p.id));
    const orphanImgs = prodImages.filter((i) => !prodIdSet.has(i.product_id));
    const orphanInv = prodInventory.filter((i) => !prodIdSet.has(i.product_id));
    if (orphanImgs.length > 0 || orphanInv.length > 0) {
      conflicts.push(
        `Source foreign-key mismatch: ${orphanImgs.length} image(s) and ${orphanInv.length} inventory row(s) reference missing products.`
      );
    }
  }

  const mediaScan = collectReferencedR2Keys({
    tenantId: prodTenant.id,
    settings: prodSettings,
    categories: prodCategories,
    productImages: prodImages,
  });

  if (conflicts.length > 0) {
    throw new Error(`Clone aborted due to conflict(s):\n  - ${conflicts.join("\n  - ")}`);
  }

  log("\n=== Clone Preview ===");
  log(`Tenant ID:          ${prodTenant.id}`);
  log(`Tenant Slug:        ${prodTenant.slug}`);
  log(`Business Name:      ${prodTenant.business_name}`);
  log(`Package Tier:       ${prodPkg.name} (${prodPkg.id})`);
  log(`Local Test Owner:   ${localOwnerEmail} (store_owner, local-only PBKDF2-SHA256)`);
  log(`Domains Cloned:     0 (excluded)`);
  log(`Prod Website URL:   Excluded (set Dev Website URL in local Super Admin)`);
  log(`Referenced R2 Keys: ${mediaScan.keys.length} valid${mediaScan.rejectedKeys.length ? `, ${mediaScan.rejectedKeys.length} rejected` : ""}`);

  if (opts.dryRun) {
    log("\n[DRY-RUN] Preview complete. Zero local database, R2, or backup changes were made.");
    return {
      dryRun: true,
      tenantId: prodTenant.id,
      tenantSlug: prodTenant.slug,
      businessName: prodTenant.business_name,
      packageId: prodTenant.package_id,
      backupPath: null,
      localOwnerEmail,
      localOwnerPasswordShown: false,
      counts: {
        settings: prodSettings ? 1 : 0,
        subscriptions: prodSubs.length,
        categories: prodCategories.length,
        products: prodProducts.length,
        productImages: prodImages.length,
        inventory: prodInventory.length,
      },
      copiedMediaKeys: [],
      newlyCreatedMediaKeys: [],
      mediaFailures: [],
      sanitizationNotes: [],
      rolledBack: false,
    };
  }

  // 5. Explicit Confirmation Gate BEFORE backup or any local write
  if (!opts.autoConfirm) {
    const confirmed = deps.confirmSlug
      ? await deps.confirmSlug(prodTenant.slug, prodTenant.id)
      : await (async () => {
          const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
          try {
            const answer = await rl.question(
              `\nConfirm cloning "${prodTenant.slug}" (${prodTenant.id}) into LOCAL D1.\nType "${prodTenant.slug}" to proceed: `
            );
            return answer.trim() === prodTenant.slug;
          } finally {
            rl.close();
          }
        })();
    if (!confirmed) {
      throw new Error("Clone cancelled by user. Zero local changes were made.");
    }
  }

  // Obtain hidden password BEFORE modifying local state so cancellation leaves zero artifacts
  let localOwnerPassword: string;
  let localOwnerPasswordGenerated = false;
  if (opts.promptOwnerPassword) {
    const readPw = deps.readHiddenPassword ?? defaultReadHiddenPassword;
    localOwnerPassword = await readPw(
      `Enter local password for "${localOwnerEmail}" (min 8 chars, hidden): `
    );
    if (localOwnerPassword.length < 8) {
      throw new Error("Local test Store Owner password must be at least 8 characters long.");
    }
  } else {
    localOwnerPasswordGenerated = true;
    localOwnerPassword = `Local_${generateSecureToken(12)}!9`;
  }

  // Re-check local backend is not holding database right before backup & write
  if (await checkBackend()) {
    throw new Error("Local backend dev server detected right before backup. Aborting safely.");
  }

  // 6. Pre-Write Local D1 Backup
  fs.mkdirSync(backupDir, { recursive: true });
  executor.queryD1Json({
    target: "local",
    sql: "PRAGMA wal_checkpoint(TRUNCATE);",
    persistDir: localPersistDir,
  });
  const preIntegrity = executor.queryD1Json<{ integrity_check?: string }>({
    target: "local",
    sql: "PRAGMA integrity_check;",
    persistDir: localPersistDir,
  });
  if (preIntegrity[0]?.integrity_check !== "ok") {
    throw new Error(
      `Pre-clone local D1 integrity check failed: ${String(preIntegrity[0]?.integrity_check)}`
    );
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(backupDir, `local-d1-pre-clone-${prodTenant.slug}-${stamp}.sqlite`);
  fs.copyFileSync(localSqlitePath, backupPath);
  if (!fs.existsSync(backupPath) || fs.statSync(backupPath).size === 0) {
    throw new Error(`Failed to create valid local backup at ${backupPath}`);
  }
  log(`\n[BACKUP] Saved local D1 snapshot: ${backupPath}`);

  const copiedMediaKeys = new Set<string>();
  const copiedMediaRecords: Array<{
    r2Key: string;
    folder: string;
    contentType: string;
    actualBytes: number;
  }> = [];
  const newlyCreatedMediaKeys: string[] = [];
  const overwrittenMediaBackups: Array<{
    r2Key: string;
    backupFile: string;
    contentType: string;
  }> = [];
  const r2BackupDir = fs.mkdtempSync(path.join(os.tmpdir(), "wb-r2-preexisting-"));
  const mediaFailures: Array<{ key: string; error: string }> = [];
  let rolledBack = false;

  const rollbackLocalChanges = (reason: string) => {
    warn(`\n[ROLLBACK] Rolling back local changes (${reason})...`);
    for (const key of newlyCreatedMediaKeys) {
      try {
        executor.deleteLocalR2({ r2Key: key, persistDir: localPersistDir });
      } catch (r2Err) {
        warn(
          `[ROLLBACK WARN] Failed deleting newly uploaded local R2 object "${key}": ${r2Err instanceof Error ? r2Err.message : String(r2Err)}`
        );
      }
    }
    for (const prev of overwrittenMediaBackups) {
      try {
        executor.putLocalR2({
          r2Key: prev.r2Key,
          srcFile: prev.backupFile,
          contentType: prev.contentType,
          persistDir: localPersistDir,
        });
      } catch (r2Err) {
        warn(
          `[ROLLBACK WARN] Failed restoring pre-existing local R2 object "${prev.r2Key}": ${r2Err instanceof Error ? r2Err.message : String(r2Err)}`
        );
      }
    }
    restoreLocalDatabaseBackup({ backupPath, localSqlitePath });
    rolledBack = true;
    warn(`[ROLLBACK] Restored local D1 from backup: ${backupPath}`);
  };

  try {
    // 7. R2 Media Cloning (track newly created keys & backup overwritten objects for safe rollback)
    if (opts.includeMedia && mediaScan.keys.length > 0) {
      let r2Idx = 0;
      for (const key of mediaScan.keys) {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wb-r2-asset-"));
        const tmpFile = path.join(tmpDir, path.basename(key) || "asset.bin");
        try {
          const dl = executor.downloadRemoteR2({
            r2Key: key,
            destFile: tmpFile,
            envName: opts.envName,
            remoteToken,
          });
          if (!dl.ok) {
            mediaFailures.push({ key, error: dl.error });
            continue;
          }
          const preBackupFile = path.join(r2BackupDir, `prev-${r2Idx++}.bin`);
          const alreadyExisted = executor.localR2Exists({
            r2Key: key,
            persistDir: localPersistDir,
            backupFile: preBackupFile,
          });
          const mime = inferContentTypeFromFile(key, tmpFile);
          const fileSize = fs.statSync(tmpFile).size;
          executor.putLocalR2({
            r2Key: key,
            srcFile: tmpFile,
            contentType: mime,
            persistDir: localPersistDir,
          });
          copiedMediaKeys.add(key);
          const folderSeg = key.split("/")[2] ?? "products";
          copiedMediaRecords.push({
            r2Key: key,
            folder: ["products", "categories", "branding", "hero"].includes(folderSeg)
              ? folderSeg
              : "products",
            contentType: mime,
            actualBytes: fileSize,
          });
          if (!alreadyExisted) {
            newlyCreatedMediaKeys.push(key);
          } else if (fs.existsSync(preBackupFile)) {
            overwrittenMediaBackups.push({
              r2Key: key,
              backupFile: preBackupFile,
              contentType: inferContentTypeFromFile(key, preBackupFile),
            });
          }
        } catch (err) {
          // Partial local R2 write error -> trigger full R2 + DB rollback
          throw new Error(
            `Local R2 write failed at "${key}": ${err instanceof Error ? err.message : String(err)}`
          );
        } finally {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        }
      }
    }

    // 8. Sanitize Settings, Categories & Product Images
    const sanitizationNotes: string[] = [];
    if (mediaScan.rejectedKeys.length > 0) {
      sanitizationNotes.push(
        `Rejected ${mediaScan.rejectedKeys.length} cross-tenant or private R2 reference(s).`
      );
    }

    const sanitizedSettings = prodSettings
      ? sanitizeTenantSettingsForLocal({
          tenantId: prodTenant.id,
          settings: prodSettings,
          includeMedia: opts.includeMedia,
          copiedMediaKeys,
        })
      : null;
    if (sanitizedSettings) {
      sanitizationNotes.push(...sanitizedSettings.warnings);
    }

    const cleanedCategories = prodCategories.map((cat) => {
      const safeKey = assertSafeTenantR2Key(prodTenant.id, cat.image_url);
      if (safeKey && (!opts.includeMedia || !copiedMediaKeys.has(safeKey))) {
        sanitizationNotes.push(`Cleared uncloned R2 image_url on category "${cat.title}".`);
        return { ...cat, image_url: "" };
      }
      if (!safeKey && (cat.image_url.includes("/api/") || cat.image_url.startsWith("tenants/"))) {
        return { ...cat, image_url: "" };
      }
      return cat;
    });

    const cleanedImages = prodImages.filter((img) => {
      const safeKey = assertSafeTenantR2Key(prodTenant.id, img.r2_key || img.url);
      if (safeKey) {
        const keep = opts.includeMedia && copiedMediaKeys.has(safeKey);
        if (!keep) {
          sanitizationNotes.push(`Omitted uncloned product_images row ${img.id}.`);
        }
        return keep;
      }
      if (img.url.startsWith("https://")) return true;
      sanitizationNotes.push(`Omitted invalid product_images row ${img.id}.`);
      return false;
    });

    // 9. Hash Local Store Owner Password (never store or log plaintext password in SQL/temp files)
    const localOwnerHash = await hashPassword(localOwnerPassword);
    const localOwnerUserId = `usr_${generateSecureToken(10)}`;
    const localMembershipId = `mem_${generateSecureToken(10)}`;
    const nowIso = new Date().toISOString();

    const sqlLines: string[] = ["BEGIN IMMEDIATE;"];

    if (localPkgMissing) {
      sqlLines.push(
        `INSERT INTO packages (id, name, badge, one_time_price_inr, monthly_price_inr, max_products, max_staff_users, storage_limit_mb, free_hosting_months, is_active, updated_at) VALUES (${sqlVal(prodPkg.id)}, ${sqlVal(prodPkg.name)}, ${sqlVal(prodPkg.badge)}, ${sqlVal(prodPkg.one_time_price_inr)}, ${sqlVal(prodPkg.monthly_price_inr)}, ${sqlVal(prodPkg.max_products)}, ${sqlVal(prodPkg.max_staff_users)}, ${sqlVal(prodPkg.storage_limit_mb)}, ${sqlVal(prodPkg.free_hosting_months)}, ${sqlVal(prodPkg.is_active)}, ${sqlVal(prodPkg.updated_at)});`
      );
    }
    for (const feat of missingFeatures) {
      sqlLines.push(
        `INSERT INTO package_features (id, package_id, feature_key, enabled, created_at) VALUES (${sqlVal(feat.id)}, ${sqlVal(feat.package_id)}, ${sqlVal(feat.feature_key)}, ${sqlVal(feat.enabled)}, ${sqlVal(feat.created_at)});`
      );
    }

    sqlLines.push(
      `INSERT INTO tenants (id, slug, business_name, industry_type, package_id, status, business_mode, default_locale, supported_locales_json, dev_status, created_at, updated_at) VALUES (${sqlVal(prodTenant.id)}, ${sqlVal(prodTenant.slug)}, ${sqlVal(prodTenant.business_name)}, ${sqlVal(prodTenant.industry_type)}, ${sqlVal(prodTenant.package_id)}, ${sqlVal(prodTenant.status)}, ${sqlVal(prodTenant.business_mode)}, ${sqlVal(prodTenant.default_locale)}, ${sqlVal(prodTenant.supported_locales_json)}, ${sqlVal(prodTenant.dev_status)}, ${sqlVal(prodTenant.created_at)}, ${sqlVal(prodTenant.updated_at)});`
    );

    if (sanitizedSettings) {
      const s = sanitizedSettings.sanitized;
      sqlLines.push(
        `INSERT INTO tenant_settings (id, tenant_id, brand_json, contact_json, homepage_json, seo_json, policies_json, updated_at) VALUES (${sqlVal(s.id)}, ${sqlVal(s.tenant_id)}, ${sqlVal(s.brand_json)}, ${sqlVal(s.contact_json)}, ${sqlVal(s.homepage_json)}, ${sqlVal(s.seo_json)}, ${sqlVal(s.policies_json)}, ${sqlVal(s.updated_at)});`
      );
    }

    for (const sub of prodSubs) {
      sqlLines.push(
        `INSERT INTO subscriptions (id, tenant_id, package_id, status, setup_fee_paid_inr, monthly_fee_inr, hosting_started_at, free_hosting_ends_at, next_billing_date, last_maintenance_at, notes, updated_at) VALUES (${sqlVal(sub.id)}, ${sqlVal(sub.tenant_id)}, ${sqlVal(sub.package_id)}, ${sqlVal(sub.status)}, ${sqlVal(sub.setup_fee_paid_inr)}, ${sqlVal(sub.monthly_fee_inr)}, ${sqlVal(sub.hosting_started_at)}, ${sqlVal(sub.free_hosting_ends_at)}, ${sqlVal(sub.next_billing_date)}, ${sqlVal(sub.last_maintenance_at)}, ${sqlVal(sub.notes)}, ${sqlVal(sub.updated_at)});`
      );
    }

    for (const cat of cleanedCategories) {
      sqlLines.push(
        `INSERT INTO categories (id, tenant_id, slug, title, subtitle, image_url, grid_span, sort_order, is_active, created_at) VALUES (${sqlVal(cat.id)}, ${sqlVal(cat.tenant_id)}, ${sqlVal(cat.slug)}, ${sqlVal(cat.title)}, ${sqlVal(cat.subtitle)}, ${sqlVal(cat.image_url)}, ${sqlVal(cat.grid_span)}, ${sqlVal(cat.sort_order)}, ${sqlVal(cat.is_active)}, ${sqlVal(cat.created_at)});`
      );
    }

    for (const prod of prodProducts) {
      sqlLines.push(
        `INSERT INTO products (id, tenant_id, category_id, slug, code, name, price_inr, original_price_inr, short_description, craft_details_json, fabric, colors_json, sizes_json, is_new_arrival, is_best_seller, is_trending, is_active, created_at) VALUES (${sqlVal(prod.id)}, ${sqlVal(prod.tenant_id)}, ${sqlVal(prod.category_id)}, ${sqlVal(prod.slug)}, ${sqlVal(prod.code)}, ${sqlVal(prod.name)}, ${sqlVal(prod.price_inr)}, ${sqlVal(prod.original_price_inr)}, ${sqlVal(prod.short_description)}, ${sqlVal(prod.craft_details_json)}, ${sqlVal(prod.fabric)}, ${sqlVal(prod.colors_json)}, ${sqlVal(prod.sizes_json)}, ${sqlVal(prod.is_new_arrival)}, ${sqlVal(prod.is_best_seller)}, ${sqlVal(prod.is_trending)}, ${sqlVal(prod.is_active)}, ${sqlVal(prod.created_at)});`
      );
    }

    for (const img of cleanedImages) {
      sqlLines.push(
        `INSERT INTO product_images (id, tenant_id, product_id, r2_key, url, sort_order, alt_text, color_id, color_name, variant_sku, is_primary) VALUES (${sqlVal(img.id)}, ${sqlVal(img.tenant_id)}, ${sqlVal(img.product_id)}, ${sqlVal(img.r2_key)}, ${sqlVal(img.url)}, ${sqlVal(img.sort_order)}, ${sqlVal(img.alt_text)}, ${sqlVal(img.color_id ?? null)}, ${sqlVal(img.color_name ?? null)}, ${sqlVal(img.variant_sku ?? null)}, ${sqlVal(img.is_primary ? 1 : 0)});`
      );
    }

    for (const inv of prodInventory) {
      sqlLines.push(
        `INSERT INTO inventory (id, tenant_id, product_id, sku, size, color_name, color_id, color_hex, price_override_inr, original_price_override_inr, is_active, quantity, reserved_quantity, low_stock_threshold, updated_at) VALUES (${sqlVal(inv.id)}, ${sqlVal(inv.tenant_id)}, ${sqlVal(inv.product_id)}, ${sqlVal(inv.sku)}, ${sqlVal(inv.size)}, ${sqlVal(inv.color_name)}, ${sqlVal(inv.color_id ?? null)}, ${sqlVal(inv.color_hex ?? null)}, ${sqlVal(inv.price_override_inr ?? null)}, ${sqlVal(inv.original_price_override_inr ?? null)}, ${sqlVal(inv.is_active === false || inv.is_active === 0 ? 0 : 1)}, ${sqlVal(inv.quantity)}, 0, ${sqlVal(inv.low_stock_threshold)}, ${sqlVal(inv.updated_at)});`
      );
    }

    if (opts.includeExtensions && prodExtensions.length > 0) {
      const localRegRows = executor.queryD1Json<{ key: string; global_status: string }>({
        target: "local",
        sql: "SELECT key, global_status FROM extension_registry;",
        persistDir: localPersistDir,
      });
      const localRegMap = new Map(localRegRows.map((r) => [r.key, r.global_status]));

      const sensitiveKeyPattern = /(secret|token|password|api_?key|private_?key|webhook|credential|auth)/i;
      for (const ext of prodExtensions) {
        const regStatus = localRegMap.get(ext.extension_key);
        const safeConfig = (() => {
          try {
            const parsed = JSON.parse(ext.config_json) as Record<string, unknown>;
            const cleaned: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(parsed)) {
              if (!sensitiveKeyPattern.test(k)) cleaned[k] = v;
            }
            return JSON.stringify(cleaned);
          } catch {
            return "{}";
          }
        })();
        // Disable cloned extension if missing or disabled in destination registry
        const effectiveCloneEnabled =
          regStatus && regStatus !== "disabled" ? (ext.is_enabled ? 1 : 0) : 0;
        if (regStatus) {
          sqlLines.push(
            `INSERT INTO tenant_extensions (id, tenant_id, extension_key, is_enabled, config_json, config_version, notes, assigned_by_user_id, assigned_at, updated_at) VALUES (${sqlVal(ext.id)}, ${sqlVal(ext.tenant_id)}, ${sqlVal(ext.extension_key)}, ${effectiveCloneEnabled}, ${sqlVal(safeConfig)}, ${sqlVal(ext.config_version)}, ${sqlVal(ext.notes)}, NULL, ${sqlVal(ext.assigned_at)}, ${sqlVal(ext.updated_at)});`
          );
        }
      }
      for (const def of prodFieldDefs) {
        sqlLines.push(
          `INSERT INTO custom_field_definitions (id, tenant_id, entity_type, field_key, label, description, field_type, is_required, default_value_json, options_json, validation_rules_json, display_order, is_public, is_filterable, is_active, created_at, updated_at) VALUES (${sqlVal(def.id)}, ${sqlVal(def.tenant_id)}, ${sqlVal(def.entity_type)}, ${sqlVal(def.field_key)}, ${sqlVal(def.label)}, ${sqlVal(def.description)}, ${sqlVal(def.field_type)}, ${sqlVal(def.is_required)}, ${sqlVal(def.default_value_json)}, ${sqlVal(def.options_json)}, ${sqlVal(def.validation_rules_json)}, ${sqlVal(def.display_order)}, ${sqlVal(def.is_public)}, ${sqlVal(def.is_filterable)}, ${sqlVal(def.is_active)}, ${sqlVal(def.created_at)}, ${sqlVal(def.updated_at)});`
        );
      }
      for (const val of prodFieldValues) {
        sqlLines.push(
          `INSERT INTO custom_field_values (id, tenant_id, field_definition_id, entity_type, entity_id, text_value, number_value, boolean_value, json_value, created_at, updated_at) VALUES (${sqlVal(val.id)}, ${sqlVal(val.tenant_id)}, ${sqlVal(val.field_definition_id)}, ${sqlVal(val.entity_type)}, ${sqlVal(val.entity_id)}, ${sqlVal(val.text_value)}, ${sqlVal(val.number_value)}, ${sqlVal(val.boolean_value)}, ${sqlVal(val.json_value)}, ${sqlVal(val.created_at)}, ${sqlVal(val.updated_at)});`
        );
      }
    }

    // Record accurate active ledger rows ONLY for R2 objects actually copied locally (never pending reservations or stale usage counters)
    const hasLocalMediaLedgerTable =
      executor.queryD1Json<{ name: string }>({
        target: "local",
        sql: "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'tenant_media_objects' LIMIT 1;",
        persistDir: localPersistDir,
      }).length > 0;

    if (hasLocalMediaLedgerTable) {
      for (const rec of copiedMediaRecords) {
        const medId = `med_${generateSecureToken(10)}`;
        sqlLines.push(
          `INSERT INTO tenant_media_objects (id, tenant_id, r2_key, folder, content_type, reserved_bytes, actual_bytes, status, uploaded_at, created_at, updated_at) VALUES (${sqlVal(medId)}, ${sqlVal(prodTenant.id)}, ${sqlVal(rec.r2Key)}, ${sqlVal(rec.folder)}, ${sqlVal(rec.contentType)}, 0, ${sqlVal(rec.actualBytes)}, 'active', ${sqlVal(nowIso)}, ${sqlVal(nowIso)}, ${sqlVal(nowIso)}) ON CONFLICT(r2_key) DO UPDATE SET tenant_id = excluded.tenant_id, actual_bytes = excluded.actual_bytes, reserved_bytes = 0, status = 'active', updated_at = excluded.updated_at;`
        );
      }
    }

    sqlLines.push(
      `INSERT INTO users (id, email, password_hash, full_name, phone, is_platform_admin, mfa_enabled, mfa_secret_encrypted, status, created_at, updated_at) VALUES (${sqlVal(localOwnerUserId)}, ${sqlVal(localOwnerEmail)}, ${sqlVal(localOwnerHash)}, ${sqlVal(`${prodTenant.business_name} (Local Test Owner)`)}, '', 0, 0, NULL, 'active', ${sqlVal(nowIso)}, ${sqlVal(nowIso)});`
    );
    sqlLines.push(
      `INSERT INTO memberships (id, user_id, tenant_id, role_id, custom_permissions_json, status, invited_by_user_id, created_at, updated_at) VALUES (${sqlVal(localMembershipId)}, ${sqlVal(localOwnerUserId)}, ${tenantIdSql}, 'store_owner', NULL, 'active', NULL, ${sqlVal(nowIso)}, ${sqlVal(nowIso)});`
    );

    sqlLines.push("COMMIT;");

    const tmpSqlDir = fs.mkdtempSync(path.join(os.tmpdir(), "wb-clone-sql-"));
    const tmpSqlFile = path.join(tmpSqlDir, "import.sql");
    fs.writeFileSync(tmpSqlFile, sqlLines.join("\n"), { encoding: "utf8", mode: 0o600 });

    try {
      executor.executeLocalSqlFile({ sqlFilePath: tmpSqlFile, persistDir: localPersistDir });
    } finally {
      fs.rmSync(tmpSqlDir, { recursive: true, force: true });
    }

    // 10. Post-Import Verification
    const fkViolations = executor.queryD1Json({
      target: "local",
      sql: "PRAGMA foreign_key_check;",
      persistDir: localPersistDir,
    });
    if (fkViolations.length > 0) {
      throw new Error(`Post-import foreign key check failed (${fkViolations.length} violation(s)).`);
    }

    const postIntegrity = executor.queryD1Json<{ integrity_check?: string }>({
      target: "local",
      sql: "PRAGMA integrity_check;",
      persistDir: localPersistDir,
    });
    if (postIntegrity[0]?.integrity_check !== "ok") {
      throw new Error("Post-import SQLite integrity check failed.");
    }

    const verifyTenant = executor.queryD1Json<{ id: string; slug: string }>({
      target: "local",
      sql: `SELECT id, slug FROM tenants WHERE id = ${tenantIdSql} AND slug = ${sqlVal(prodTenant.slug)} LIMIT 1`,
      persistDir: localPersistDir,
    });
    if (!verifyTenant[0]) {
      throw new Error("Post-import verification could not locate cloned tenant row.");
    }

    const countInLocal = (tbl: string) =>
      Number(
        executor.queryD1Json<{ c: number }>({
          target: "local",
          sql: `SELECT COUNT(*) AS c FROM ${tbl} WHERE tenant_id = ${tenantIdSql}`,
          persistDir: localPersistDir,
        })[0]?.c ?? 0
      );

    const counts = {
      settings: countInLocal("tenant_settings"),
      subscriptions: countInLocal("subscriptions"),
      categories: countInLocal("categories"),
      products: countInLocal("products"),
      productImages: countInLocal("product_images"),
      inventory: countInLocal("inventory"),
    };

    log("\n=== Clone Completed & Verified ===");
    log(`Tenant Verified:  ${verifyTenant[0].slug} (${verifyTenant[0].id})`);
    log(`Backup Saved:     ${backupPath}`);
    log(`Local Owner:      ${localOwnerEmail} (store_owner, local only; zero emails sent)`);

    let localOwnerPasswordShown = false;
    if (localOwnerPasswordGenerated) {
      if (isTTY) {
        log(`One-Time Pass:    ${localOwnerPassword} (interactive terminal only; not logged to disk)`);
        localOwnerPasswordShown = true;
      } else {
        log("Local Password:   Auto-generated securely (suppressed in non-TTY output; use --prompt-owner-password interactively)");
      }
    } else {
      log("Local Password:   Set via hidden interactive prompt (never printed or logged)");
    }

    return {
      dryRun: false,
      tenantId: prodTenant.id,
      tenantSlug: prodTenant.slug,
      businessName: prodTenant.business_name,
      packageId: prodTenant.package_id,
      backupPath,
      localOwnerEmail,
      localOwnerPasswordShown,
      counts,
      copiedMediaKeys: Array.from(copiedMediaKeys),
      newlyCreatedMediaKeys,
      mediaFailures,
      sanitizationNotes: Array.from(new Set(sanitizationNotes)),
      rolledBack,
    };
  } catch (err) {
    rollbackLocalChanges(err instanceof Error ? err.message : String(err));
    throw err;
  } finally {
    fs.rmSync(r2BackupDir, { recursive: true, force: true });
  }
}
