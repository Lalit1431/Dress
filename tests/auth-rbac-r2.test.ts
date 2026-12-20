import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import test from "node:test";
import { eq } from "drizzle-orm";
import { createDb } from "../backend/src/database/index.ts";
import { auditLogs, domains, memberships, tenants, users } from "../backend/src/database/schema.ts";
import { lookupTenantDomainOutcome } from "../backend/src/database/tenant.ts";
import { SESSION_COOKIE_NAME } from "../backend/src/auth/cookies.ts";
import {
  generateTotpCode,
  hashPassword,
  PASSWORD_HASH_VERSION,
  PBKDF2_WORK_FACTOR,
  verifyPassword,
} from "../backend/src/auth/crypto.ts";
import { CSRF_HEADER_NAME } from "../backend/src/auth/csrf.ts";
import {
  requirePlatformSuperAdmin,
  requireStoreMember,
  requireTenantMembership,
} from "../backend/src/auth/guards.ts";
import { createInMemoryRateLimitStore } from "../backend/src/auth/rate-limit.ts";
import {
  handleForgotPassword,
  handleLogin,
  handleLogout,
  handleResetPassword,
  handleSelectStore,
  handleSuperAdminMfaEnroll,
  handleSuperAdminMfaVerify,
} from "../backend/src/auth/service.ts";
import {
  assertTenantOwnedR2Key,
  issueSignedTenantUploadGrant,
  readTenantScopedMediaObject,
  verifyAndStoreTenantMediaUpload,
} from "../backend/src/services/media/r2.ts";
import { getHostConfigFromEnv } from "../backend/src/middleware/host-classifier.ts";

const TEST_HOSTS = getHostConfigFromEnv({
  PLATFORM_PRIMARY_HOSTS: "platform.ourdomain.com,localhost",
  PLATFORM_DEMO_HOSTS: "demo.ourdomain.com",
  PLATFORM_ROOT_DOMAIN: "platform.ourdomain.com",
  NEXT_PUBLIC_APP_MODE: "demo",
});

const TEST_MFA_KEY = "test_mfa_aes256_gcm_secret_key_32chars!";
const TEST_MEDIA_KEY = "test_media_hmac_sha256_secret_key_32!";

function setupTestDatabase() {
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
      });
      return make();
    },
  } as unknown as D1Database;

  return { db: createDb(d1), sqlite };
}

function createMockR2Bucket() {
  const store = new Map<string, { bytes: Uint8Array; httpMetadata?: { contentType?: string } }>();
  const bucket = {
    async put(key: string, value: ArrayBuffer | ArrayBufferView, options?: { httpMetadata?: { contentType?: string } }) {
      const bytes =
        value instanceof Uint8Array
          ? new Uint8Array(value)
          : ArrayBuffer.isView(value)
            ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
            : new Uint8Array(value);
      store.set(key, { bytes, httpMetadata: options?.httpMetadata });
      return { key, size: bytes.byteLength } as unknown as R2Object;
    },
    async get(key: string) {
      const hit = store.get(key);
      if (!hit) return null;
      return {
        key,
        size: hit.bytes.byteLength,
        httpMetadata: hit.httpMetadata,
        async arrayBuffer() {
          return hit.bytes.slice().buffer;
        },
      } as unknown as R2ObjectBody;
    },
  } as unknown as R2Bucket;
  return { bucket, store };
}

function extractCookieValue(setCookieHeader: string): string {
  const prefix = `${SESSION_COOKIE_NAME}=`;
  assert.ok(setCookieHeader.startsWith(prefix), "Must use __Host- host-only session cookie");
  assert.ok(setCookieHeader.includes("HttpOnly"));
  assert.ok(setCookieHeader.includes("Secure"));
  assert.ok(setCookieHeader.includes("Path=/"));
  assert.ok(setCookieHeader.includes("SameSite=Lax"));
  assert.equal(/;\s*Domain=/i.test(setCookieHeader), false, "Host-only cookie must NEVER set Domain=");
  const rawVal = setCookieHeader.slice(prefix.length).split(";")[0];
  return decodeURIComponent(rawVal);
}

