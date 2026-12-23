import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { buildProductWhatsAppUrl, buildSalesPackageWhatsAppUrl, formatINR } from "../webbharari-website/src/lib/utils.ts";
import { validateEmail, validateResellerEnquiry } from "../webbharari-website/src/lib/validation.ts";
import { products } from "../webbharari-website/src/data/products.ts";
import { categories, occasions } from "../webbharari-website/src/data/categories.ts";
import { heroSlides, instagramPosts } from "../webbharari-website/src/data/editorial.ts";
import { heroConfig } from "../webbharari-website/src/data/hero.ts";
import { megaMenuFeatured } from "../webbharari-website/src/data/navigation.ts";
import { hasFeature } from "../webbharari-website/src/config/features.config.ts";
import { PACKAGES_CONFIG } from "../webbharari-website/src/config/packages.config.ts";
import { applyBrandCustomization } from "../webbharari-website/src/config/brand.config.ts";
import { designerDressesClientConfig } from "../webbharari-website/src/clients/designer-dresses/client.config.ts";
import { demoJewelleryClientConfig } from "../webbharari-website/src/clients/demo-jewellery/client.config.ts";

test("formatINR formats INR pricing cleanly without decimals", () => {
  const formatted = formatINR(42500);
  assert.match(formatted, /42,500/);
  assert.ok(formatted.includes("₹"));
});

test("buildProductWhatsAppUrl includes product name, code, size, colour and URL", () => {
  const url = buildProductWhatsAppUrl({
    productName: "Royal Burgundy Embroidered Lehenga",
    productCode: "DDO-LH-101",
    productSlug: "royal-burgundy-embroidered-lehenga",
    selectedSize: "M",
    selectedColor: "Royal Burgundy",
    origin: "https://example.com",
  });

  assert.ok(url.startsWith("https://wa.me/916355216050?text="));
  const decoded = decodeURIComponent(url.split("?text=")[1]);
  assert.ok(decoded.includes("Royal Burgundy Embroidered Lehenga"));
  assert.ok(decoded.includes("DDO-LH-101"));
  assert.ok(decoded.includes("M"));
  assert.ok(decoded.includes("Royal Burgundy"));
  assert.ok(decoded.includes("https://example.com/products/royal-burgundy-embroidered-lehenga"));
});

test("validateEmail validates proper and improper email inputs", () => {
  assert.ok(validateEmail("") !== null);
  assert.ok(validateEmail("invalid-email") !== null);
  assert.equal(validateEmail("client@example.com"), null);
});

test("validateResellerEnquiry catches missing fields and accepts valid payload", () => {
  const emptyErrors = validateResellerEnquiry({
    fullName: "",
    businessName: "",
    mobileNumber: "123",
    email: "bad",
    city: "",
    country: "",
    businessType: "",
    expectedQuantity: "",
    message: "hi",
  });
  assert.equal(Object.keys(emptyErrors).length, 9);

  const validErrors = validateResellerEnquiry({
    fullName: "Meera Kapoor",
    businessName: "Kapoor Bridal Studio",
    mobileNumber: "+91 9876543210",
    email: "meera@kapoorbridal.example",
    city: "Jaipur",
    country: "India",
    businessType: "Fashion Boutique / Showroom",
    expectedQuantity: "25 – 50 Pieces",
    message: "Interested in wholesale lehenga and saree sets for upcoming bridal season.",
  });
  assert.equal(Object.keys(validErrors).length, 0);
});

