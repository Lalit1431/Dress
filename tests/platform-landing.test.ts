import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import React from "../webbharari-website/node_modules/react/index.js";
import { renderToStaticMarkup } from "../webbharari-website/node_modules/react-dom/server.js";
import { AppRouterContext } from "../webbharari-website/node_modules/next/dist/shared/lib/app-router-context.shared-runtime.js";
import { PACKAGES_CONFIG } from "../webbharari-website/src/config/packages.config.ts";
import { PLATFORM_TRANSLATIONS } from "../webbharari-website/src/config/platform-i18n.ts";
import {
  buildPlatformEnquiryWhatsAppUrl,
  PLATFORM_AGENCY_CONFIG,
  PLATFORM_TEMPLATE_SHOWCASE,
  PLATFORM_UPCOMING_CATEGORIES,
} from "../webbharari-website/src/config/platform-marketing.config.ts";
import { classifyHostAndRoute, getHostConfigFromEnv } from "../webbharari-website/src/lib/routing/host-classifier.ts";
import { isPlatformMarketingPath } from "../webbharari-website/src/lib/routing/platform-mode.ts";
import { TEMPLATE_METADATA_REGISTRY } from "../webbharari-website/src/lib/templates/metadata.ts";
import { PlatformLandingPage } from "../webbharari-website/src/components/platform/PlatformLandingPage.tsx";
import { PricingSection } from "../webbharari-website/src/components/platform/sections/PricingSection.tsx";

test("Platform showcase references real local assets on disk and aligns with TEMPLATE_METADATA_REGISTRY", () => {
  for (const item of PLATFORM_TEMPLATE_SHOWCASE) {
    const deskPath = path.join(process.cwd(), "webbharari-website", "public", item.desktopImage.replace(/^\//, ""));
    const mobPath = path.join(process.cwd(), "webbharari-website", "public", item.mobileImage.replace(/^\//, ""));
    assert.ok(fs.existsSync(deskPath), `Missing desktop screenshot: ${item.desktopImage}`);
    assert.ok(fs.existsSync(mobPath), `Missing mobile screenshot: ${item.mobileImage}`);

    if (item.registryTemplateId) {
      assert.ok(
        TEMPLATE_METADATA_REGISTRY[item.registryTemplateId],
        `Missing registry template: ${item.registryTemplateId}`
      );
    }

    if (item.status === "available") {
      assert.ok(item.demoPath?.startsWith("/demo/"), `Missing valid demoPath for ${item.id}`);
    } else {
      assert.equal(item.demoPath, undefined, `Coming soon template ${item.id} must not expose broken demoPath`);
    }
  }

  assert.equal(PLATFORM_UPCOMING_CATEGORIES.length, 6);
});

test("PlatformLandingPage SSR renders agency experience cleanly using PACKAGES_CONFIG without DemoControlPanel or fake stats", () => {
  const html = renderToStaticMarkup(
    React.createElement(
      AppRouterContext.Provider,
      {
        value: {
          push: () => {},
          replace: () => {},
          refresh: () => {},
          back: () => {},
          forward: () => {},
          prefetch: async () => {},
        },
      },
      React.createElement(PlatformLandingPage)
    )
  );

  const pricingHtml = renderToStaticMarkup(
    React.createElement(PricingSection, { onSelectPlan: () => {} })
  );

  assert.ok(html.includes(PLATFORM_AGENCY_CONFIG.brandName));
  assert.ok(html.includes("Better Website."));
  assert.ok(html.includes("data-platform-theme=\"light\""));
  assert.ok(pricingHtml.includes(PACKAGES_CONFIG.starter.pricing.oneTimeLabel));
  assert.ok(pricingHtml.includes(PACKAGES_CONFIG.business.pricing.oneTimeLabel));
  assert.ok(pricingHtml.includes(PACKAGES_CONFIG.premium.pricing.oneTimeLabel));
  assert.ok(html.includes("/demo/designer-dresses"));
  assert.ok(html.includes("/demo/jewellery-maison"));
  assert.equal(html.includes("demo-control-panel"), false);
  assert.equal(html.includes("lh3.googleusercontent.com"), false);
  assert.equal(html.includes("cdn.tailwindcss.com"), false);
});

test("Platform light/dark CSS tokens and EN/Marathi dictionaries are complete and non-empty", () => {
  const tokensCss = fs.readFileSync(
    path.join(process.cwd(), "webbharari-website", "src", "styles", "platform-tokens.css"),
    "utf8"
  );
  assert.ok(tokensCss.includes("#ffffff"));
  assert.ok(tokensCss.includes("#f8fafc"));
  assert.ok(tokensCss.includes("#ff7900"));
  assert.ok(tokensCss.includes("#0b1220"));
  assert.ok(tokensCss.includes("#102544"));

  assert.deepEqual(
    Object.keys(PLATFORM_TRANSLATIONS.en).sort(),
    Object.keys(PLATFORM_TRANSLATIONS.mr).sort()
  );
  assert.match(PLATFORM_TRANSLATIONS.mr.hero.titlePrefix, /[\u0900-\u097F]/);
  assert.match(PLATFORM_TRANSLATIONS.mr.hero.primaryCta, /[\u0900-\u097F]/);
  assert.equal(PLATFORM_TRANSLATIONS.en.faq.items.length, PLATFORM_TRANSLATIONS.mr.faq.items.length);
});

test("Platform marketing routes stay strictly isolated from tenant custom domains and production client builds", async () => {
  assert.equal(isPlatformMarketingPath("/", { isTenantRuntime: false, isProductionMode: false }), true);
  assert.equal(isPlatformMarketingPath("/templates", { isTenantRuntime: false, isProductionMode: false }), true);
  assert.equal(isPlatformMarketingPath("/demo/designer-dresses", { isTenantRuntime: false, isProductionMode: false }), false);
  assert.equal(isPlatformMarketingPath("/", { isTenantRuntime: true, isProductionMode: true }), false);
  assert.equal(isPlatformMarketingPath("/", { isTenantRuntime: false, isProductionMode: true }), false);

  const hostConfig = getHostConfigFromEnv({
    PLATFORM_PRIMARY_HOSTS: "platform.ourdomain.com",
    PLATFORM_DEMO_HOSTS: "demo.ourdomain.com",
    PLATFORM_ROOT_DOMAIN: "platform.ourdomain.com",
    NEXT_PUBLIC_APP_MODE: "demo",
  });

  for (const blockedPath of ["/templates", "/features", "/pricing"]) {
    const res = await classifyHostAndRoute({
      requestUrl: `https://shop-a.example${blockedPath}`,
      hostHeader: "shop-a.example",
      pathname: blockedPath,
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
    assert.equal(res.action, "reject");
    assert.equal(res.statusCode, 404);
  }
});

test("buildPlatformEnquiryWhatsAppUrl routes to agency sales WhatsApp and excludes boutique number", () => {
  const url = buildPlatformEnquiryWhatsAppUrl({
    fullName: "Neha Kulkarni",
    businessName: "Kulkarni Silk Studio",
    category: "Fashion & Boutiques",
    phone: "+91 98765 43210",
    email: "neha@silkstudio.in",
    templateName: "Designer Dresses",
    planName: "Premium (₹10,000)",
    message: "Need Marathi and English storefront.",
  });
  assert.ok(url.startsWith(`https://wa.me/${PLATFORM_AGENCY_CONFIG.whatsappDigits}?text=`));
  assert.equal(url.includes("916355216050"), false);
  assert.ok(decodeURIComponent(url).includes("Kulkarni Silk Studio"));
});