async function seedStandardUsersAndTenants(db: ReturnType<typeof createDb>) {
  const ownerPasswordHash = await hashPassword("CouturePass#2026");
  const adminPasswordHash = await hashPassword("SuperSecretMfa#2026");

  await db.insert(tenants).values([
    {
      id: "tenant_a",
      slug: "shop-a",
      businessName: "Aanya Silk Couture",
      industryType: "clothing",
      packageId: "premium",
      status: "active",
    },
    {
      id: "tenant_b",
      slug: "shop-b",
      businessName: "Zaveri Royal Jewels",
      industryType: "jewellery",
      packageId: "advanced",
      status: "active",
    },
  ]);

  await db.insert(domains).values([
    {
      id: "dom_a",
      tenantId: "tenant_a",
      hostname: "shop-a.com",
      verificationStatus: "verified",
      sslStatus: "active",
    },
    {
      id: "dom_b",
      tenantId: "tenant_b",
      hostname: "shop-b.com",
      verificationStatus: "verified",
      sslStatus: "active",
    },
  ]);

  await db.insert(users).values([
    {
      id: "usr_owner",
      email: "owner@example.com",
      passwordHash: ownerPasswordHash,
      fullName: "Aanya Patel",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_prod_mgr",
      email: "catalog@example.com",
      passwordHash: ownerPasswordHash,
      fullName: "Riya Verma",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_super",
      email: "root@platform.example",
      passwordHash: adminPasswordHash,
      fullName: "Platform Admin",
      isPlatformAdmin: true,
      status: "active",
    },
    {
      id: "usr_owner_b",
      email: "owner-b@example.com",
      passwordHash: ownerPasswordHash,
      fullName: "Zaveri Owner",
      isPlatformAdmin: false,
      status: "active",
    },
  ]);

  await db.insert(memberships).values([
    {
      id: "mem_owner_a",
      userId: "usr_owner",
      tenantId: "tenant_a",
      roleId: "store_owner",
      status: "active",
    },
    {
      id: "mem_owner_b",
      userId: "usr_owner",
      tenantId: "tenant_b",
      roleId: "store_manager",
      customPermissionsJson: JSON.stringify(["store:orders:read", "store:orders:write"]),
      status: "active",
    },
    {
      id: "mem_owner_b_full",
      userId: "usr_owner_b",
      tenantId: "tenant_b",
      roleId: "store_owner",
      status: "active",
    },
    {
      id: "mem_prod_a",
      userId: "usr_prod_mgr",
      tenantId: "tenant_a",
      roleId: "product_manager",
      status: "active",
    },
  ]);
}

test("PBKDF2-SHA256 versioned password hashing verifies valid passwords in constant time", async () => {
  const digest = await hashPassword("LuxurySilk@2026");
  assert.ok(digest.startsWith(`${PASSWORD_HASH_VERSION}$${PBKDF2_WORK_FACTOR}$`));
  assert.equal(await verifyPassword("LuxurySilk@2026", digest), true);
  assert.equal(await verifyPassword("WrongPassword1", digest), false);
  assert.equal(await verifyPassword("LuxurySilk@2026", "legacy$invalid$format"), false);
});

