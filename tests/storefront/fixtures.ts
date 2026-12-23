import worker from "../../backend/src/index.ts";
import { hashPassword } from "../../backend/src/auth/crypto.ts";
import {
  categories,
  domains,
  inventory,
  memberships,
  productImages,
  products,
  subscriptions,
  tenants,
  tenantSettings,
  users,
} from "../../backend/src/database/schema.ts";
import {
  TEST_MFA_KEY,
  TEST_PASSWORD,
  createInMemoryD1,
  createMemoryKv,
  extractAuthCookies,
} from "../auth/fixtures.ts";

export { TEST_PASSWORD, extractAuthCookies };

export interface MemoryR2Object {
  key: string;
  body: Uint8Array;
  contentType: string;
}

export interface MemoryR2Store {
  bucket: R2Bucket;
  objects: Map<string, MemoryR2Object>;
  putObject: (key: string, data: string | Uint8Array, contentType: string) => void;
}

export function createMemoryR2(): MemoryR2Store {
  const objects = new Map<string, MemoryR2Object>();

  const putObject = (key: string, data: string | Uint8Array, contentType: string) => {
    const body = typeof data === "string" ? new TextEncoder().encode(data) : data;
    objects.set(key, { key, body, contentType });
  };

  const bucket = {
    async get(key: string) {
      const item = objects.get(key);
      if (!item) return null;
      return {
        key: item.key,
        size: item.body.byteLength,
        httpMetadata: { contentType: item.contentType },
        async arrayBuffer() {
          return item.body.buffer.slice(
            item.body.byteOffset,
            item.body.byteOffset + item.body.byteLength
          );
        },
      };
    },
    async put(
      key: string,
      value: ArrayBuffer | ArrayBufferView | string,
      options?: { httpMetadata?: { contentType?: string } }
    ) {
      const bytes =
        typeof value === "string"
          ? new TextEncoder().encode(value)
          : value instanceof ArrayBuffer
            ? new Uint8Array(value)
            : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
      objects.set(key, {
        key,
        body: bytes,
        contentType: options?.httpMetadata?.contentType ?? "application/octet-stream",
      });
      return { key };
    },
    async head(key: string) {
      const item = objects.get(key);
      if (!item) return null;
      return {
        key: item.key,
        size: item.body.byteLength,
        httpMetadata: { contentType: item.contentType },
      };
    },
    async list(options?: { prefix?: string; cursor?: string; limit?: number }) {
      const prefix = options?.prefix ?? "";
      const limit = options?.limit ?? 1000;
      const offset = options?.cursor ? Number(options.cursor) || 0 : 0;
      const matched = Array.from(objects.values())
        .filter((item) => item.key.startsWith(prefix))
        .sort((a, b) => a.key.localeCompare(b.key));
      const slice = matched.slice(offset, offset + limit);
      const nextOffset = offset + slice.length;
      const truncated = nextOffset < matched.length;
      return {
        objects: slice.map((item) => ({
          key: item.key,
          size: item.body.byteLength,
          httpMetadata: { contentType: item.contentType },
        })),
        truncated,
        ...(truncated ? { cursor: String(nextOffset) } : {}),
      };
    },
    async delete(key: string | string[]) {
      const keys = Array.isArray(key) ? key : [key];
      for (const k of keys) objects.delete(k);
    },
  } as unknown as R2Bucket;

  return { bucket, objects, putObject };
}

