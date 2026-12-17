import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import test from "node:test";
import { NextRequest } from "next/server";
import { createDb } from "../db/index.ts";
import { domains, tenants } from "../db/schema.ts";
import { lookupTenantDomainOutcome } from "../db/tenant.ts";
import {
  classifyHostAndRoute,
  extractTrustedHostname,
  getHostConfigFromEnv,
  normalizeStrictHostname,
  sanitizeSafeRelativeRedirect,
  stripUntrustedRoutingHeaders,
  type TenantLookupOutcome,
} from "../lib/routing/host-classifier.ts";
import { proxy } from "../proxy.ts";

const TEST_HOST_CONFIG = getHostConfigFromEnv({
  PLATFORM_PRIMARY_HOSTS: "platform.ourdomain.com,localhost,127.0.0.1",
  PLATFORM_DEMO_HOSTS: "demo.ourdomain.com,demo.localhost",
  PLATFORM_ROOT_DOMAIN: "platform.ourdomain.com",
  NEXT_PUBLIC_APP_MODE: "demo",
});

function createMockTenantResolver(): (hostname: string) => Promise<TenantLookupOutcome> {
  const table: Record<string, TenantLookupOutcome> = {
    "shop-a.com": {
      status: "verified_active",
      tenant: {
        tenantId: "tenant_a",
        tenantSlug: "shop-a",
        packageId: "basic",
        hostname: "shop-a.com",
      },
    },
    "shop-b.com": {
      status: "verified_active",
      tenant: {
        tenantId: "tenant_b",
        tenantSlug: "shop-b",
        packageId: "premium",
        hostname: "shop-b.com",
      },
    },
    "unverified-shop.com": { status: "unverified" },
    "suspended-shop.com": { status: "suspended" },
  };

  return async (hostname) => table[hostname] ?? { status: "unknown" };
}

test("Platform primary host classifies /admin and /store-admin distinctly without conflicts", async () => {
  const resolveTenantByHost = createMockTenantResolver();

  const superAdminRoot = await classifyHostAndRoute({
    requestUrl: "https://platform.ourdomain.com/admin",
    hostHeader: "platform.ourdomain.com",
    hostConfig: TEST_HOST_CONFIG,
    resolveTenantByHost,
  });
  assert.equal(superAdminRoot.action, "rewrite");
  assert.equal(superAdminRoot.hostKind, "platform_primary");
  assert.equal(superAdminRoot.routeNamespace, "platform_admin");
  assert.equal(superAdminRoot.rewritePathname, "/internal/platform-admin");
  assert.equal(superAdminRoot.tenantContext, undefined);

  const superAdminSub = await classifyHostAndRoute({
    requestUrl: "https://platform.ourdomain.com/admin/tenants",
    hostConfig: TEST_HOST_CONFIG,
    resolveTenantByHost,
  });
  assert.equal(superAdminSub.action, "rewrite");
  assert.equal(superAdminSub.routeNamespace, "platform_admin");
  assert.equal(superAdminSub.rewritePathname, "/internal/platform-admin/tenants");

  const storeAdmin = await classifyHostAndRoute({
    requestUrl: "https://platform.ourdomain.com/store-admin/orders",
    hostConfig: TEST_HOST_CONFIG,
    resolveTenantByHost,
  });
  assert.equal(storeAdmin.action, "rewrite");
  assert.equal(storeAdmin.hostKind, "platform_primary");
  assert.equal(storeAdmin.routeNamespace, "platform_store_admin");
  assert.equal(storeAdmin.rewritePathname, "/internal/store-admin/orders");
});

