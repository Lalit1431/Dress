import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import worker from "../../backend/src/index.ts";
import { createDb, type AppDatabase } from "../../backend/src/database/index.ts";
import {
  domains,
  memberships,
  sessions,
  tenants,
  users,
} from "../../backend/src/database/schema.ts";
import {
  generateSecureToken,
  hashPassword,
  sha256Base64Url,
} from "../../backend/src/auth/crypto.ts";
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  parseCookieHeader,
} from "../../backend/src/auth/cookies.ts";

export const TEST_MFA_KEY = "test_mfa_aes256_gcm_secret_key_32chars!";
export const TEST_PASSWORD = "StrongPassword!2026";
export const TEST_ALT_PASSWORD = "NewStrongPassword!2026";

export interface MemoryKvStore {
  kv: KVNamespace;
  map: Map<string, string>;
}

export function createMemoryKv(): MemoryKvStore {
  const map = new Map<string, string>();
  const kv = {
    async get(key: string) {
      return map.get(key) ?? null;
    },
    async put(key: string, value: string) {
      map.set(key, value);
    },
    async delete(key: string) {
      map.delete(key);
    },
  } as unknown as KVNamespace;
  return { kv, map };
}

export interface AuthTestContext {
  sqlite: DatabaseSync;
  d1: D1Database;
  db: AppDatabase;
  kvStore: MemoryKvStore;
  env: Record<string, unknown>;
  close: () => void;
}

export function createInMemoryD1(): { sqlite: DatabaseSync; d1: D1Database; db: AppDatabase } {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");

  const migrationsDir = path.join(process.cwd(), "backend", "migrations");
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
        async first(col?: string) {
          const row = stmt.get(...params) as Record<string, unknown> | undefined;
          if (!row) return null;
          return col ? (row[col] ?? null) : row;
        },
      });
      return make([]);
    },
    async batch(statements: Array<{ all: () => Promise<unknown> }>) {
      const results = [];
      for (const s of statements) {
        results.push(await s.all());
      }
      return results;
    },
    async exec(sql: string) {
      sqlite.exec(sql);
      return { count: 0, duration: 0 };
    },
  } as unknown as D1Database;

  return { sqlite, d1, db: createDb(d1) };
}

export async function setupAuthTestContext(
  envOverrides: Record<string, unknown> = {}
): Promise<AuthTestContext> {
  const { sqlite, d1, db } = createInMemoryD1();
  const kvStore = createMemoryKv();
  const passwordHash = await hashPassword(TEST_PASSWORD);

  await db.insert(tenants).values([
    {
      id: "ten_a",
      slug: "tenant-a",
      businessName: "Tenant A Store",
      industryType: "clothing",
      packageId: "business",
      status: "active",
      devStatus: "live",
    },
    {
      id: "ten_b",
      slug: "tenant-b",
      businessName: "Tenant B Store",
      industryType: "jewellery",
      packageId: "starter",
      status: "active",
      devStatus: "live",
    },
    {
      id: "ten_suspended",
      slug: "tenant-suspended",
      businessName: "Suspended Store",
      industryType: "clothing",
      packageId: "starter",
      status: "suspended",
      devStatus: "live",
    },
  ]);

  await db.insert(domains).values([
    {
      id: "dom_a",
      tenantId: "ten_a",
      hostname: "shop-a.example",
      domainType: "custom_domain",
      isPrimary: true,
      verificationStatus: "verified",
      sslStatus: "active",
    },
    {
      id: "dom_b",
      tenantId: "ten_b",
      hostname: "shop-b.example",
      domainType: "custom_domain",
      isPrimary: true,
      verificationStatus: "verified",
      sslStatus: "active",
    },
    {
      id: "dom_susp",
      tenantId: "ten_suspended",
      hostname: "suspended.example",
      domainType: "custom_domain",
      isPrimary: true,
      verificationStatus: "verified",
      sslStatus: "active",
    },
  ]);

  await db.insert(users).values([
    {
      id: "usr_sa",
      email: "superadmin@test.webbharari.in",
      passwordHash,
      fullName: "Synthetic Super Admin",
      isPlatformAdmin: true,
      mfaEnabled: false,
      status: "active",
    },
    {
      id: "usr_owner_a",
      email: "ownera@test.example",
      passwordHash,
      fullName: "Owner A",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_owner_b",
      email: "ownerb@test.example",
      passwordHash,
      fullName: "Owner B",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_multi",
      email: "multi@test.example",
      passwordHash,
      fullName: "Multi Store Owner",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_inactive",
      email: "inactive@test.example",
      passwordHash,
      fullName: "Inactive User",
      isPlatformAdmin: false,
      status: "disabled",
    },
    {
      id: "usr_susp_owner",
      email: "suspowner@test.example",
      passwordHash,
      fullName: "Suspended Tenant Owner",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_inact_mem",
      email: "inactmem@test.example",
      passwordHash,
      fullName: "Inactive Membership Owner",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_no_store",
      email: "nostore@test.example",
      passwordHash,
      fullName: "No Store User",
      isPlatformAdmin: false,
      status: "active",
    },
  ]);

  await db.insert(memberships).values([
    { id: "mem_a", userId: "usr_owner_a", tenantId: "ten_a", roleId: "store_owner", status: "active" },
    { id: "mem_b", userId: "usr_owner_b", tenantId: "ten_b", roleId: "store_owner", status: "active" },
    { id: "mem_ma", userId: "usr_multi", tenantId: "ten_a", roleId: "store_owner", status: "active" },
    { id: "mem_mb", userId: "usr_multi", tenantId: "ten_b", roleId: "store_owner", status: "active" },
    { id: "mem_susp", userId: "usr_susp_owner", tenantId: "ten_suspended", roleId: "store_owner", status: "active" },
    { id: "mem_inact", userId: "usr_inact_mem", tenantId: "ten_a", roleId: "store_owner", status: "suspended" },
  ]);

  // Pre-seed expired & revoked sessions for ownerA
  const expiredRaw = `exp_${generateSecureToken(16)}`;
  const revokedRaw = `rev_${generateSecureToken(16)}`;
  const pastIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const futureIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await db.insert(sessions).values([
    {
      id: "ses_expired",
      userId: "usr_owner_a",
      tokenHash: await sha256Base64Url(expiredRaw),
      host: "api.webbharari.in",
      hostKind: "platform_primary",
      activeTenantId: "ten_a",
      csrfTokenHash: await sha256Base64Url("csrf_exp"),
      mfaVerified: false,
      expiresAt: pastIso,
    },
    {
      id: "ses_revoked",
      userId: "usr_owner_a",
      tokenHash: await sha256Base64Url(revokedRaw),
      host: "api.webbharari.in",
      hostKind: "platform_primary",
      activeTenantId: "ten_a",
      csrfTokenHash: await sha256Base64Url("csrf_rev"),
      mfaVerified: false,
      expiresAt: futureIso,
      revokedAt: pastIso,
    },
  ]);

  const env: Record<string, unknown> = {
    DB: d1,
    TENANT_CACHE: kvStore.kv,
    PLATFORM_PRIMARY_HOSTS:
      "api.webbharari.in,admin.webbharari.in,store-admin.webbharari.in,localhost,127.0.0.1",
    PLATFORM_TENANT_BASE_DOMAIN: "localhost",
    PLATFORM_ROOT_DOMAIN: "localhost:3000",
    SUPER_ADMIN_ORIGIN: "https://admin.webbharari.in",
    STORE_ADMIN_ORIGIN: "https://store-admin.webbharari.in",
    AUTH_MFA_ENCRYPTION_KEY: TEST_MFA_KEY,
    EMAIL_FROM: "webbharari@gmail.com",
    ADMIN_NOTIFICATION_EMAIL: "webbharari@gmail.com",
    ...envOverrides,
  };

  return {
    sqlite,
    d1,
    db,
    kvStore,
    env,
    close: () => sqlite.close(),
  };
}

