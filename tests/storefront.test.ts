import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { buildProductWhatsAppUrl, formatINR } from "../lib/utils.ts";
import { validateEmail, validateResellerEnquiry } from "../lib/validation.ts";
import { products } from "../data/products.ts";
import { categories, occasions } from "../data/categories.ts";
import { heroSlides, instagramPosts } from "../data/editorial.ts";
import { heroConfig } from "../data/hero.ts";
import { megaMenuFeatured } from "../data/navigation.ts";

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

test("all referenced local image assets exist on disk in public/", () => {
  const publicDir = path.resolve(process.cwd(), "public");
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