test("Demo host preserves Demo Mode and blocks production /admin and /store-admin routes", async () => {
  const resolveTenantByHost = createMockTenantResolver();

  for (const demoPath of ["/", "/demo/pricing", "/demo/admin", "/collections/all"]) {
    const res = await classifyHostAndRoute({
      requestUrl: `https://demo.ourdomain.com${demoPath}`,
      hostHeader: "demo.ourdomain.com",
      hostConfig: TEST_HOST_CONFIG,
      resolveTenantByHost,
    });
    assert.equal(res.action, "next");
    assert.equal(res.hostKind, "platform_demo");
    assert.equal(res.routeNamespace, "demo");
    assert.equal(res.tenantContext, undefined);
  }

  for (const blocked of ["/admin", "/admin/tenants", "/store-admin", "/store-admin/products"]) {
    const res = await classifyHostAndRoute({
      requestUrl: `https://demo.ourdomain.com${blocked}`,
      hostConfig: TEST_HOST_CONFIG,
      resolveTenantByHost,
    });
    assert.equal(res.action, "reject");
    assert.equal(res.statusCode, 404);
    assert.equal(res.routeNamespace, "blocked_route");
  }
});

test("Verified tenant custom domain isolates storefront and /admin while blocking cross-tenant/demo paths", async () => {
  const resolveTenantByHost = createMockTenantResolver();

  const storefront = await classifyHostAndRoute({
    requestUrl: "https://SHOP-A.COM/products/royal-burgundy-embroidered-lehenga",
    hostHeader: "shop-a.com",
    hostConfig: TEST_HOST_CONFIG,
    resolveTenantByHost,
  });
  assert.equal(storefront.action, "next");
  assert.equal(storefront.hostKind, "verified_tenant");
  assert.equal(storefront.routeNamespace, "tenant_storefront");
  assert.equal(storefront.tenantContext?.tenantId, "tenant_a");

  const tenantAdmin = await classifyHostAndRoute({
    requestUrl: "https://shop-a.com/admin/products",
    hostHeader: "shop-a.com",
    hostConfig: TEST_HOST_CONFIG,
    resolveTenantByHost,
  });
  assert.equal(tenantAdmin.action, "rewrite");
  assert.equal(tenantAdmin.hostKind, "verified_tenant");
  assert.equal(tenantAdmin.routeNamespace, "tenant_store_admin");
  assert.equal(tenantAdmin.rewritePathname, "/internal/store-admin/products");
  assert.equal(tenantAdmin.tenantContext?.tenantId, "tenant_a");

  // Tenant B routes strictly to tenant_b
  const tenantBAdmin = await classifyHostAndRoute({
    requestUrl: "https://shop-b.com/admin",
    hostConfig: TEST_HOST_CONFIG,
    resolveTenantByHost,
  });
  assert.equal(tenantBAdmin.tenantContext?.tenantId, "tenant_b");
  assert.notEqual(tenantBAdmin.tenantContext?.tenantId, "tenant_a");

  // Custom domains cannot access /store-admin, /demo/*, or internal paths
  for (const blocked of ["/store-admin", "/demo/pricing", "/demo/admin", "/internal/platform-admin"]) {
    const res = await classifyHostAndRoute({
      requestUrl: `https://shop-a.com${blocked}`,
      hostConfig: TEST_HOST_CONFIG,
      resolveTenantByHost,
    });
    assert.equal(res.action, "reject");
    assert.equal(res.statusCode, 404);
    assert.equal(res.routeNamespace, "blocked_route");
  }
});

test("Unknown, unverified, and suspended domains are strictly rejected without fallback or PII", async () => {
  const resolveTenantByHost = createMockTenantResolver();

  const unknown = await classifyHostAndRoute({
    requestUrl: "https://unknown-attacker.com/",
    hostConfig: TEST_HOST_CONFIG,
    resolveTenantByHost,
  });
  assert.equal(unknown.action, "reject");
  assert.equal(unknown.statusCode, 404);
  assert.equal(unknown.hostKind, "rejected_unknown");
  assert.equal(unknown.rejectionReason, "unknown_domain");
  assert.equal(unknown.tenantContext, undefined);

  const unverified = await classifyHostAndRoute({
    requestUrl: "https://unverified-shop.com/admin",
    hostConfig: TEST_HOST_CONFIG,
    resolveTenantByHost,
  });
  assert.equal(unverified.action, "reject");
  assert.equal(unverified.statusCode, 404);
  assert.equal(unverified.rejectionReason, "unverified_domain");
  assert.equal(unverified.tenantContext, undefined);

  const suspended = await classifyHostAndRoute({
    requestUrl: "https://suspended-shop.com/",
    hostConfig: TEST_HOST_CONFIG,
    resolveTenantByHost,
  });
  assert.equal(suspended.action, "reject");
  assert.equal(suspended.statusCode, 403);
  assert.equal(suspended.rejectionReason, "suspended_tenant");
  assert.equal(suspended.tenantContext, undefined);

  // Wildcard suffix spoofing must never match platform hosts or verified tenant hosts
  for (const spoofDomain of [
    "platform.ourdomain.com.evil.com",
    "demo.ourdomain.com.evil.com",
    "shop-a.com.evil.com",
  ]) {
    const res = await classifyHostAndRoute({
      requestUrl: `https://${spoofDomain}/`,
      hostConfig: TEST_HOST_CONFIG,
      resolveTenantByHost,
    });
    assert.equal(res.action, "reject");
    assert.equal(res.statusCode, 404);
    assert.equal(res.hostKind, "rejected_unknown");
  }
});