test("all referenced local image assets exist on disk in webbharari-website/public/", () => {
  const publicDir = path.resolve(process.cwd(), "webbharari-website", "public");
  const referenced = new Set<string>();

  for (const p of products) {
    for (const img of p.images) referenced.add(img);
  }
  for (const c of categories) referenced.add(c.image);
  for (const o of occasions) referenced.add(o.image);
  for (const h of heroSlides) {
    referenced.add(h.mainImage);
    referenced.add(h.accentImage);
  }
  for (const ig of instagramPosts) referenced.add(ig.image);
  for (const m of megaMenuFeatured) referenced.add(m.image);
  referenced.add(heroConfig.modelImage);
  referenced.add(heroConfig.promo.thumbnailImage);
  for (const cat of heroConfig.bottomCategories) referenced.add(cat.image);

  for (const relPath of referenced) {
    const absPath = path.join(publicDir, relPath.replace(/^\//, ""));
    assert.ok(fs.existsSync(absPath), `Missing image asset on disk: ${relPath}`);
  }
});

test("package feature flags enforce Starter, Business and Premium entitlements", () => {
  assert.equal(hasFeature("starter", "standardHomepage"), true);
  assert.equal(hasFeature("starter", "whatsappEnquiry"), true);
  assert.equal(hasFeature("starter", "shoppingCart"), false);
  assert.equal(hasFeature("starter", "wishlist"), false);
  assert.equal(hasFeature("starter", "gsapAnimations"), false);
  assert.equal(hasFeature("starter", "adminDashboard"), false);

  assert.equal(hasFeature("business", "shoppingCart"), true);
  assert.equal(hasFeature("business", "wishlist"), true);
  assert.equal(hasFeature("business", "gsapAnimations"), true);
  assert.equal(hasFeature("business", "resellerEnquiries"), true);
  assert.equal(hasFeature("business", "adminDashboard"), false);

  assert.equal(hasFeature("premium", "adminDashboard"), true);
  assert.equal(hasFeature("premium", "inventoryManagement"), true);
  assert.equal(hasFeature("premium", "salesAnalytics"), true);
});

test("package pricing configuration matches business model", () => {
  assert.equal(PACKAGES_CONFIG.starter.pricing.oneTimePrice, 2999);
  assert.equal(PACKAGES_CONFIG.starter.pricing.monthlyMaintenance, 200);
  assert.equal(PACKAGES_CONFIG.business.pricing.oneTimePrice, 5999);
  assert.equal(PACKAGES_CONFIG.business.pricing.monthlyMaintenance, 400);
  assert.equal(PACKAGES_CONFIG.premium.pricing.oneTimePrice, 9999);
  assert.equal(PACKAGES_CONFIG.premium.pricing.monthlyMaintenance, 600);
});

test("sales enquiry WhatsApp URL routes to sales team, separate from demo storefront", () => {
  const salesUrl = buildSalesPackageWhatsAppUrl({
    packageName: "Premium",
    oneTimePrice: "₹10,000",
    monthlyMaintenance: "₹750/month",
    businessName: "Noor Couture",
    contactName: "Aisha",
    contactPhone: "+91 9811111111",
  });
  assert.ok(!salesUrl.includes(designerDressesClientConfig.brand.contact.whatsappDigits));
  const decoded = decodeURIComponent(salesUrl.split("?text=")[1]);
  assert.ok(decoded.includes("Premium"));
  assert.ok(decoded.includes("Noor Couture"));
});

test("brand customization applies overrides without mutating base brand config", () => {
  const baseName = designerDressesClientConfig.brand.businessName;
  const customized = applyBrandCustomization(designerDressesClientConfig.brand, {
    businessName: "Aarav Silk House",
    presetId: "royal-blue-gold",
    whatsappNumber: "+91 9988776655",
  });
  assert.equal(customized.businessName, "Aarav Silk House");
  assert.equal(customized.colors.primary, "#1D3557");
  assert.equal(customized.contact.whatsappDigits, "919988776655");
  assert.equal(designerDressesClientConfig.brand.businessName, baseName);
});

test("all configured client presets reference valid image assets on disk", () => {
  const clientPublicDirs = [
    {
      client: designerDressesClientConfig,
      dirs: [
        path.resolve(process.cwd(), "clients", "designer-dresses", "public"),
        path.resolve(process.cwd(), "webbharari-website", "public"),
      ],
    },
    {
      client: demoJewelleryClientConfig,
      dirs: [
        path.resolve(process.cwd(), "clients", "demo-jewellery", "public"),
        path.resolve(process.cwd(), "webbharari-website", "public"),
      ],
    },
  ];
  for (const { client, dirs } of clientPublicDirs) {
    assert.ok(client.products.length > 0, `${client.clientId} has products`);
    for (const p of client.products) {
      for (const img of p.images) {
        const rel = img.replace(/^\//, "");
        assert.ok(
          dirs.some((d) => fs.existsSync(path.join(d, rel))),
          `Missing client asset (${client.clientId}): ${img}`
        );
      }
    }
  }
});
