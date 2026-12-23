import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyHostAndRoute,
  extractTrustedHostname,
  getHostConfigFromEnv,
  stripUntrustedRoutingHeaders,
  type TenantLookupOutcome,
} from "../backend/src/middleware/host-classifier.ts";

const hostConfig = getHostConfigFromEnv({
  PLATFORM_PRIMARY_HOSTS: "platform.localhost,localhost,127.0.0.1",
  PLATFORM_DEMO_HOSTS: "demo.localhost",
  PLATFORM_ROOT_DOMAIN: "localhost:3000",
  NEXT_PUBLIC_APP_MODE: "demo",
});

const TENANT_MAP: Record<string, TenantLookupOutcome> = {
  "vastraudyog.localhost": {
    status: "verified_active",
    tenant: {
      tenantId: "ten_vastra",
      tenantSlug: "vastraudyog",
      packageId: "business",
      hostname: "vastraudyog.localhost",
    },
  },
  "tenant2.localhost": {
    status: "verified_active",
    tenant: {
      tenantId: "ten_two",
      tenantSlug: "tenant2",
      packageId: "starter",
      hostname: "tenant2.localhost",
    },
  },
  "unverified.localhost": { status: "unverified" },
  "suspended.localhost": { status: "suspended" },
};

const resolveTenantByHost = async (hostname: string): Promise<TenantLookupOutcome> =>
  TENANT_MAP[hostname] ?? { status: "unknown" };

test("Multiple *.localhost tenants resolve simultaneously on one local dev server", async () => {
  const res1 = await classifyHostAndRoute({
    requestUrl: "http://localhost:3000/",
    hostHeader: "vastraudyog.localhost:3000",
    pathname: "/",
    hostConfig,
    resolveTenantByHost,
  });
  assert.equal(res1.action, "next");
  assert.equal(res1.hostKind, "verified_tenant");
  assert.equal(res1.trustedHostname, "vastraudyog.localhost");
  assert.equal(res1.tenantContext?.tenantId, "ten_vastra");

  const res2 = await classifyHostAndRoute({
    requestUrl: "http://localhost:3000/collections/all",
    hostHeader: "tenant2.localhost:3000",
    pathname: "/collections/all",
    hostConfig,
    resolveTenantByHost,
  });
  assert.equal(res2.action, "next");
  assert.equal(res2.hostKind, "verified_tenant");
  assert.equal(res2.trustedHostname, "tenant2.localhost");
  assert.equal(res2.tenantContext?.tenantId, "ten_two");
});

test("Unverified, suspended, and unknown domains fail closed", async () => {
  const unverified = await classifyHostAndRoute({
    requestUrl: "http://localhost:3000/",
    hostHeader: "unverified.localhost:3000",
    pathname: "/",
    hostConfig,
    resolveTenantByHost,
  });
  assert.equal(unverified.action, "reject");
  assert.equal(unverified.statusCode, 404);
  assert.equal(unverified.rejectionReason, "unverified_domain");

  const suspended = await classifyHostAndRoute({
    requestUrl: "http://localhost:3000/",
    hostHeader: "suspended.localhost:3000",
    pathname: "/",
    hostConfig,
    resolveTenantByHost,
  });
  assert.equal(suspended.action, "reject");
  assert.equal(suspended.statusCode, 403);
  assert.equal(suspended.rejectionReason, "suspended_tenant");

  const unknown = await classifyHostAndRoute({
    requestUrl: "http://localhost:3000/",
    hostHeader: "unknown.localhost:3000",
    pathname: "/",
    hostConfig,
    resolveTenantByHost,
  });
  assert.equal(unknown.action, "reject");
  assert.equal(unknown.statusCode, 404);
  assert.equal(unknown.rejectionReason, "unknown_domain");
});

test("Host-header spoofing and production hostname mismatches are rejected", async () => {
  // External host header against localhost bind is always rejected
  const externalMismatch = extractTrustedHostname({
    requestUrl: "http://localhost:3000/",
    hostHeader: "evil.com",
    allowLocalhostSubdomainMismatch: true,
  });
  assert.equal(externalMismatch.hostname, null);
  assert.equal(externalMismatch.error, "host_mismatch");

  // In production mode (allowLocalhostSubdomainMismatch=false), even *.localhost mismatch is rejected
  const prodMismatch = extractTrustedHostname({
    requestUrl: "http://localhost:3000/",
    hostHeader: "vastraudyog.localhost:3000",
    allowLocalhostSubdomainMismatch: false,
  });
  assert.equal(prodMismatch.hostname, null);
  assert.equal(prodMismatch.error, "host_mismatch");

  // Spoofed routing headers are stripped
  const headers = new Headers({
    "x-forwarded-host": "vastraudyog.localhost",
    "x-tenant-id": "ten_vastra",
    "x-resolved-tenant-id": "ten_vastra",
  });
  const stripped = stripUntrustedRoutingHeaders(headers);
  assert.equal(stripped.length, 3);
  assert.equal(headers.has("x-tenant-id"), false);
  assert.equal(headers.has("x-resolved-tenant-id"), false);
});

test("Platform, demo, customer admin, and Super Admin preview routes stay isolated", async () => {
  const previewRoute = await classifyHostAndRoute({
    requestUrl: "http://localhost:3000/admin/preview/ten_vastra",
    hostHeader: "localhost:3000",
    pathname: "/admin/preview/ten_vastra",
    hostConfig,
    resolveTenantByHost,
  });
  assert.equal(previewRoute.action, "rewrite");
  assert.equal(previewRoute.routeNamespace, "platform_admin");
  assert.equal(previewRoute.rewritePathname, "/internal/platform-admin/preview/ten_vastra");

  const tenantAdmin = await classifyHostAndRoute({
    requestUrl: "http://localhost:3000/admin",
    hostHeader: "vastraudyog.localhost:3000",
    pathname: "/admin",
    hostConfig,
    resolveTenantByHost,
  });
  assert.equal(tenantAdmin.action, "rewrite");
  assert.equal(tenantAdmin.routeNamespace, "tenant_store_admin");
  assert.equal(tenantAdmin.rewritePathname, "/internal/store-admin");

  const demoRoute = await classifyHostAndRoute({
    requestUrl: "http://demo.localhost:3000/",
    hostHeader: "demo.localhost:3000",
    pathname: "/",
    hostConfig,
    resolveTenantByHost,
  });
  assert.equal(demoRoute.action, "next");
  assert.equal(demoRoute.routeNamespace, "demo");
});
