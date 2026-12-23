import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import React from "../super-admin/node_modules/react/index.js";
import { renderToStaticMarkup } from "../super-admin/node_modules/react-dom/server.js";
import { SuperAdminAuthPortal } from "../super-admin/src/components/SuperAdminAuthPortal.tsx";
import { ADMIN_AUTH_TRANSLATIONS } from "../super-admin/src/components/adminAuthI18n.ts";
import { classifyHostAndRoute, getHostConfigFromEnv } from "../backend/src/middleware/host-classifier.ts";

const noopAsync = async () => {};

test("SuperAdminAuthPortal renders split-screen production login safely without prototype artifacts", () => {
  const html = renderToStaticMarkup(
    React.createElement(SuperAdminAuthPortal, {
      ctx: { authenticated: false, mfaVerified: false, mfaEnrolled: false },
      platformBrandName: "WebBharari",
      onRefreshContext: noopAsync,
      onResetSession: noopAsync,
    })
  );

  // Split-screen structure and WebBharari Navy / Orange / White palette
  assert.ok(html.includes("lg:grid-cols-12"));
  assert.ok(html.includes("lg:col-span-5"));
  assert.ok(html.includes("lg:col-span-7"));
  assert.ok(html.includes("#102544"));
  assert.ok(html.includes("#1E3557"));
  assert.ok(html.includes("#FF7900"));
  assert.ok(html.includes("#FFFFFF"));

  // Existing platform branding + Super Admin portal title + controls
  assert.ok(html.includes("WebBharari"));
  assert.ok(html.includes("WebBharari Platform Administration"));
  assert.ok(html.includes("WebBharari Super Admin"));
  assert.ok(html.includes("EN / मराठी"));
  assert.ok(html.includes("Toggle light or dark mode"));
  assert.ok(html.includes("Forgot password?"));
  assert.ok(html.includes("Toggle") || html.includes("Show password"));
  assert.ok(html.includes("Sign In Securely"));
  assert.ok(html.includes("Secure Super Admin access"));

  // Zero prototype / fabricated / unsafe remnants
  assert.equal(html.includes("AgencyForge"), false);
  assert.equal(html.includes("142"), false);
  assert.equal(html.includes("99.98%"), false);
  assert.equal(html.includes("v2.4.1"), false);
  assert.equal(html.includes("vikram@"), false);
  assert.equal(html.includes("Preview authentication states"), false);
  assert.equal(html.includes("Remember this trusted device"), false);
  assert.equal(html.includes("cdn.tailwindcss.com"), false);
  assert.equal(html.includes("unpkg.com/lucide"), false);
});

test("SuperAdminAuthPortal renders matching MFA setup and verification views cleanly", () => {
  const enrollHtml = renderToStaticMarkup(
    React.createElement(SuperAdminAuthPortal, {
      ctx: {
        authenticated: true,
        mfaVerified: false,
        mfaEnrolled: false,
        user: { id: "u_1", email: "op@atelier.example", fullName: "Lead Operator" },
      },
      platformBrandName: "WebBharari",
      onRefreshContext: noopAsync,
      onResetSession: noopAsync,
    })
  );

  assert.ok(enrollHtml.includes("Two-Factor Verification"));
  assert.ok(enrollHtml.includes("op@atelier.example"));
  assert.ok(enrollHtml.includes("Generate Authenticator Secret"));
  assert.ok(enrollHtml.includes("Verify &amp; Unlock Console"));
  assert.ok(enrollHtml.includes("Cancel &amp; Sign Out"));

  const verifyHtml = renderToStaticMarkup(
    React.createElement(SuperAdminAuthPortal, {
      ctx: {
        authenticated: true,
        mfaVerified: false,
        mfaEnrolled: true,
        user: { id: "u_1", email: "op@atelier.example", fullName: "Lead Operator" },
      },
      platformBrandName: "WebBharari",
      onRefreshContext: noopAsync,
      onResetSession: noopAsync,
    })
  );

  assert.equal(verifyHtml.includes("Generate Authenticator Secret"), false);
  assert.ok(verifyHtml.includes("6-digit Authenticator Code"));

  const noMfaHtml = renderToStaticMarkup(
    React.createElement(SuperAdminAuthPortal, {
      ctx: {
        authenticated: false,
        mfaRequired: false,
        mfaVerified: false,
        mfaEnrolled: false,
      },
      platformBrandName: "WebBharari",
      onRefreshContext: noopAsync,
      onResetSession: noopAsync,
    })
  );
  assert.ok(noMfaHtml.includes("Sign In Securely"));
  assert.equal(noMfaHtml.includes("Generate Authenticator Secret"), false);
});

test("English and Marathi translations cover all Super Admin auth portal keys", () => {
  const enKeys = Object.keys(ADMIN_AUTH_TRANSLATIONS.en);
  const mrKeys = Object.keys(ADMIN_AUTH_TRANSLATIONS.mr);
  assert.deepEqual(enKeys, mrKeys);

  for (const key of enKeys as Array<keyof typeof ADMIN_AUTH_TRANSLATIONS.en>) {
    assert.ok(ADMIN_AUTH_TRANSLATIONS.en[key].trim().length > 0, `Empty EN key: ${key}`);
    assert.ok(ADMIN_AUTH_TRANSLATIONS.mr[key].trim().length > 0, `Empty MR key: ${key}`);
  }

  // Verify Devanagari script coverage in Marathi translations
  assert.match(ADMIN_AUTH_TRANSLATIONS.mr.loginHeading, /[\u0900-\u097F]/);
  assert.match(ADMIN_AUTH_TRANSLATIONS.mr.heroTitle, /[\u0900-\u097F]/);
  assert.match(ADMIN_AUTH_TRANSLATIONS.mr.mfaHeading, /[\u0900-\u097F]/);
});