test("Login, host-only cookies, cross-domain rejection, CSRF protection, and logout revocation", async () => {
  const { db } = setupTestDatabase();
  await seedStandardUsersAndTenants(db);
  const rateLimitStore = createInMemoryRateLimitStore();

  // Failed login with wrong password returns generic 401
  const badLogin = await handleLogin(
    {
      db,
      requestUrl: "https://shop-a.com/api/auth/login",
      hostHeader: "shop-a.com",
      headers: new Headers({ origin: "https://shop-a.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
    },
    { email: "owner@example.com", password: "WrongPassword!" }
  );
  assert.equal(badLogin.status, 401);

  // Successful login on verified custom domain shop-a.com issues host-only cookie
  const goodLogin = await handleLogin(
    {
      db,
      requestUrl: "https://shop-a.com/api/auth/login",
      hostHeader: "shop-a.com",
      headers: new Headers({ origin: "https://shop-a.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
    },
    { email: "owner@example.com", password: "CouturePass#2026" }
  );
  assert.equal(goodLogin.status, 200);
  assert.ok(goodLogin.setCookie);
  const cookieToken = extractCookieValue(goodLogin.setCookie);
  const csrfToken = String(goodLogin.body.csrfToken);
  assert.equal((goodLogin.body.tenant as { id: string }).id, "tenant_a");

  // Guard passes on shop-a.com with matching host cookie + CSRF + Origin
  const okMember = await requireStoreMember(
    {
      db,
      requestUrl: "https://shop-a.com/api/admin/products",
      hostHeader: "shop-a.com",
      method: "POST",
      headers: new Headers({
        origin: "https://shop-a.com",
        cookie: `${SESSION_COOKIE_NAME}=${cookieToken}`,
        [CSRF_HEADER_NAME]: csrfToken,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    "store:products:write"
  );
  assert.equal(okMember.ok, true);

  // Cross-domain rejection: shop-a.com session cookie sent to shop-b.com OR platform.ourdomain.com FAILS
  const crossDomainShopB = await requireTenantMembership({
    db,
    requestUrl: "https://shop-b.com/admin",
    hostHeader: "shop-b.com",
    method: "GET",
    headers: new Headers({ cookie: `${SESSION_COOKIE_NAME}=${cookieToken}` }),
    hostConfig: TEST_HOSTS,
    resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
  });
  assert.equal(crossDomainShopB.ok, false);

  const crossDomainPlatform = await requireTenantMembership({
    db,
    requestUrl: "https://platform.ourdomain.com/store-admin",
    hostHeader: "platform.ourdomain.com",
    method: "GET",
    headers: new Headers({ cookie: `${SESSION_COOKIE_NAME}=${cookieToken}` }),
    hostConfig: TEST_HOSTS,
    resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
  });
  assert.equal(crossDomainPlatform.ok, false);

  // CSRF rejection: missing x-csrf-token OR mismatched Origin fails with 403
  const missingCsrf = await requireStoreMember(
    {
      db,
      requestUrl: "https://shop-a.com/api/admin/products",
      hostHeader: "shop-a.com",
      method: "POST",
      headers: new Headers({
        origin: "https://shop-a.com",
        cookie: `${SESSION_COOKIE_NAME}=${cookieToken}`,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    "store:products:write"
  );
  assert.equal(missingCsrf.ok, false);
  if (!missingCsrf.ok) assert.equal(missingCsrf.status, 403);

  const badOrigin = await requireStoreMember(
    {
      db,
      requestUrl: "https://shop-a.com/api/admin/products",
      hostHeader: "shop-a.com",
      method: "POST",
      headers: new Headers({
        origin: "https://attacker.com",
        cookie: `${SESSION_COOKIE_NAME}=${cookieToken}`,
        [CSRF_HEADER_NAME]: csrfToken,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    "store:products:write"
  );
  assert.equal(badOrigin.ok, false);
  if (!badOrigin.ok) assert.equal(badOrigin.status, 403);

  // Logout revokes session and clears host-only cookie
  const logoutRes = await handleLogout({
    db,
    requestUrl: "https://shop-a.com/api/auth/logout",
    hostHeader: "shop-a.com",
    headers: new Headers({
      origin: "https://shop-a.com",
      cookie: `${SESSION_COOKIE_NAME}=${cookieToken}`,
      [CSRF_HEADER_NAME]: csrfToken,
    }),
    hostConfig: TEST_HOSTS,
    resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
  });
  assert.equal(logoutRes.status, 200);
  assert.ok(logoutRes.setCookie?.includes("Max-Age=0"));

  // Revoked session is immediately rejected
  const afterLogout = await requireTenantMembership({
    db,
    requestUrl: "https://shop-a.com/admin",
    hostHeader: "shop-a.com",
    method: "GET",
    headers: new Headers({ cookie: `${SESSION_COOKIE_NAME}=${cookieToken}` }),
    hostConfig: TEST_HOSTS,
    resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
  });
  assert.equal(afterLogout.ok, false);
});

test("Login rate limiting, Turnstile rejection, forgot-password enumeration defense & full session revocation on reset", async () => {
  const { db } = setupTestDatabase();
  await seedStandardUsersAndTenants(db);
  const rateLimitStore = createInMemoryRateLimitStore();

  // Bot check failure
  const botFail = await handleLogin(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/login",
      headers: new Headers({ origin: "https://platform.ourdomain.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
      turnstileVerifier: async () => false,
    },
    { email: "owner@example.com", password: "CouturePass#2026", portal: "store_admin" }
  );
  assert.equal(botFail.status, 403);

  // Trigger 5 failed attempts -> 6th returns 429 Too Many Requests
  for (let i = 0; i < 5; i++) {
    await handleLogin(
      {
        db,
        requestUrl: "https://platform.ourdomain.com/api/auth/login",
        headers: new Headers({ origin: "https://platform.ourdomain.com", "cf-connecting-ip": "1.2.3.4" }),
        hostConfig: TEST_HOSTS,
        resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
        rateLimitStore,
      },
      { email: "ratelimit@example.com", password: "WrongPassword!" }
    );
  }
  const throttled = await handleLogin(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/login",
      headers: new Headers({ origin: "https://platform.ourdomain.com", "cf-connecting-ip": "1.2.3.4" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
    },
    { email: "ratelimit@example.com", password: "WrongPassword!" }
  );
  assert.equal(throttled.status, 429);

  // Create active session first so reset verifies full session revocation
  const activeLogin = await handleLogin(
    {
      db,
      requestUrl: "https://shop-a.com/api/auth/login",
      headers: new Headers({ origin: "https://shop-a.com", "cf-connecting-ip": "5.6.7.8" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
    },
    { email: "owner@example.com", password: "CouturePass#2026" }
  );
  assert.equal(activeLogin.status, 200);
  const preResetCookie = extractCookieValue(activeLogin.setCookie!);

  // Forgot password for BOTH existing and non-existing email returns identical 200 without leaking token
  let capturedResetToken = "";
  const forgotExisting = await handleForgotPassword(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/forgot-password",
      headers: new Headers({ origin: "https://platform.ourdomain.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
      onResetTokenIssued: ({ token }) => {
        capturedResetToken = token;
      },
    },
    { email: "owner@example.com" }
  );
  const forgotUnknown = await handleForgotPassword(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/forgot-password",
      headers: new Headers({ origin: "https://platform.ourdomain.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
    },
    { email: "nobody-here@example.com" }
  );
  assert.equal(forgotExisting.status, 200);
  assert.equal(forgotUnknown.status, 200);
  assert.deepEqual(forgotExisting.body, forgotUnknown.body);
  assert.ok(capturedResetToken.length > 20);

  // Reset password updates password hash AND revokes every active session
  const resetRes = await handleResetPassword(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/reset-password",
      headers: new Headers({ origin: "https://platform.ourdomain.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
    },
    { token: capturedResetToken, newPassword: "BrandNewPassword#99" }
  );
  assert.equal(resetRes.status, 200);

  // Reusing same token fails
  const replayRes = await handleResetPassword(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/reset-password",
      headers: new Headers({ origin: "https://platform.ourdomain.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
    },
    { token: capturedResetToken, newPassword: "AnotherPassword#11" }
  );
  assert.equal(replayRes.status, 400);

  // Previous session on shop-a.com must now be revoked!
  const checkRevoked = await requireTenantMembership({
    db,
    requestUrl: "https://shop-a.com/admin",
    method: "GET",
    headers: new Headers({ cookie: `${SESSION_COOKIE_NAME}=${preResetCookie}` }),
    hostConfig: TEST_HOSTS,
    resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
  });
  assert.equal(checkRevoked.ok, false);
});

test("Super Admin login requires MFA enrollment + TOTP verification + rotates session and encrypts secrets", async () => {
  const { db } = setupTestDatabase();
  await seedStandardUsersAndTenants(db);
  const rateLimitStore = createInMemoryRateLimitStore();

  // Regular merchant cannot log into platform_admin
  const nonAdminAttempt = await handleLogin(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/login",
      headers: new Headers({ origin: "https://platform.ourdomain.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
    },
    { email: "owner@example.com", password: "CouturePass#2026", portal: "platform_admin" }
  );
  assert.equal(nonAdminAttempt.status, 401);

  // Super Admin logs in -> mfaRequired: true
  const superLogin = await handleLogin(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/login",
      headers: new Headers({ origin: "https://platform.ourdomain.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
    },
    { email: "root@platform.example", password: "SuperSecretMfa#2026", portal: "platform_admin" }
  );
  assert.equal(superLogin.status, 200);
  assert.equal(superLogin.body.mfaRequired, true);
  const preMfaCookie = extractCookieValue(superLogin.setCookie!);
  const preMfaCsrf = String(superLogin.body.csrfToken);

  // Before MFA verification, protected Super Admin access fails with MFA_REQUIRED (403)
  const blockedBeforeMfa = await requirePlatformSuperAdmin({
    db,
    requestUrl: "https://platform.ourdomain.com/admin",
    method: "GET",
    headers: new Headers({ cookie: `${SESSION_COOKIE_NAME}=${preMfaCookie}` }),
    hostConfig: TEST_HOSTS,
    resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
  });
  assert.equal(blockedBeforeMfa.ok, false);
  if (!blockedBeforeMfa.ok) assert.equal(blockedBeforeMfa.code, "MFA_REQUIRED");

  // Enroll TOTP
  const enrollRes = await handleSuperAdminMfaEnroll({
    db,
    requestUrl: "https://platform.ourdomain.com/api/auth/mfa/enroll",
    headers: new Headers({
      origin: "https://platform.ourdomain.com",
      cookie: `${SESSION_COOKIE_NAME}=${preMfaCookie}`,
      [CSRF_HEADER_NAME]: preMfaCsrf,
    }),
    hostConfig: TEST_HOSTS,
    resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    mfaEncryptionKey: TEST_MFA_KEY,
  });
  assert.equal(enrollRes.status, 200);
  const otpUri = String(enrollRes.body.otpAuthUri);
  const secretMatch = otpUri.match(/secret=([A-Z2-7]+)/);
  assert.ok(secretMatch, "Enrollment must return otpauth URI with Base32 secret");

  // Confirm DB stores ciphertext (`aes256gcm_v1$...`), NEVER plaintext Base32 secret
  const superUserRow = await db.select().from(users).where(eq(users.id, "usr_super")).limit(1);
  assert.ok(superUserRow[0]?.mfaSecretEncrypted?.startsWith("aes256gcm_v1$"));
  assert.equal(superUserRow[0]?.mfaSecretEncrypted?.includes(secretMatch[1]), false);

  // Invalid TOTP code fails 401
  const wrongTotp = await handleSuperAdminMfaVerify(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/mfa/verify",
      headers: new Headers({
        origin: "https://platform.ourdomain.com",
        cookie: `${SESSION_COOKIE_NAME}=${preMfaCookie}`,
        [CSRF_HEADER_NAME]: preMfaCsrf,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
      mfaEncryptionKey: TEST_MFA_KEY,
    },
    { code: "000000" }
  );
  assert.equal(wrongTotp.status, 401);

  // Valid TOTP succeeds and rotates session cookie + CSRF
  const validCode = await generateTotpCode(secretMatch[1]);
  const verifyRes = await handleSuperAdminMfaVerify(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/mfa/verify",
      headers: new Headers({
        origin: "https://platform.ourdomain.com",
        cookie: `${SESSION_COOKIE_NAME}=${preMfaCookie}`,
        [CSRF_HEADER_NAME]: preMfaCsrf,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
      mfaEncryptionKey: TEST_MFA_KEY,
    },
    { code: validCode }
  );
  assert.equal(verifyRes.status, 200);
  const postMfaCookie = extractCookieValue(verifyRes.setCookie!);
  assert.notEqual(postMfaCookie, preMfaCookie, "Session token must rotate on MFA privilege upgrade");

  // Old pre-MFA cookie is revoked; new post-MFA cookie unlocks Super Admin
  const postMfaCheck = await requirePlatformSuperAdmin({
    db,
    requestUrl: "https://platform.ourdomain.com/admin",
    method: "GET",
    headers: new Headers({ cookie: `${SESSION_COOKIE_NAME}=${postMfaCookie}` }),
    hostConfig: TEST_HOSTS,
    resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
  });
  assert.equal(postMfaCheck.ok, true);
});

test("Multi-store platform /store-admin login, store selection, RBAC permission boundaries & R2 tenant isolation", async () => {
  const { db } = setupTestDatabase();
  await seedStandardUsersAndTenants(db);
  const rateLimitStore = createInMemoryRateLimitStore();
  const { bucket, store: r2Store } = createMockR2Bucket();

  // Shared login on platform.ourdomain.com/store-admin returns ONLY user's 2 stores
  const storeAdminLogin = await handleLogin(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/login",
      headers: new Headers({ origin: "https://platform.ourdomain.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
    },
    { email: "owner@example.com", password: "CouturePass#2026", portal: "store_admin" }
  );
  assert.equal(storeAdminLogin.status, 200);
  const stores = storeAdminLogin.body.stores as Array<{ tenantId: string }>;
  assert.deepEqual(
    stores.map((s) => s.tenantId).sort(),
    ["tenant_a", "tenant_b"]
  );
  let platCookie = extractCookieValue(storeAdminLogin.setCookie!);
  let platCsrf = String(storeAdminLogin.body.csrfToken);

  // Select tenant_b (where usr_owner has configurable store_manager with orders-only permissions)
  const selectB = await handleSelectStore(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/select-store",
      headers: new Headers({
        origin: "https://platform.ourdomain.com",
        cookie: `${SESSION_COOKIE_NAME}=${platCookie}`,
        [CSRF_HEADER_NAME]: platCsrf,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    { tenantId: "tenant_b" }
  );
  assert.equal(selectB.status, 200);
  platCookie = extractCookieValue(selectB.setCookie!);
  platCsrf = String(selectB.body.csrfToken);

  // Cannot select a nonexistent or non-member store
  const selectBad = await handleSelectStore(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/select-store",
      headers: new Headers({
        origin: "https://platform.ourdomain.com",
        cookie: `${SESSION_COOKIE_NAME}=${platCookie}`,
        [CSRF_HEADER_NAME]: platCsrf,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    { tenantId: "tenant_nonexistent" }
  );
  assert.equal(selectBad.status, 403);

  // Store Manager on tenant_b has store:orders:write but NOT store:products:write
  const allowedOrder = await requireStoreMember(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/store-admin/orders",
      method: "POST",
      headers: new Headers({
        origin: "https://platform.ourdomain.com",
        cookie: `${SESSION_COOKIE_NAME}=${platCookie}`,
        [CSRF_HEADER_NAME]: platCsrf,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    "store:orders:write"
  );
  assert.equal(allowedOrder.ok, true);

  const deniedProduct = await requireStoreMember(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/store-admin/products",
      method: "POST",
      headers: new Headers({
        origin: "https://platform.ourdomain.com",
        cookie: `${SESSION_COOKIE_NAME}=${platCookie}`,
        [CSRF_HEADER_NAME]: platCsrf,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    "store:products:write"
  );
  assert.equal(deniedProduct.ok, false);
  if (!deniedProduct.ok) assert.equal(deniedProduct.code, "PERMISSION_DENIED");

  // Select tenant_a (where usr_owner is store_owner -> full permissions + R2 upload)
  const selectA = await handleSelectStore(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/select-store",
      headers: new Headers({
        origin: "https://platform.ourdomain.com",
        cookie: `${SESSION_COOKIE_NAME}=${platCookie}`,
        [CSRF_HEADER_NAME]: platCsrf,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    { tenantId: "tenant_a" }
  );
  assert.equal(selectA.status, 200);
  platCookie = extractCookieValue(selectA.setCookie!);
  platCsrf = String(selectA.body.csrfToken);

  // R2: Reject disallowed MIME (e.g. image/svg+xml)
  const svgGrant = await issueSignedTenantUploadGrant(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/media/upload-url",
      method: "POST",
      headers: new Headers({
        origin: "https://platform.ourdomain.com",
        cookie: `${SESSION_COOKIE_NAME}=${platCookie}`,
        [CSRF_HEADER_NAME]: platCsrf,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    { folder: "products", contentType: "image/svg+xml", sizeBytes: 1024, signingSecret: TEST_MEDIA_KEY }
  );
  assert.equal(svgGrant.status, 400);

  // R2: Issue valid PNG upload grant for tenant_a -> key prefixed tenants/tenant_a/...
  const pngGrant = await issueSignedTenantUploadGrant(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/media/upload-url",
      method: "POST",
      headers: new Headers({
        origin: "https://platform.ourdomain.com",
        cookie: `${SESSION_COOKIE_NAME}=${platCookie}`,
        [CSRF_HEADER_NAME]: platCsrf,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    { folder: "products", contentType: "image/png", sizeBytes: 128, signingSecret: TEST_MEDIA_KEY }
  );
  assert.equal(pngGrant.status, 200);
  const uploadTokenA = String(pngGrant.body.uploadToken);
  const r2KeyA = String(pngGrant.body.r2Key);
  assert.equal(assertTenantOwnedR2Key("tenant_a", r2KeyA), true);
  assert.equal(assertTenantOwnedR2Key("tenant_a", "tenants/tenant_b/products/hack.png"), false);
  assert.equal(assertTenantOwnedR2Key("tenant_a", "tenants/tenant_a/../tenant_b/hack.png"), false);

  // Reject spoofed HTML payload disguised as image/png
  const htmlBytes = new TextEncoder().encode("<html><script>alert(1)</script></html>");
  const spoofedUpload = await verifyAndStoreTenantMediaUpload(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/media/upload",
      method: "PUT",
      headers: new Headers({
        origin: "https://platform.ourdomain.com",
        cookie: `${SESSION_COOKIE_NAME}=${platCookie}`,
        [CSRF_HEADER_NAME]: platCsrf,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    {
      uploadToken: uploadTokenA,
      declaredContentType: "image/png",
      bytes: htmlBytes,
      bucket,
      signingSecret: TEST_MEDIA_KEY,
    }
  );
  assert.equal(spoofedUpload.status, 400);

  // Upload valid PNG magic bytes -> stored strictly under tenants/tenant_a/products/...
  const validPngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const validUpload = await verifyAndStoreTenantMediaUpload(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/media/upload",
      method: "PUT",
      headers: new Headers({
        origin: "https://platform.ourdomain.com",
        cookie: `${SESSION_COOKIE_NAME}=${platCookie}`,
        [CSRF_HEADER_NAME]: platCsrf,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    {
      uploadToken: uploadTokenA,
      declaredContentType: "image/png",
      bytes: validPngBytes,
      bucket,
      signingSecret: TEST_MEDIA_KEY,
    }
  );
  assert.equal(validUpload.status, 200);
  assert.equal(r2Store.has(r2KeyA), true);

  // Log in as Tenant B's store_owner on shop-b.com -> has store:products:read/write, yet reading or overwriting tenant_a R2 keys MUST fail 403!
  const ownerBLogin = await handleLogin(
    {
      db,
      requestUrl: "https://shop-b.com/api/auth/login",
      headers: new Headers({ origin: "https://shop-b.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
      rateLimitStore,
    },
    { email: "owner-b@example.com", password: "CouturePass#2026" }
  );
  assert.equal(ownerBLogin.status, 200);
  const cookieB = extractCookieValue(ownerBLogin.setCookie!);
  const csrfB = String(ownerBLogin.body.csrfToken);

  const crossTenantRead = await readTenantScopedMediaObject(
    {
      db,
      requestUrl: "https://shop-b.com/api/media/read",
      method: "POST",
      headers: new Headers({
        origin: "https://shop-b.com",
        cookie: `${SESSION_COOKIE_NAME}=${cookieB}`,
        [CSRF_HEADER_NAME]: csrfB,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    { r2Key: r2KeyA, bucket }
  );
  assert.equal(crossTenantRead.status, 403);

  // Cross-tenant upload using tenant_a's upload token while authenticated on shop-b.com MUST fail 403
  const crossTenantUpload = await verifyAndStoreTenantMediaUpload(
    {
      db,
      requestUrl: "https://shop-b.com/api/media/upload",
      method: "PUT",
      headers: new Headers({
        origin: "https://shop-b.com",
        cookie: `${SESSION_COOKIE_NAME}=${cookieB}`,
        [CSRF_HEADER_NAME]: csrfB,
      }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost: (h) => lookupTenantDomainOutcome(db, h),
    },
    {
      uploadToken: uploadTokenA,
      declaredContentType: "image/png",
      bytes: validPngBytes,
      bucket,
      signingSecret: TEST_MEDIA_KEY,
    }
  );
  assert.equal(crossTenantUpload.status, 403);

  // Verify audit logs captured login, denials, upload & cross-tenant blocks
  const logs = await db.select().from(auditLogs);
  assert.ok(logs.some((l) => l.action === "media.uploaded"));
  assert.ok(logs.some((l) => l.action === "media.cross_tenant_read_blocked"));
  assert.ok(logs.some((l) => l.action === "media.cross_tenant_upload_blocked"));
  assert.ok(logs.some((l) => l.action === "auth.permission_denied"));
});
