import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import test from "node:test";
import { eq } from "drizzle-orm";
import { createDb } from "../backend/src/database/index.ts";
import { sessions, tenants, users } from "../backend/src/database/schema.ts";
import { getPackageEntitlements, lookupTenantDomainOutcome } from "../backend/src/database/tenant.ts";
import { SESSION_COOKIE_NAME } from "../backend/src/auth/cookies.ts";
import { generateTotpCode, hashPassword } from "../backend/src/auth/crypto.ts";
import { CSRF_HEADER_NAME } from "../backend/src/auth/csrf.ts";
import { createInMemoryRateLimitStore } from "../backend/src/auth/rate-limit.ts";
import {
  handleLogin,
  handleSuperAdminMfaEnroll,
  handleSuperAdminMfaVerify,
} from "../backend/src/auth/service.ts";
import { getHostConfigFromEnv } from "../backend/src/middleware/host-classifier.ts";
import { createCustomHostnameAdapter } from "../backend/src/services/super-admin/custom-hostnames.ts";
import {
  addSuperAdminDomain,
  createSuperAdminTenant,
  getSuperAdminOverview,
  getSuperAdminPlatformSettings,
  getSuperAdminSessionContext,
  listSuperAdminAuditLogs,
  listSuperAdminDomains,
  listSuperAdminPackages,
  listSuperAdminSubscriptions,
  listSuperAdminTenants,
  listSuperAdminUsers,
  removeSuperAdminDomain,
  updateSuperAdminPackage,
  updateSuperAdminPlatformSettings,
  updateSuperAdminSubscription,
  updateSuperAdminTenant,
  updateSuperAdminUser,
  upsertSuperAdminMembership,
  verifySuperAdminDomain,
} from "../backend/src/services/super-admin/service.ts";

const TEST_HOSTS = getHostConfigFromEnv({
  PLATFORM_PRIMARY_HOSTS: "platform.ourdomain.com",
  PLATFORM_DEMO_HOSTS: "demo.ourdomain.com",
  PLATFORM_ROOT_DOMAIN: "platform.ourdomain.com",
  NEXT_PUBLIC_APP_MODE: "demo",
});

const TEST_MFA_KEY = "test_super_admin_mfa_aes256_gcm_32b!";

function setupSuperAdminDb() {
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

  return createDb(d1);
}

function extractCookieToken(setCookie: string): string {
  const prefix = `${SESSION_COOKIE_NAME}=`;
  assert.ok(setCookie.startsWith(prefix));
  return decodeURIComponent(setCookie.slice(prefix.length).split(";")[0]);
}

function authHeaders(origin: string, cookie: string, csrf?: string) {
  const h = new Headers({ origin, cookie: `${SESSION_COOKIE_NAME}=${cookie}` });
  if (csrf) h.set(CSRF_HEADER_NAME, csrf);
  return h;
}