test("Malicious Host, forwarded-host, query param spoofing, and open redirects are prevented", async () => {
  const resolveTenantByHost = createMockTenantResolver();

  // Host header mismatch against request URL must fail closed
  const mismatch = await classifyHostAndRoute({
    requestUrl: "https://shop-a.com/",
    hostHeader: "shop-b.com",
    hostConfig: TEST_HOST_CONFIG,
    resolveTenantByHost,
  });
  assert.equal(mismatch.action, "reject");
  assert.equal(mismatch.statusCode, 400);
  assert.equal(mismatch.rejectionReason, "host_mismatch");

  // Malformed hostnames rejected
  assert.equal(normalizeStrictHostname("shop-a.com@evil.com"), null);
  assert.equal(normalizeStrictHostname("shop-a.com/admin"), null);
  assert.equal(normalizeStrictHostname("shop-a.com:99999"), null);
  assert.equal(normalizeStrictHostname("..evil.com"), null);
  assert.equal(extractTrustedHostname({ requestUrl: "not-a-url" }).error, "invalid_host");

  // Spoofed query params (`?tenant=tenant_b&host=shop-b.com`) never alter tenant resolution
  const querySpoof = await classifyHostAndRoute({
    requestUrl: "https://shop-a.com/?tenant=tenant_b&host=shop-b.com",
    hostHeader: "shop-a.com:443",
    hostConfig: TEST_HOST_CONFIG,
    resolveTenantByHost,
  });
  assert.equal(querySpoof.action, "next");
  assert.equal(querySpoof.tenantContext?.tenantId, "tenant_a");

  // Spoofed internal & forwarded headers are stripped completely
  const headers = new Headers({
    "x-forwarded-host": "shop-b.com",
    "x-tenant-id": "tenant_b",
    "x-resolved-tenant-id": "tenant_b",
    "x-resolved-host-kind": "platform_primary",
  });
  const detected = stripUntrustedRoutingHeaders(headers);
  assert.ok(detected.includes("x-forwarded-host"));
  assert.ok(detected.includes("x-tenant-id"));
  assert.equal(headers.has("x-tenant-id"), false);
  assert.equal(headers.has("x-resolved-tenant-id"), false);
  assert.equal(headers.has("x-resolved-host-kind"), false);

  // Unsafe paths & open redirects blocked
  const badPath = await classifyHostAndRoute({
    requestUrl: "https://platform.ourdomain.com/admin",
    pathname: "//evil.com",
    hostConfig: TEST_HOST_CONFIG,
    resolveTenantByHost,
  });
  assert.equal(badPath.action, "reject");
  assert.equal(badPath.rejectionReason, "unsafe_path");

  assert.equal(sanitizeSafeRelativeRedirect("/admin/orders"), "/admin/orders");
  assert.equal(sanitizeSafeRelativeRedirect("https://evil.com"), "/");
  assert.equal(sanitizeSafeRelativeRedirect("//evil.com/phish"), "/");
  assert.equal(sanitizeSafeRelativeRedirect("/\\evil.com"), "/");
});