export async function callStorefrontWorker(
  env: Record<string, unknown>,
  pathnameWithQuery: string,
  options: {
    method?: string;
    host?: string;
    origin?: string;
    headers?: Record<string, string>;
    sessionToken?: string;
    csrfToken?: string;
    body?: unknown;
  } = {}
): Promise<Response> {
  const host = options.host ?? "api.webbharari.in";
  const headers = new Headers(options.headers);
  headers.set("host", host);
  if (options.origin) headers.set("origin", options.origin);
  if (options.sessionToken) {
    headers.set("cookie", `__Host-ddo_session=${encodeURIComponent(options.sessionToken)}`);
  }
  if (options.csrfToken) {
    headers.set("x-csrf-token", options.csrfToken);
  }
  let body: BodyInit | undefined;
  if (options.body !== undefined) {
    if (
      options.body instanceof Uint8Array ||
      options.body instanceof ArrayBuffer ||
      typeof options.body === "string"
    ) {
      body = options.body as BodyInit;
    } else {
      headers.set("content-type", "application/json");
      body = JSON.stringify(options.body);
    }
  }

  const req = new Request(`https://${host}${pathnameWithQuery}`, {
    method: options.method ?? "GET",
    headers,
    body,
  });
  return worker.fetch(req, env, {
    waitUntil: () => {},
    passThroughOnException: () => {},
  } as unknown as ExecutionContext);
}

