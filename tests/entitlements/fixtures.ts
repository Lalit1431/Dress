import { hashPassword } from "../../backend/src/auth/crypto.ts";
import {
  categories,
  memberships,
  subscriptions,
  tenants,
  tenantSettings,
  users,
} from "../../backend/src/database/schema.ts";
import { TEST_MFA_KEY, TEST_PASSWORD, createInMemoryD1, createMemoryKv } from "../auth/fixtures.ts";
import {
  callStorefrontWorker,
  createMemoryR2,
  extractAuthCookies,
} from "../storefront/fixtures.ts";

export { TEST_PASSWORD, callStorefrontWorker, extractAuthCookies };

export async function setupEntitlementsTestContext() {
  const { sqlite, d1, db } = createInMemoryD1();
  const kvStore = createMemoryKv();
  const r2Store = createMemoryR2();
  const pwHash = await hashPassword(TEST_PASSWORD);

  await db.insert(tenants).values([
    {
      id: "ten_starter",
      slug: "starter-shop",
      businessName: "Starter Shop",
      industryType: "jewellery",
      packageId: "starter",
      businessMode: "catalogue_whatsapp",
      status: "active",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en"]),
    },
    {
      id: "ten_business",
      slug: "business-shop",
      businessName: "Business Shop",
      industryType: "jewellery",
      packageId: "business",
      businessMode: "catalogue_whatsapp",
      status: "active",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en", "mr"]),
    },
    {
      id: "ten_premium",
      slug: "premium-shop",
      businessName: "Premium Shop",
      industryType: "clothing",
      packageId: "premium",
      businessMode: "ecommerce",
      status: "active",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en", "mr"]),
    },
    {
      id: "ten_catonly",
      slug: "catonly-shop",
      businessName: "Catalogue Only Shop",
      industryType: "jewellery",
      packageId: "starter",
      businessMode: "catalogue_only",
      status: "active",
      defaultLocale: "en",
      supportedLocalesJson: JSON.stringify(["en"]),
    },
  ]);

  await db.insert(subscriptions).values([
    {
      id: "sub_starter",
      tenantId: "ten_starter",
      packageId: "starter",
      status: "active",
      setupFeePaidInr: 2999,
      monthlyFeeInr: 200,
    },
    {
      id: "sub_business",
      tenantId: "ten_business",
      packageId: "business",
      status: "active",
      setupFeePaidInr: 5999,
      monthlyFeeInr: 400,
    },
    {
      id: "sub_premium",
      tenantId: "ten_premium",
      packageId: "premium",
      status: "active",
      setupFeePaidInr: 9999,
      monthlyFeeInr: 600,
    },
    {
      id: "sub_catonly",
      tenantId: "ten_catonly",
      packageId: "starter",
      status: "active",
      setupFeePaidInr: 2999,
      monthlyFeeInr: 200,
    },
  ]);

  await db.insert(users).values([
    {
      id: "usr_starter",
      email: "starter@test.example",
      passwordHash: pwHash,
      fullName: "Starter Owner",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_business",
      email: "business@test.example",
      passwordHash: pwHash,
      fullName: "Business Owner",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_premium",
      email: "premium@test.example",
      passwordHash: pwHash,
      fullName: "Premium Owner",
      isPlatformAdmin: false,
      status: "active",
    },
    {
      id: "usr_catonly",
      email: "catonly@test.example",
      passwordHash: pwHash,
      fullName: "CatOnly Owner",
      isPlatformAdmin: false,
      status: "active",
    },
  ]);

  await db.insert(memberships).values([
    {
      id: "mem_starter",
      userId: "usr_starter",
      tenantId: "ten_starter",
      roleId: "store_owner",
      status: "active",
    },
    {
      id: "mem_business",
      userId: "usr_business",
      tenantId: "ten_business",
      roleId: "store_owner",
      status: "active",
    },
    {
      id: "mem_premium",
      userId: "usr_premium",
      tenantId: "ten_premium",
      roleId: "store_owner",
      status: "active",
    },
    {
      id: "mem_catonly",
      userId: "usr_catonly",
      tenantId: "ten_catonly",
      roleId: "store_owner",
      status: "active",
    },
  ]);

  await db.insert(tenantSettings).values([
    {
      id: "tset_starter",
      tenantId: "ten_starter",
      brandJson: JSON.stringify({ businessName: "Starter Shop" }),
      contactJson: JSON.stringify({ whatsappNumber: "919111111111" }),
      homepageJson: JSON.stringify({ designVariant: "basic" }),
      seoJson: JSON.stringify({ title: "Starter Shop" }),
      policiesJson: JSON.stringify({}),
    },
    {
      id: "tset_business",
      tenantId: "ten_business",
      brandJson: JSON.stringify({ businessName: "Business Shop" }),
      contactJson: JSON.stringify({ whatsappNumber: "919222222222" }),
      homepageJson: JSON.stringify({ designVariant: "jewellery" }),
      seoJson: JSON.stringify({ title: "Business Shop" }),
      policiesJson: JSON.stringify({}),
    },
    {
      id: "tset_premium",
      tenantId: "ten_premium",
      brandJson: JSON.stringify({ businessName: "Premium Shop" }),
      contactJson: JSON.stringify({ whatsappNumber: "919333333333" }),
      homepageJson: JSON.stringify({ designVariant: "premium" }),
      seoJson: JSON.stringify({ title: "Premium Shop" }),
      policiesJson: JSON.stringify({}),
    },
  ]);

  await db.insert(categories).values([
    {
      id: "cat_starter_1",
      tenantId: "ten_starter",
      slug: "rings",
      title: "Rings",
      subtitle: "Starter rings",
      imageUrl: "/images/rings.webp",
      gridSpan: "standard",
      sortOrder: 1,
      isActive: true,
    },
    {
      id: "cat_business_1",
      tenantId: "ten_business",
      slug: "nath",
      title: "Nath",
      subtitle: "Business nath",
      imageUrl: "/images/nath.webp",
      gridSpan: "standard",
      sortOrder: 1,
      isActive: true,
    },
    {
      id: "cat_premium_1",
      tenantId: "ten_premium",
      slug: "lehengas",
      title: "Lehengas",
      subtitle: "Premium lehengas",
      imageUrl: "/images/lehengas.webp",
      gridSpan: "standard",
      sortOrder: 1,
      isActive: true,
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
    close: () => sqlite.close(),
  };
}

export async function loginStoreOwner(env: Record<string, unknown>, email: string) {
  const res = await callStorefrontWorker(env, "/api/auth/login", {
    method: "POST",
    host: "store-admin.webbharari.in",
    origin: "https://store-admin.webbharari.in",
    body: { email, password: TEST_PASSWORD, portal: "store_admin" },
  });
  return { res, cookies: extractAuthCookies(res) };
}
