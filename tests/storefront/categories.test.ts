import assert from "node:assert/strict";
import test from "node:test";
import {
  TEST_PASSWORD,
  callStorefrontWorker,
  extractAuthCookies,
  setupStorefrontTestContext,
} from "./fixtures.ts";

test("SF-CAT-001: Returns only active categories sorted by sortOrder with active product counts", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/categories");
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      tenantSlug: string;
      items: Array<{
        slug: string;
        title: string;
        sortOrder: number;
        activeProductCount: number;
      }>;
    };
    assert.equal(body.ok, true);
    assert.equal(body.tenantSlug, "alpha-jewels");
    assert.deepEqual(
      body.items.map((c) => c.slug),
      ["nath", "thushi", "bangles"]
    );
    // nath has 2 active products (prod_alpha_1, prod_alpha_3) and 1 inactive (prod_alpha_inactive)
    assert.equal(body.items[0].activeProductCount, 2);
    // thushi has 1 active product
    assert.equal(body.items[1].activeProductCount, 1);
    // bangles is an empty active category
    assert.equal(body.items[2].activeProductCount, 0);
  } finally {
    ctx.close();
  }
});

test("SF-CAT-003: Category creation and update maintain unique sortOrder and shift existing positions by +1", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const loginRes = await callStorefrontWorker(ctx.env, "/api/auth/login", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      body: { email: "alpha-owner@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    assert.equal(loginRes.status, 200);
    const cookies = extractAuthCookies(loginRes);

    // Existing active alpha categories: nath (1), thushi (2), bangles (3), archived-gems (4)
    // Create new category at position 2 -> thushi becomes 3, bangles becomes 4, archived-gems becomes 5
    const createAt2 = await callStorefrontWorker(ctx.env, "/api/store-admin/categories", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: {
        title: "Mangalsutra",
        imageUrl: "/images/mangalsutra.webp",
        sortOrder: 2,
      },
    });
    assert.equal(createAt2.status, 201);

    const list1 = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/categories");
    const body1 = (await list1.json()) as {
      items: Array<{ slug: string; sortOrder: number }>;
    };
    assert.deepEqual(
      body1.items.map((c) => [c.slug, c.sortOrder]),
      [
        ["nath", 1],
        ["mangalsutra", 2],
        ["thushi", 3],
        ["bangles", 4],
      ]
    );

    // Default create without sortOrder appends at max + 1 (6, since archived-gems is at 5)
    const createAppend = await callStorefrontWorker(ctx.env, "/api/store-admin/categories", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: {
        title: "Chokers",
        imageUrl: "/images/chokers.webp",
      },
    });
    assert.equal(createAppend.status, 201);
    const chokers = (await createAppend.json()) as { category: { id: string; sortOrder: number } };
    assert.equal(chokers.category.sortOrder, 6);

    // Move Chokers to position 1 -> nath (2), mangalsutra (3), thushi (4), bangles (5)
    const moveRes = await callStorefrontWorker(
      ctx.env,
      `/api/store-admin/categories/${chokers.category.id}`,
      {
        method: "PATCH",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: { sortOrder: 1 },
      }
    );
    assert.equal(moveRes.status, 200);

    const list2 = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/categories");
    const body2 = (await list2.json()) as {
      items: Array<{ slug: string; sortOrder: number }>;
    };
    assert.deepEqual(
      body2.items.map((c) => [c.slug, c.sortOrder]),
      [
        ["chokers", 1],
        ["nath", 2],
        ["mangalsutra", 3],
        ["thushi", 4],
        ["bangles", 5],
      ]
    );
  } finally {
    ctx.close();
  }
});

test("SF-CAT-002: Excludes inactive categories even when they contain active products", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const res = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/categories");
    assert.equal(res.status, 200);
    const body = (await res.json()) as { items: Array<{ slug: string }> };
    assert.equal(body.items.some((c) => c.slug === "archived-gems"), false);
  } finally {
    ctx.close();
  }
});

test("SF-CAT-003: Category creation and update maintain unique sortOrder and shift existing positions by +1", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const loginRes = await callStorefrontWorker(ctx.env, "/api/auth/login", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      body: { email: "alpha-owner@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    assert.equal(loginRes.status, 200);
    const cookies = extractAuthCookies(loginRes);

    // Existing active alpha categories: nath (1), thushi (2), bangles (3), archived-gems (4)
    // Create new category at position 2 -> thushi becomes 3, bangles becomes 4, archived-gems becomes 5
    const createAt2 = await callStorefrontWorker(ctx.env, "/api/store-admin/categories", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: {
        title: "Mangalsutra",
        imageUrl: "/images/mangalsutra.webp",
        sortOrder: 2,
      },
    });
    assert.equal(createAt2.status, 201);

    const list1 = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/categories");
    const body1 = (await list1.json()) as {
      items: Array<{ slug: string; sortOrder: number }>;
    };
    assert.deepEqual(
      body1.items.map((c) => [c.slug, c.sortOrder]),
      [
        ["nath", 1],
        ["mangalsutra", 2],
        ["thushi", 3],
        ["bangles", 4],
      ]
    );

    // Default create without sortOrder appends at max + 1 (6, since archived-gems is at 5)
    const createAppend = await callStorefrontWorker(ctx.env, "/api/store-admin/categories", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: cookies.sessionToken,
      csrfToken: cookies.csrfToken,
      body: {
        title: "Chokers",
        imageUrl: "/images/chokers.webp",
      },
    });
    assert.equal(createAppend.status, 201);
    const chokers = (await createAppend.json()) as { category: { id: string; sortOrder: number } };
    assert.equal(chokers.category.sortOrder, 6);

    // Move Chokers to position 1 -> nath (2), mangalsutra (3), thushi (4), bangles (5)
    const moveRes = await callStorefrontWorker(
      ctx.env,
      `/api/store-admin/categories/${chokers.category.id}`,
      {
        method: "PATCH",
        host: "store-admin.webbharari.in",
        origin: "https://store-admin.webbharari.in",
        sessionToken: cookies.sessionToken,
        csrfToken: cookies.csrfToken,
        body: { sortOrder: 1 },
      }
    );
    assert.equal(moveRes.status, 200);

    const list2 = await callStorefrontWorker(ctx.env, "/api/v1/storefront/alpha-jewels/categories");
    const body2 = (await list2.json()) as {
      items: Array<{ slug: string; sortOrder: number }>;
    };
    assert.deepEqual(
      body2.items.map((c) => [c.slug, c.sortOrder]),
      [
        ["chokers", 1],
        ["nath", 2],
        ["mangalsutra", 3],
        ["thushi", 4],
        ["bangles", 5],
      ]
    );
  } finally {
    ctx.close();
  }
});