test("/admin/login routes strictly on platform primary host and rejects tenant/demo hosts", async () => {
  const hostConfig = getHostConfigFromEnv({
    PLATFORM_PRIMARY_HOSTS: "platform.ourdomain.com",
    PLATFORM_DEMO_HOSTS: "demo.ourdomain.com",
    PLATFORM_ROOT_DOMAIN: "platform.ourdomain.com",
    NEXT_PUBLIC_APP_MODE: "demo",
  });

  const platformDecision = await classifyHostAndRoute({
    requestUrl: "https://platform.ourdomain.com/admin/login",
    hostHeader: "platform.ourdomain.com",
    pathname: "/admin/login",
    hostConfig,
    resolveTenantByHost: async () => ({ status: "unknown" }),
  });
  assert.equal(platformDecision.action, "rewrite");
  assert.equal(platformDecision.routeNamespace, "platform_admin");
  assert.equal(platformDecision.rewritePathname, "/internal/platform-admin/login");

  const demoDecision = await classifyHostAndRoute({
    requestUrl: "https://demo.ourdomain.com/admin/login",
    hostHeader: "demo.ourdomain.com",
    pathname: "/admin/login",
    hostConfig,
    resolveTenantByHost: async () => ({ status: "unknown" }),
  });
  assert.equal(demoDecision.action, "reject");
  assert.equal(demoDecision.statusCode, 404);

  const tenantDecision = await classifyHostAndRoute({
    requestUrl: "https://shop-a.example/admin/login",
    hostHeader: "shop-a.example",
    pathname: "/admin/login",
    hostConfig,
    resolveTenantByHost: async () => ({
      status: "verified_active",
      tenant: {
        tenantId: "ten_a",
        tenantSlug: "shop-a",
        packageId: "business",
        hostname: "shop-a.example",
      },
    }),
  });
  assert.equal(tenantDecision.action, "rewrite");
  assert.equal(tenantDecision.routeNamespace, "tenant_store_admin");
  assert.equal(tenantDecision.rewritePathname, "/internal/store-admin/login");

  // Platform /supeadmin and /superadmin aliases resolve strictly on platform primary host
  for (const aliasPath of ["/supeadmin", "/supeadmin/login", "/superadmin", "/superadmin/login"]) {
    const aliasPlatform = await classifyHostAndRoute({
      requestUrl: `https://platform.ourdomain.com${aliasPath}`,
      hostHeader: "platform.ourdomain.com",
      pathname: aliasPath,
      hostConfig,
      resolveTenantByHost: async () => ({ status: "unknown" }),
    });
    assert.equal(aliasPlatform.action, "rewrite");
    assert.equal(aliasPlatform.routeNamespace, "platform_admin");
    assert.ok(aliasPlatform.rewritePathname?.startsWith("/internal/platform-admin"));

    const aliasDemo = await classifyHostAndRoute({
      requestUrl: `https://demo.ourdomain.com${aliasPath}`,
      hostHeader: "demo.ourdomain.com",
      pathname: aliasPath,
      hostConfig,
      resolveTenantByHost: async () => ({ status: "unknown" }),
    });
    assert.equal(aliasDemo.action, "reject");
    assert.equal(aliasDemo.statusCode, 404);

    const aliasTenant = await classifyHostAndRoute({
      requestUrl: `https://shop-a.example${aliasPath}`,
      hostHeader: "shop-a.example",
      pathname: aliasPath,
      hostConfig,
      resolveTenantByHost: async () => ({
        status: "verified_active",
        tenant: {
          tenantId: "ten_a",
          tenantSlug: "shop-a",
          packageId: "business",
          hostname: "shop-a.example",
        },
      }),
    });
    assert.equal(aliasTenant.action, "reject");
    assert.equal(aliasTenant.statusCode, 404);
  }
});

test("Super Admin layout and tokens do not introduce external CDN dependencies or alter storefront auth", () => {
  const portalSrc = fs.readFileSync(
    path.resolve(process.cwd(), "super-admin/src/components/SuperAdminAuthPortal.tsx"),
    "utf8"
  );
  assert.equal(portalSrc.includes("cdn.tailwindcss.com"), false);
  assert.equal(portalSrc.includes("unpkg.com"), false);
  assert.ok(portalSrc.includes("/api/auth/login"));
  assert.ok(portalSrc.includes("/api/auth/forgot-password"));
  assert.ok(portalSrc.includes("/api/auth/reset-password"));
  assert.ok(portalSrc.includes("/api/auth/mfa/enroll"));
  assert.ok(portalSrc.includes("/api/auth/mfa/verify"));
  assert.ok(portalSrc.includes("portal: \"platform_admin\""));
});