test("Super Admin MFA flow, non-admin rejection, tenant/domain/package/user lifecycle, and audit pagination", async () => {
  const db = setupSuperAdminDb();
  const rateLimitStore = createInMemoryRateLimitStore();
  const resolveTenantByHost = (h: string) => lookupTenantDomainOutcome(db, h);
  const passHash = await hashPassword("PlatformRoot#2026");

  await db.insert(users).values([
    {
      id: "usr_super",
      email: "root@ourdomain.com",
      passwordHash: passHash,
      fullName: "Platform Founder",
      isPlatformAdmin: true,
      status: "active",
    },
    {
      id: "usr_store_owner",
      email: "owner@shop.example",
      passwordHash: passHash,
      fullName: "Boutique Owner",
      isPlatformAdmin: false,
      status: "active",
    },
  ]);

  // 1. Login as Super Admin -> requires MFA verification before accessing stats
  const loginRes = await handleLogin(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/login",
      headers: new Headers({ origin: "https://platform.ourdomain.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
      rateLimitStore,
    },
    { email: "root@ourdomain.com", password: "PlatformRoot#2026", portal: "platform_admin" }
  );
  assert.equal(loginRes.status, 200);
  let superCookie = extractCookieToken(loginRes.setCookie!);
  let superCsrf = String(loginRes.body.csrfToken);

  const ctxPreMfa = await getSuperAdminSessionContext({
    db,
    requestUrl: "https://platform.ourdomain.com/api/super-admin/context",
    headers: authHeaders("https://platform.ourdomain.com", superCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(ctxPreMfa.body.authenticated, true);
  assert.equal(ctxPreMfa.body.mfaVerified, false);

  const blockedPreMfa = await getSuperAdminOverview({
    db,
    requestUrl: "https://platform.ourdomain.com/api/super-admin/overview",
    headers: authHeaders("https://platform.ourdomain.com", superCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(blockedPreMfa.status, 403);
  assert.equal(blockedPreMfa.body.code, "MFA_REQUIRED");

  // Enroll + Verify MFA
  const enroll = await handleSuperAdminMfaEnroll({
    db,
    requestUrl: "https://platform.ourdomain.com/api/auth/mfa/enroll",
    headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
    mfaEncryptionKey: TEST_MFA_KEY,
  });
  const secretMatch = String(enroll.body.otpAuthUri).match(/secret=([A-Z2-7]+)/);
  assert.ok(secretMatch);
  const totp = await generateTotpCode(secretMatch[1]);

  const verify = await handleSuperAdminMfaVerify(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/auth/mfa/verify",
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
      rateLimitStore,
      mfaEncryptionKey: TEST_MFA_KEY,
    },
    { code: totp }
  );
  assert.equal(verify.status, 200);
  superCookie = extractCookieToken(verify.setCookie!);
  superCsrf = String(verify.body.csrfToken);

  // 2. Non-admin & store owner requests to /api/super-admin/* fail closed
  const nonAdminCtx = await getSuperAdminSessionContext({
    db,
    requestUrl: "https://shop-a.com/api/super-admin/context",
    headers: new Headers(),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(nonAdminCtx.status, 403);

  const nonAdminOverview = await getSuperAdminOverview({
    db,
    requestUrl: "https://platform.ourdomain.com/api/super-admin/overview",
    headers: new Headers({ origin: "https://platform.ourdomain.com" }),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(nonAdminOverview.status, 401);

  // 3. Create Tenant + assign Store Owner membership + Add & Verify Custom Domain (dry-run adapter)
  const createTenantRes = await createSuperAdminTenant(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/tenants",
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { businessName: "Vastra Couture", industryType: "clothing", packageId: "business" }
  );
  assert.equal(createTenantRes.status, 201);
  const tenantId = (createTenantRes.body.tenant as { id: string }).id;

  const assignMemRes = await upsertSuperAdminMembership(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/memberships",
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { email: "owner@shop.example", tenantId, roleId: "store_owner" }
  );
  assert.equal(assignMemRes.status, 200);

  // Reject claiming reserved platform/demo domain
  const adapter = createCustomHostnameAdapter();
  const reservedDom = await addSuperAdminDomain(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/domains",
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { tenantId, hostname: "platform.ourdomain.com" },
    adapter
  );
  assert.equal(reservedDom.status, 400);

  const addDom = await addSuperAdminDomain(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/domains",
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { tenantId, hostname: "vastra.example.com", isPrimary: true },
    adapter
  );
  assert.equal(addDom.status, 201);
  const domObj = addDom.body.domain as { id: string; verificationToken: string; verificationStatus: string };
  assert.equal(domObj.verificationStatus, "pending");

  // Pending domain must NOT resolve traffic yet
  assert.deepEqual(await resolveTenantByHost("vastra.example.com"), { status: "unverified" });

  // Wrong proof fails 400
  const wrongVerify = await verifySuperAdminDomain(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/domains/" + domObj.id,
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    domObj.id,
    { verificationToken: "wrong-token" },
    adapter
  );
  assert.equal(wrongVerify.status, 400);

  // Exact TXT token verifies domain -> storefront resolves verified_active!
  const goodVerify = await verifySuperAdminDomain(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/domains/" + domObj.id,
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "POST",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    domObj.id,
    { verificationToken: domObj.verificationToken },
    adapter
  );
  assert.equal(goodVerify.status, 200);
  const liveResolve = await resolveTenantByHost("vastra.example.com");
  assert.equal(liveResolve.status, "verified_active");

  // 4. Tenant suspension immediately blocks hostname resolution; archiving requires confirmSlug
  const badArchive = await updateSuperAdminTenant(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/tenants/" + tenantId,
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "PATCH",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    tenantId,
    { status: "archived" }
  );
  assert.equal(badArchive.status, 400);
  assert.equal(badArchive.body.code, "CONFIRMATION_REQUIRED");

  const suspendRes = await updateSuperAdminTenant(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/tenants/" + tenantId,
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "PATCH",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    tenantId,
    { status: "suspended" }
  );
  assert.equal(suspendRes.status, 200);
  assert.deepEqual(await resolveTenantByHost("vastra.example.com"), { status: "suspended" });

  // 5. Package & feature updates validate keys/quotas and apply server-side immediately
  const badFeature = await updateSuperAdminPackage(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/packages",
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "PUT",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    "starter",
    { enabledFeatures: ["nonexistentHackFeature"] }
  );
  assert.equal(badFeature.status, 400);

  const okPkgUpdate = await updateSuperAdminPackage(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/packages",
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "PUT",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    "starter",
    { monthlyPriceInr: 600, enabledFeatures: ["standardHomepage", "productCatalogue", "wishlist"] }
  );
  assert.equal(okPkgUpdate.status, 200);
  const refreshedBasicEnt = await getPackageEntitlements(db, "starter");
  assert.equal(refreshedBasicEnt.has("wishlist"), true);

  // 6. Super Admin self-protection + disabling store owner revokes active store sessions
  const selfDemote = await updateSuperAdminUser(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/users/usr_super",
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "PATCH",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    "usr_super",
    { isPlatformAdmin: false }
  );
  assert.equal(selfDemote.status, 400);

  // Reactivate tenant so store owner can log in first, then disable owner and verify session revocation
  await db.update(tenants).set({ status: "active" }).where(eq(tenants.id, tenantId));
  const ownerLogin = await handleLogin(
    {
      db,
      requestUrl: "https://vastra.example.com/api/auth/login",
      headers: new Headers({ origin: "https://vastra.example.com" }),
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
      rateLimitStore,
    },
    { email: "owner@shop.example", password: "PlatformRoot#2026" }
  );
  assert.equal(ownerLogin.status, 200);

  const disableOwner = await updateSuperAdminUser(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/users/usr_store_owner",
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "PATCH",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    "usr_store_owner",
    { status: "disabled" }
  );
  assert.equal(disableOwner.status, 200);
  const ownerSessions = await db.select().from(sessions).where(eq(sessions.userId, "usr_store_owner"));
  assert.ok(ownerSessions.every((s) => s.revokedAt !== null));

  // 7. Subscriptions, Platform Settings, Overview, List Views, Remove Domain & Audit Logs Pagination
  const subsRes = await listSuperAdminSubscriptions({
    db,
    requestUrl: "https://platform.ourdomain.com/api/super-admin/subscriptions",
    headers: authHeaders("https://platform.ourdomain.com", superCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  const subId = (subsRes.body.items as Array<{ id: string }>)[0].id;
  const updSub = await updateSuperAdminSubscription(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/subscriptions",
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "PATCH",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { id: subId, status: "past_due", notes: "Pending renewal" }
  );
  assert.equal(updSub.status, 200);

  const updSettings = await updateSuperAdminPlatformSettings(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/settings",
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "PUT",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    { brandName: "Atelier Multi-Tenant SaaS", supportEmail: "ops@ateliercommerce.example" }
  );
  assert.equal(updSettings.status, 200);

  const delDom = await removeSuperAdminDomain(
    {
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/domains/" + domObj.id,
      headers: authHeaders("https://platform.ourdomain.com", superCookie, superCsrf),
      method: "DELETE",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    },
    domObj.id,
    adapter
  );
  assert.equal(delDom.status, 200);

  const overview = await getSuperAdminOverview({
    db,
    requestUrl: "https://platform.ourdomain.com/api/super-admin/overview",
    headers: authHeaders("https://platform.ourdomain.com", superCookie),
    method: "GET",
    hostConfig: TEST_HOSTS,
    resolveTenantByHost,
  });
  assert.equal(overview.status, 200);
  assert.equal((overview.body.stats as { totalTenants: number }).totalTenants, 1);

  const [tList, dList, uList, pList, cfgGet, auditPage1] = await Promise.all([
    listSuperAdminTenants({
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/tenants",
      headers: authHeaders("https://platform.ourdomain.com", superCookie),
      method: "GET",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    }),
    listSuperAdminDomains({
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/domains",
      headers: authHeaders("https://platform.ourdomain.com", superCookie),
      method: "GET",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    }),
    listSuperAdminUsers({
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/users",
      headers: authHeaders("https://platform.ourdomain.com", superCookie),
      method: "GET",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    }),
    listSuperAdminPackages({
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/packages",
      headers: authHeaders("https://platform.ourdomain.com", superCookie),
      method: "GET",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    }),
    getSuperAdminPlatformSettings({
      db,
      requestUrl: "https://platform.ourdomain.com/api/super-admin/settings",
      headers: authHeaders("https://platform.ourdomain.com", superCookie),
      method: "GET",
      hostConfig: TEST_HOSTS,
      resolveTenantByHost,
    }),
    listSuperAdminAuditLogs(
      {
        db,
        requestUrl: "https://platform.ourdomain.com/api/super-admin/audit-logs",
        headers: authHeaders("https://platform.ourdomain.com", superCookie),
        method: "GET",
        hostConfig: TEST_HOSTS,
        resolveTenantByHost,
      },
      { scope: "platform", page: 1, pageSize: 5 }
    ),
  ]);

  assert.equal(tList.status, 200);
  assert.equal(dList.status, 200);
  assert.equal(uList.status, 200);
  assert.equal(pList.status, 200);
  assert.equal(cfgGet.status, 200);
  assert.equal(auditPage1.status, 200);
  assert.ok((auditPage1.body.total as number) >= 5);
  assert.equal((auditPage1.body.items as unknown[]).length, 5);
});