test("D1 lookupTenantDomainOutcome never leaks tenant PII for unverified or suspended domains", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");

  const migrationsDir = path.join(process.cwd(), "db", "migrations");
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

  const db = createDb(d1);
  await db.insert(tenants).values([
    {
      id: "t_live",
      slug: "live-store",
      businessName: "Secret Live Couture",
      industryType: "clothing",
      packageId: "premium",
      status: "active",
    },
    {
      id: "t_susp",
      slug: "suspended-store",
      businessName: "Secret Suspended Name",
      industryType: "clothing",
      packageId: "basic",
      status: "suspended",
    },
  ]);
  await db.insert(domains).values([
    {
      id: "d_live",
      tenantId: "t_live",
      hostname: "live-store.example",
      verificationStatus: "verified",
      sslStatus: "active",
    },
    {
      id: "d_pend",
      tenantId: "t_live",
      hostname: "pending-store.example",
      verificationStatus: "pending",
      sslStatus: "pending",
    },
    {
      id: "d_susp",
      tenantId: "t_susp",
      hostname: "suspended-store.example",
      verificationStatus: "verified",
      sslStatus: "active",
    },
  ]);

  const live = await lookupTenantDomainOutcome(db, "LIVE-STORE.EXAMPLE:443");
  assert.equal(live.status, "verified_active");
  if (live.status === "verified_active") {
    assert.equal(live.tenant.tenantId, "t_live");
    assert.equal(live.tenant.packageId, "premium");
  }

  const pending = await lookupTenantDomainOutcome(db, "pending-store.example");
  assert.deepEqual(pending, { status: "unverified" });

  const suspended = await lookupTenantDomainOutcome(db, "suspended-store.example");
  assert.deepEqual(suspended, { status: "suspended" });

  const unknown = await lookupTenantDomainOutcome(db, "missing.example");
  assert.deepEqual(unknown, { status: "unknown" });
});

test("Next.js 16 proxy() strips spoofed headers, routes platform URLs, and never exposes internal tenant headers to client", async () => {
  // 1. Platform /admin request with spoofed x-forwarded-host & x-tenant-id
  const platReq = new NextRequest("http://localhost:3000/admin/users", {
    headers: {
      host: "localhost:3000",
      "x-forwarded-host": "evil-tenant.com",
      "x-tenant-id": "tenant_b",
      "x-resolved-tenant-id": "tenant_b",
    },
  });
  const platRes = await proxy(platReq);
  assert.equal(platRes.status, 200);
  // Response headers sent back to the browser must NEVER expose internal tenant headers
  assert.equal(platRes.headers.get("x-resolved-tenant-id"), null);
  assert.equal(platRes.headers.get("x-tenant-id"), null);
  assert.equal(platRes.headers.get("x-middleware-rewrite"), "http://localhost:3000/internal/platform-admin/users");

  // 2. Platform /store-admin request rewrites cleanly to /internal/store-admin
  const storeAdminReq = new NextRequest("http://localhost:3000/store-admin", {
    headers: { host: "localhost:3000" },
  });
  const storeAdminRes = await proxy(storeAdminReq);
  assert.equal(storeAdminRes.status, 200);
  assert.equal(storeAdminRes.headers.get("x-middleware-rewrite"), "http://localhost:3000/internal/store-admin");

  // 3. Direct external request to /internal/platform-admin is blocked with 404
  const internalProbe = new NextRequest("http://localhost:3000/internal/platform-admin", {
    headers: { host: "localhost:3000" },
  });
  const probeRes = await proxy(internalProbe);
  assert.equal(probeRes.status, 404);

  // 4. Unknown custom hostname fails closed (rewritten to domain-rejected with 404 & no-store)
  const unknownReq = new NextRequest("https://unknown-store.example/admin", {
    headers: { host: "unknown-store.example" },
  });
  const unknownRes = await proxy(unknownReq);
  assert.equal(unknownRes.status, 404);
  assert.equal(unknownRes.headers.get("cache-control"), "no-store");
  assert.equal(unknownRes.headers.get("x-resolved-tenant-id"), null);
});