export async function setupStorefrontTestContext() {
  const { sqlite, d1, db } = createInMemoryD1();
  const kvStore = createMemoryKv();
  const r2Store = createMemoryR2();
  const pwHash = await hashPassword(TEST_PASSWORD);

  // Tenants:
  // 1. alpha-jewels (active, premium, catalogue_whatsapp)
  // 2. beta-atelier (active, advanced, ecommerce)
  // 3. gamma-cat (active, basic, catalogue_only)
  // 4. noset-store (active, premium, no tenant_settings row)
  // 5. susp-store (suspended)
  // 6. cancelled-sub-store (active tenant, cancelled subscription)
  await db.insert(tenants).values([
    {
      id: "ten_alpha",
      slug: "alpha-jewels",
      businessName: "Alpha Jewels",
      industryType: "jewellery",
      packageId: "business",
      businessMode: "catalogue_whatsapp",
      status: "active",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en", "mr"]),
    },
    {
      id: "ten_beta",
      slug: "beta-atelier",
      businessName: "Beta Atelier",
      industryType: "clothing",
      packageId: "premium",
      businessMode: "ecommerce",
      status: "active",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en"]),
    },
    {
      id: "ten_gamma",
      slug: "gamma-cat",
      businessName: "Gamma Catalogue",
      industryType: "jewellery",
      packageId: "starter",
      businessMode: "catalogue_only",
      status: "active",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en"]),
    },
    {
      id: "ten_noset",
      slug: "noset-store",
      businessName: "No Settings Store",
      industryType: "clothing",
      packageId: "business",
      businessMode: "catalogue_whatsapp",
      status: "active",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en"]),
    },
    {
      id: "ten_susp",
      slug: "susp-store",
      businessName: "Suspended Store",
      industryType: "jewellery",
      packageId: "business",
      businessMode: "catalogue_whatsapp",
      status: "suspended",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en"]),
    },
    {
      id: "ten_canc",
      slug: "cancelled-sub-store",
      businessName: "Cancelled Sub Store",
      industryType: "jewellery",
      packageId: "business",
      businessMode: "catalogue_whatsapp",
      status: "active",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en"]),
    },
  ]);

  await db.insert(subscriptions).values([
    {
      id: "sub_alpha",
      tenantId: "ten_alpha",
      packageId: "business",
      status: "active",
      setupFeePaidInr: 5999,
      monthlyFeeInr: 400,
    },
    {
      id: "sub_beta",
      tenantId: "ten_beta",
      packageId: "premium",
      status: "active",
      setupFeePaidInr: 9999,
      monthlyFeeInr: 600,
    },
    {
      id: "sub_gamma",
      tenantId: "ten_gamma",
      packageId: "starter",
      status: "active",
      setupFeePaidInr: 2999,
      monthlyFeeInr: 200,
    },
    {
      id: "sub_canc",
      tenantId: "ten_canc",
      packageId: "business",
      status: "cancelled",
      setupFeePaidInr: 5999,
      monthlyFeeInr: 400,
    },
  ]);

  await db.insert(domains).values([
    {
      id: "dom_alpha",
      tenantId: "ten_alpha",
      hostname: "alpha-shop.example",
      domainType: "custom",
      isPrimary: true,
      verificationStatus: "verified",
      sslStatus: "active",
    },
    {
      id: "dom_beta",
      tenantId: "ten_beta",
      hostname: "beta-shop.example",
      domainType: "custom",
      isPrimary: true,
      verificationStatus: "verified",
      sslStatus: "active",
    },
  ]);

  // Users & Store Owner memberships for integration tests
  await db.insert(users).values([
    {
      id: "usr_owner_alpha",
      email: "alpha-owner@test.example",
      passwordHash: pwHash,
      fullName: "Alpha Private Owner Name",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_owner_beta",
      email: "beta-owner@test.example",
      passwordHash: pwHash,
      fullName: "Beta Private Owner Name",
      isPlatformAdmin: false,
      status: "active",
    },
  ]);

  await db.insert(memberships).values([
    {
      id: "mem_alpha",
      userId: "usr_owner_alpha",
      tenantId: "ten_alpha",
      roleId: "store_owner",
      status: "active",
    },
    {
      id: "mem_beta",
      userId: "usr_owner_beta",
      tenantId: "ten_beta",
      roleId: "store_owner",
      status: "active",
    },
  ]);

  // Settings (including private ownerName that must NOT leak publicly)
  const alphaLogoKey = "tenants/ten_alpha/branding/logo.png";
  const alphaCatKey = "tenants/ten_alpha/categories/nath.webp";
  const alphaProdImg1 = "tenants/ten_alpha/products/nath-1.webp";
  const alphaProdImg2 = "tenants/ten_alpha/products/nath-2.webp";
  const alphaInactiveImg = "tenants/ten_alpha/products/draft-only.webp";
  const alphaUnlinkedImg = "tenants/ten_alpha/products/orphan.webp";
  const alphaPrivateDoc = "tenants/ten_alpha/agency-docs/contract.pdf";
  const betaProdImg = "tenants/ten_beta/products/silk-1.webp";

  r2Store.putObject(alphaLogoKey, "png-logo-bytes", "image/png");
  r2Store.putObject(alphaCatKey, "webp-cat-bytes", "image/webp");
  r2Store.putObject(alphaProdImg1, "webp-prod1-bytes", "image/webp");
  r2Store.putObject(alphaProdImg2, "webp-prod2-bytes", "image/webp");
  r2Store.putObject(alphaInactiveImg, "webp-draft-bytes", "image/webp");
  r2Store.putObject(alphaUnlinkedImg, "webp-orphan-bytes", "image/webp");
  r2Store.putObject(alphaPrivateDoc, "pdf-private-bytes", "application/pdf");
  r2Store.putObject(betaProdImg, "webp-beta-bytes", "image/webp");

  await db.insert(tenantSettings).values([
    {
      id: "tset_alpha",
      tenantId: "ten_alpha",
      brandJson: JSON.stringify({
        businessName: "Alpha Royal Jewels",
        businessNameMr: "अल्फा रॉयल ज्वेलरी",
        tagline: "Handcrafted Bridal Heritage",
        logoUrl: `/api/public/media?key=${encodeURIComponent(alphaLogoKey)}`,
        logoR2Key: alphaLogoKey,
        colors: { primary: "#43184A", accent: "#C5A059", background: "#FCF8FD" },
      }),
      contactJson: JSON.stringify({
        ownerName: "INTERNAL_SECRET_OWNER_NAME",
        email: "hello@alphajewels.example",
        phoneNumber: "9876543210",
        whatsappNumber: "+91 98765 43210",
        address: "MG Road, Pune",
        social: { instagramUrl: "https://instagram.com/alphajewels" },
      }),
      homepageJson: JSON.stringify({
        designVariant: "jewellery",
        jewelleryTemplate: { styleMode: "both" },
      }),
      seoJson: JSON.stringify({
        title: "Alpha Royal Jewels | Pune",
        description: "Bridal & Festive Jewellery",
      }),
      policiesJson: JSON.stringify({
        shippingNote: "Insured delivery across India",
      }),
    },
    {
      id: "tset_beta",
      tenantId: "ten_beta",
      brandJson: JSON.stringify({ businessName: "Beta Atelier" }),
      contactJson: JSON.stringify({ email: "care@beta.example", whatsappNumber: "919999999999" }),
      homepageJson: JSON.stringify({ designVariant: "premium" }),
      seoJson: JSON.stringify({ title: "Beta Atelier" }),
      policiesJson: JSON.stringify({}),
    },
    {
      id: "tset_gamma",
      tenantId: "ten_gamma",
      brandJson: JSON.stringify({ businessName: "Gamma Catalogue" }),
      contactJson: JSON.stringify({}),
      homepageJson: JSON.stringify({ designVariant: "basic" }),
      seoJson: JSON.stringify({}),
      policiesJson: JSON.stringify({}),
    },
  ]);

  // Categories
  await db.insert(categories).values([
    {
      id: "cat_alpha_thushi",
      tenantId: "ten_alpha",
      slug: "thushi",
      title: "Thushi",
      subtitle: "Beaded gold chokers",
      imageUrl: `/api/public/media?key=${encodeURIComponent(alphaCatKey)}`,
      gridSpan: "tall",
      sortOrder: 2,
      isActive: true,
    },
    {
      id: "cat_alpha_nath",
      tenantId: "ten_alpha",
      slug: "nath",
      title: "Nath",
      subtitle: "Bridal nose rings",
      imageUrl: `/api/public/media?key=${encodeURIComponent(alphaCatKey)}`,
      gridSpan: "standard",
      sortOrder: 1,
      isActive: true,
    },
    {
      id: "cat_alpha_empty",
      tenantId: "ten_alpha",
      slug: "bangles",
      title: "Bangles",
      subtitle: "Empty active category",
      imageUrl: "/images/bangles.webp",
      gridSpan: "standard",
      sortOrder: 3,
      isActive: true,
    },
    {
      id: "cat_alpha_inactive",
      tenantId: "ten_alpha",
      slug: "archived-gems",
      title: "Archived Gems",
      subtitle: "Inactive category",
      imageUrl: "/images/archived.webp",
      gridSpan: "standard",
      sortOrder: 4,
      isActive: false,
    },
    {
      id: "cat_beta_sarees",
      tenantId: "ten_beta",
      slug: "sarees",
      title: "Silk Sarees",
      subtitle: "Handloom silk",
      imageUrl: `/api/public/media?key=${encodeURIComponent(betaProdImg)}`,
      gridSpan: "standard",
      sortOrder: 1,
      isActive: true,
    },
    {
      id: "cat_gamma_rings",
      tenantId: "ten_gamma",
      slug: "rings",
      title: "Rings",
      subtitle: "Catalogue only",
      imageUrl: "/images/rings.webp",
      gridSpan: "standard",
      sortOrder: 1,
      isActive: true,
    },
  ]);

  // Products
  await db.insert(products).values([
    {
      id: "prod_alpha_1",
      tenantId: "ten_alpha",
      categoryId: "cat_alpha_nath",
      slug: "peshwai-pearl-nath",
      code: "AJ-NATH-01",
      name: "Peshwai Pearl Nath",
      priceInr: 18500,
      originalPriceInr: 22000,
      shortDescription: "Classic pearl bridal nath",
      craftDetailsJson: JSON.stringify(["22K antique finish", "Freshwater pearls"]),
      fabric: "Antique Gold",
      colorsJson: JSON.stringify([{ name: "Gold", hex: "#C5A059" }]),
      sizesJson: JSON.stringify(["Free Size"]),
      isNewArrival: true,
      isBestSeller: true,
      isTrending: false,
      isActive: true,
      createdAt: "2026-12-10T10:00:00.000Z",
    },
    {
      id: "prod_alpha_2",
      tenantId: "ten_alpha",
      categoryId: "cat_alpha_thushi",
      slug: "kolhapuri-thushi-set",
      code: "AJ-THU-02",
      name: "Kolhapuri Thushi Set",
      priceInr: 42000,
      originalPriceInr: null,
      shortDescription: "Traditional bridal thushi choker",
      craftDetailsJson: JSON.stringify(["Hand-woven beads"]),
      fabric: "22K Gold",
      colorsJson: JSON.stringify([{ name: "Antique Gold", hex: "#D4AF37" }]),
      sizesJson: JSON.stringify(["16 inch", "18 inch"]),
      isNewArrival: false,
      isBestSeller: true,
      isTrending: true,
      isActive: true,
      createdAt: "2026-12-12T10:00:00.000Z",
    },
    {
      id: "prod_alpha_3",
      tenantId: "ten_alpha",
      categoryId: "cat_alpha_nath",
      slug: "shared-royal-piece",
      code: "AJ-NATH-03",
      name: "Shared Royal Piece (Alpha)",
      priceInr: 9500,
      originalPriceInr: null,
      shortDescription: "Delicate festive piece",
      craftDetailsJson: JSON.stringify([]),
      fabric: "Gold Plated",
      colorsJson: JSON.stringify([]),
      sizesJson: JSON.stringify(["Free Size"]),
      isNewArrival: true,
      isBestSeller: false,
      isTrending: true,
      isActive: true,
      createdAt: "2026-12-15T10:00:00.000Z",
    },
    {
      id: "prod_alpha_inactive",
      tenantId: "ten_alpha",
      categoryId: "cat_alpha_nath",
      slug: "draft-hidden-nath",
      code: "AJ-DRAFT-99",
      name: "Draft Hidden Nath",
      priceInr: 15000,
      originalPriceInr: null,
      shortDescription: "Should never appear publicly",
      craftDetailsJson: JSON.stringify([]),
      fabric: "Gold",
      colorsJson: JSON.stringify([]),
      sizesJson: JSON.stringify([]),
      isNewArrival: true,
      isBestSeller: true,
      isTrending: true,
      isActive: false,
      createdAt: "2026-12-16T10:00:00.000Z",
    },
    {
      id: "prod_alpha_inact_cat",
      tenantId: "ten_alpha",
      categoryId: "cat_alpha_inactive",
      slug: "hidden-by-inactive-category",
      code: "AJ-ARCH-88",
      name: "Hidden By Inactive Category",
      priceInr: 11000,
      originalPriceInr: null,
      shortDescription: "Active product in inactive category",
      craftDetailsJson: JSON.stringify([]),
      fabric: "Silver",
      colorsJson: JSON.stringify([]),
      sizesJson: JSON.stringify([]),
      isNewArrival: false,
      isBestSeller: false,
      isTrending: false,
      isActive: true,
      createdAt: "2026-12-16T11:00:00.000Z",
    },
    {
      id: "prod_beta_shared",
      tenantId: "ten_beta",
      categoryId: "cat_beta_sarees",
      slug: "shared-royal-piece",
      code: "BA-SAR-01",
      name: "Shared Royal Piece (Beta)",
      priceInr: 29000,
      originalPriceInr: 32000,
      shortDescription: "Beta tenant product with same slug",
      craftDetailsJson: JSON.stringify(["Pure Mulberry Silk"]),
      fabric: "Kanjivaram Silk",
      colorsJson: JSON.stringify([{ name: "Maroon", hex: "#541522" }]),
      sizesJson: JSON.stringify(["Free Size"]),
      isNewArrival: true,
      isBestSeller: false,
      isTrending: false,
      isActive: true,
      createdAt: "2026-12-14T10:00:00.000Z",
    },
    {
      id: "prod_gamma_1",
      tenantId: "ten_gamma",
      categoryId: "cat_gamma_rings",
      slug: "catalogue-only-ring",
      code: "GC-RNG-01",
      name: "Catalogue Only Ring",
      priceInr: 12500,
      originalPriceInr: 15000,
      shortDescription: "Price must be hidden in catalogue_only mode",
      craftDetailsJson: JSON.stringify([]),
      fabric: "Gold",
      colorsJson: JSON.stringify([]),
      sizesJson: JSON.stringify(["12"]),
      isNewArrival: false,
      isBestSeller: false,
      isTrending: false,
      isActive: true,
      createdAt: "2026-12-11T10:00:00.000Z",
    },
  ]);

  await db.insert(productImages).values([
    {
      id: "img_alpha_1_b",
      tenantId: "ten_alpha",
      productId: "prod_alpha_1",
      r2Key: alphaProdImg2,
      url: `/api/public/media?key=${encodeURIComponent(alphaProdImg2)}`,
      sortOrder: 2,
      altText: "Back angle",
    },
    {
      id: "img_alpha_1_a",
      tenantId: "ten_alpha",
      productId: "prod_alpha_1",
      r2Key: alphaProdImg1,
      url: `/api/public/media?key=${encodeURIComponent(alphaProdImg1)}`,
      sortOrder: 1,
      altText: "Front angle",
    },
    {
      id: "img_alpha_draft",
      tenantId: "ten_alpha",
      productId: "prod_alpha_inactive",
      r2Key: alphaInactiveImg,
      url: `/api/public/media?key=${encodeURIComponent(alphaInactiveImg)}`,
      sortOrder: 1,
      altText: "Draft product image",
    },
    {
      id: "img_beta_1",
      tenantId: "ten_beta",
      productId: "prod_beta_shared",
      r2Key: betaProdImg,
      url: `/api/public/media?key=${encodeURIComponent(betaProdImg)}`,
      sortOrder: 1,
      altText: "Beta saree",
    },
  ]);

  // Inventory: prod_alpha_1 has 2 variants (5 - 2 = 3 available, 3 - 3 = 0 available -> total 3, inStock true)
  // prod_alpha_2 has 2 - 2 = 0 available -> inStock false
  await db.insert(inventory).values([
    {
      id: "inv_alpha_1a",
      tenantId: "ten_alpha",
      productId: "prod_alpha_1",
      sku: "AJ-NATH-01-FS",
      size: "Free Size",
      colorName: "Gold",
      quantity: 5,
      reservedQuantity: 2,
      lowStockThreshold: 2,
    },
    {
      id: "inv_alpha_1b",
      tenantId: "ten_alpha",
      productId: "prod_alpha_1",
      sku: "AJ-NATH-01-RS",
      size: "Small",
      colorName: "Rose Gold",
      quantity: 3,
      reservedQuantity: 3,
      lowStockThreshold: 2,
    },
    {
      id: "inv_alpha_2a",
      tenantId: "ten_alpha",
      productId: "prod_alpha_2",
      sku: "AJ-THU-02-16",
      size: "16 inch",
      colorName: "Antique Gold",
      quantity: 2,
      reservedQuantity: 2,
      lowStockThreshold: 2,
    },
    {
      id: "inv_beta_1",
      tenantId: "ten_beta",
      productId: "prod_beta_shared",
      sku: "BA-SAR-01-FS",
      size: "Free Size",
      colorName: "Maroon",
      quantity: 10,
      reservedQuantity: 1,
      lowStockThreshold: 3,
    },
  ]);

  const env: Record<string, unknown> = {
    DB: d1,
    TENANT_CACHE: kvStore.kv,
    MEDIA_BUCKET: r2Store.bucket,
    PLATFORM_PRIMARY_HOSTS: "api.webbharari.in,admin.webbharari.in,store-admin.webbharari.in",
    PLATFORM_ROOT_DOMAIN: "webbharari.in",
    AUTH_MFA_ENCRYPTION_KEY: TEST_MFA_KEY,
    ALLOWED_ORIGINS: "http://localhost:4001",
  };

  return {
    sqlite,
    d1,
    db,
    kvStore,
    r2Store,
    env,
    keys: {
      alphaLogoKey,
      alphaCatKey,
      alphaProdImg1,
      alphaProdImg2,
      alphaInactiveImg,
      alphaUnlinkedImg,
      alphaPrivateDoc,
      betaProdImg,
    },
    close: () => sqlite.close(),
  };
}