export interface ParsedAuthCookies {
  sessionToken?: string;
  csrfToken?: string;
  rawSetCookies: string[];
}

export function extractAuthCookies(res: Response): ParsedAuthCookies {
  const rawSetCookies: string[] =
    typeof (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === "function"
      ? (res.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
      : res.headers.get("set-cookie")
        ? [res.headers.get("set-cookie") as string]
        : [];

  let sessionToken: string | undefined;
  let csrfToken: string | undefined;

  for (const headerVal of rawSetCookies) {
    const firstPair = headerVal.split(";")[0] ?? "";
    const parsed = parseCookieHeader(firstPair);
    if (parsed.has(SESSION_COOKIE_NAME)) {
      sessionToken = parsed.get(SESSION_COOKIE_NAME);
    }
    if (parsed.has(CSRF_COOKIE_NAME)) {
      csrfToken = parsed.get(CSRF_COOKIE_NAME);
    }
  }

  return { sessionToken, csrfToken, rawSetCookies };
}

export function buildCookieHeader(sessionToken?: string, csrfToken?: string): string {
  const parts: string[] = [];
  if (sessionToken) parts.push(`${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionToken)}`);
  if (csrfToken) parts.push(`${CSRF_COOKIE_NAME}=${encodeURIComponent(csrfToken)}`);
  return parts.join("; ");
}

export async function callAuthWorker(
  env: Record<string, unknown>,
  pathname: string,
  options: {
    method?: string;
    origin?: string;
    host?: string;
    sessionToken?: string;
    csrfToken?: string;
    body?: unknown;
    rawBody?: string;
    headers?: Record<string, string>;
  } = {}
): Promise<Response> {
  const host = options.host ?? "api.webbharari.in";
  const url = `https://${host}${pathname}`;
  const headers = new Headers(options.headers ?? {});
  headers.set("host", host);
  if (options.origin) {
    headers.set("origin", options.origin);
  }
  const cookieHeader = buildCookieHeader(options.sessionToken, options.csrfToken);
  if (cookieHeader) {
    headers.set("cookie", cookieHeader);
  }
  if (options.csrfToken && !headers.has("x-csrf-token")) {
    headers.set("x-csrf-token", options.csrfToken);
  }
  if (!headers.has("content-type") && (options.body !== undefined || options.rawBody !== undefined)) {
    headers.set("content-type", "application/json");
  }

  const req = new Request(url, {
    method: options.method ?? "POST",
    headers,
    body:
      options.rawBody !== undefined
        ? options.rawBody
        : options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined,
  });

  return worker.fetch(req, env, {} as ExecutionContext);
}

export async function withMockedGlobalFetch<T>(
  mockFn: (input: string | URL | Request, init?: RequestInit) => Promise<Response>,
  fn: () => Promise<T>
): Promise<T> {
  const original = globalThis.fetch;
  globalThis.fetch = mockFn as typeof fetch;
  try {
    return await fn();
  } finally {
    globalThis.fetch = original;
  }
}
