import assert from "node:assert/strict";
import test from "node:test";
import { and, eq } from "drizzle-orm";
import {
  customerPasswordResetTokens,
  customerSessions,
  customers,
  domains,
  memberships,
  tenantSettings,
  users,
} from "../../backend/src/database/schema.ts";
import {
  customerForgotPassword,
  customerResetPassword,
} from "../../backend/src/services/storefront/customer-auth.ts";
import { createInMemoryRateLimitStore } from "../../backend/src/auth/rate-limit.ts";
import {
  TEST_PASSWORD,
  callStorefrontWorker,
  extractAuthCookies,
  setupStorefrontTestContext,
} from "../storefront/fixtures.ts";

function extractCookieValue(res: Response, cookieName: string): string | null {
  const all =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : res.headers.get("set-cookie")
        ? [res.headers.get("set-cookie")!]
        : [];
  for (const header of all) {
    const first = header.split(";")[0]?.trim() ?? "";
    if (first.startsWith(`${cookieName}=`)) {
      const val = first.slice(cookieName.length + 1);
      return val ? decodeURIComponent(val) : "";
    }
  }
  return null;
}

async function seedTenantWebsiteUrl(
  ctx: Awaited<ReturnType<typeof setupStorefrontTestContext>>,
  tenantId: string,
  prodUrl: string,
  devUrl: string
) {
  const rows = await ctx.db
    .select()
    .from(tenantSettings)
    .where(eq(tenantSettings.tenantId, tenantId))
    .limit(1);
  if (rows[0]) {
    const hp = JSON.parse(rows[0].homepageJson || "{}") as Record<string, unknown>;
    hp.websiteConfig = { devWebsiteUrl: devUrl, prodWebsiteUrl: prodUrl };
    await ctx.db
      .update(tenantSettings)
      .set({ homepageJson: JSON.stringify(hp) })
      .where(eq(tenantSettings.tenantId, tenantId));
  }
}

function callWorkerCustom(
  env: Record<string, unknown>,
  urlPath: string,
  opts: {
    method?: string;
    body?: unknown;
    origin?: string;
    cookies?: Record<string, string>;
    csrfToken?: string;
    ip?: string;
    host?: string;
    extraHeaders?: Record<string, string>;
    https?: boolean;
  } = {}
) {
  const protocol = opts.https ? "https:" : "http:";
  const host = opts.host ?? (opts.https ? "api.webbharari.in" : "localhost:8787");
  const headers = new Headers(opts.extraHeaders ?? {});
  headers.set("host", host);
  if (opts.origin) headers.set("origin", opts.origin);
  if (opts.csrfToken) headers.set("x-csrf-token", opts.csrfToken);
  if (opts.ip) headers.set("cf-connecting-ip", opts.ip);
  if (opts.cookies) {
    const cookieStr = Object.entries(opts.cookies)
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join("; ");
    if (cookieStr) headers.set("cookie", cookieStr);
  }
  let reqBody: string | undefined;
  if (opts.body !== undefined) {
    headers.set("content-type", "application/json");
    reqBody = JSON.stringify(opts.body);
  }

  return (async () => {
    const worker = (await import("../../backend/src/index.ts")).default;
    const req = new Request(`${protocol}//${host}${urlPath}`, {
      method: opts.method ?? "GET",
      headers,
      body: reqBody,
    });
    return worker.fetch(req, env, {} as ExecutionContext);
  })();
}

test("CA-001 to CA-004: registration, normalization, duplicate guard, cross-tenant same email, and validation", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    // CA-004 invalid inputs
    const bad = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/register", {
      method: "POST",
      origin: "http://localhost:4001",
      ip: "10.0.0.1",
      body: {
        fullName: "A",
        email: "not-an-email",
        mobile: "abc",
        password: "short",
        confirmPassword: "different",
      },
    });
    assert.equal(bad.status, 400);
    const badBody = (await bad.json()) as { fieldErrors: Record<string, string> };
    assert.ok(badBody.fieldErrors.fullName);
    assert.ok(badBody.fieldErrors.email);
    assert.ok(badBody.fieldErrors.mobile);
    assert.ok(badBody.fieldErrors.password);
    assert.ok(badBody.fieldErrors.confirmPassword);

    // CA-001 successful registration on Tenant A
    const regA = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/register", {
      method: "POST",
      origin: "http://localhost:4001",
      ip: "10.0.0.2",
      body: {
        fullName: "Priya Kulkarni",
        email: "  PRIYA@Example.com ",
        mobile: "+91 98765 43210",
        password: "CustomerPass123",
        confirmPassword: "CustomerPass123",
      },
    });
    assert.equal(regA.status, 201);
    const rawA = await regA.text();
    assert.equal(rawA.includes("passwordHash"), false);
    assert.equal(rawA.includes("pbkdf2"), false);
    const bodyA = JSON.parse(rawA) as {
      customer: { email: string; emailVerified: boolean; accountStatus: string };
    };
    assert.equal(bodyA.customer.email, "priya@example.com");
    assert.equal(bodyA.customer.emailVerified, false);
    assert.equal(bodyA.customer.accountStatus, "active");

    // Ensure no admin user or membership was created
    const userMatch = await ctx.db
      .select()
      .from(users)
      .where(eq(users.email, "priya@example.com"));
    assert.equal(userMatch.length, 0);
    const memCountBefore = await ctx.db
      .select()
      .from(memberships)
      .where(eq(memberships.tenantId, "ten_alpha"));
    assert.equal(memCountBefore.length, 1); // only seeded alpha owner

    // CA-002 duplicate registration same tenant (case-insensitive)
    const dupA = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/register", {
      method: "POST",
      origin: "http://localhost:4001",
      ip: "10.0.0.3",
      body: {
        fullName: "Priya Duplicate",
        email: "Priya@EXAMPLE.com",
        password: "CustomerPass123",
        confirmPassword: "CustomerPass123",
      },
    });
    assert.equal(dupA.status, 409);

    // CA-003 same email registers independently on Tenant B
    const regB = await callWorkerCustom(ctx.env, "/api/v1/storefront/beta-atelier/auth/register", {
      method: "POST",
      origin: "http://localhost:4003",
      ip: "10.0.0.4",
      body: {
        fullName: "Priya Beta",
        email: "priya@example.com",
        password: "BetaCustomer99",
        confirmPassword: "BetaCustomer99",
      },
    });
    assert.equal(regB.status, 201);
  } finally {
    ctx.close();
  }
});

test("CA-005 to CA-010: login, cookie isolation, rotation, cross-tenant rejection, profile update, CSRF, expiration, logout", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/register", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      ip: "10.1.0.1",
      body: {
        fullName: "Ananya Deshmukh",
        email: "ananya@example.com",
        password: "StrongPass123",
        confirmPassword: "StrongPass123",
      },
    });

    // CA-006 wrong password
    const wrongPw = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/login", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      ip: "10.1.0.2",
      body: { email: "ananya@example.com", password: "WrongPassword1" },
    });
    assert.equal(wrongPw.status, 401);

    // CA-007 cross-tenant login fails with generic 401
    const crossLogin = await callWorkerCustom(ctx.env, "/api/v1/storefront/beta-atelier/auth/login", {
      method: "POST",
      origin: "https://beta-shop.example",
      https: true,
      ip: "10.1.0.3",
      body: { email: "ananya@example.com", password: "StrongPass123" },
    });
    assert.equal(crossLogin.status, 401);

    // CA-005 HTTPS login sets __Host-wb_cust_session + HttpOnly + Secure
    const login1 = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/login", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      ip: "10.1.0.4",
      body: { email: "ananya@example.com", password: "StrongPass123" },
    });
    assert.equal(login1.status, 200);
    const setCookies = login1.headers.getSetCookie();
    assert.ok(setCookies.some((c) => c.startsWith("__Host-wb_cust_session=") && c.includes("HttpOnly") && c.includes("Secure")));
    const tok1 = extractCookieValue(login1, "__Host-wb_cust_session");
    assert.ok(tok1);
    const body1 = (await login1.json()) as { customer: { lastLoginAt: string | null }; csrfToken: string };
    assert.ok(body1.customer.lastLoginAt);
    assert.ok(body1.csrfToken);

    // Re-login rotates old session token
    const login2 = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/login", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      ip: "10.1.0.4",
      cookies: { "__Host-wb_cust_session": tok1 },
      body: { email: "ananya@example.com", password: "StrongPass123" },
    });
    assert.equal(login2.status, 200);
    const tok2 = extractCookieValue(login2, "__Host-wb_cust_session");
    const csrf2 = ((await login2.json()) as { csrfToken: string }).csrfToken;
    assert.ok(tok2 && tok2 !== tok1);

    // Old rotated session token is now invalid
    const oldSess = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/session", {
      https: true,
      cookies: { "__Host-wb_cust_session": tok1 },
    });
    assert.equal(((await oldSess.json()) as { authenticated: boolean }).authenticated, false);

    // CA-008 valid session + cross-tenant session rejected + profile GET/PATCH + CSRF required
    const betaSess = await callWorkerCustom(ctx.env, "/api/v1/storefront/beta-atelier/auth/session", {
      https: true,
      cookies: { "__Host-wb_cust_session": tok2 },
    });
    assert.equal(((await betaSess.json()) as { authenticated: boolean }).authenticated, false);

    const noCsrfPatch = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/account/profile", {
      method: "PATCH",
      origin: "https://alpha-shop.example",
      https: true,
      cookies: { "__Host-wb_cust_session": tok2 },
      body: { fullName: "Ananya Edited", mobile: "9876543210" },
    });
    assert.equal(noCsrfPatch.status, 403);

    const goodPatch = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/account/profile", {
      method: "PATCH",
      origin: "https://alpha-shop.example",
      https: true,
      cookies: { "__Host-wb_cust_session": tok2 },
      csrfToken: csrf2,
      body: { fullName: "Ananya D. Patil", mobile: "+91 98222 11111" },
    });
    assert.equal(goodPatch.status, 200);
    const patchedBody = (await goodPatch.json()) as { customer: { fullName: string; mobile: string } };
    assert.equal(patchedBody.customer.fullName, "Ananya D. Patil");
    assert.equal(patchedBody.customer.mobile, "+91 98222 11111");

    // CA-009 logout requires CSRF and revokes session
    const badLogout = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/logout", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      cookies: { "__Host-wb_cust_session": tok2 },
    });
    assert.equal(badLogout.status, 403);

    const okLogout = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/logout", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      cookies: { "__Host-wb_cust_session": tok2 },
      csrfToken: csrf2,
    });
    assert.equal(okLogout.status, 200);

    const afterLogout = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/account/profile", {
      https: true,
      cookies: { "__Host-wb_cust_session": tok2 },
    });
    assert.equal(afterLogout.status, 401);

    // CA-010 expired session rejected
    const login3 = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/login", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      ip: "10.1.0.9",
      body: { email: "ananya@example.com", password: "StrongPass123" },
    });
    const tok3 = extractCookieValue(login3, "__Host-wb_cust_session")!;
    await ctx.db
      .update(customerSessions)
      .set({ expiresAt: "2020-01-01T00:00:00.000Z" })
      .where(eq(customerSessions.tenantId, "ten_alpha"));
    const expiredSess = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/session", {
      https: true,
      cookies: { "__Host-wb_cust_session": tok3 },
    });
    assert.equal(((await expiredSess.json()) as { authenticated: boolean }).authenticated, false);
  } finally {
    ctx.close();
  }
});

test("CA-011 to CA-013: forgot/reset password, trusted URL, replay prevention, cross-tenant token block, expiry, session revocation", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    await seedTenantWebsiteUrl(ctx, "ten_alpha", "https://alpha-shop.example", "http://localhost:4001");

    await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/register", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      ip: "10.2.0.1",
      body: {
        fullName: "Meera Joshi",
        email: "meera@example.com",
        password: "OldPassword123",
        confirmPassword: "OldPassword123",
      },
    });

    const loginRes = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/login", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      ip: "10.2.0.2",
      body: { email: "meera@example.com", password: "OldPassword123" },
    });
    const activeSessionTok = extractCookieValue(loginRes, "__Host-wb_cust_session")!;

    let capturedResetUrl = "";
    let capturedToken = "";
    const rlStore = createInMemoryRateLimitStore();

    // Forgot password for unknown email returns same 200 generic response
    const unknownRes = await customerForgotPassword(
      {
        db: ctx.db,
        requestUrl: "https://api.webbharari.in/api/v1/storefront/alpha-jewels/auth/forgot-password",
        headers: new Headers({ origin: "https://alpha-shop.example", "x-forwarded-host": "evil.example" }),
        allowedOrigins: ["alpha-shop.example"],
        rateLimitStore: rlStore,
        onResetTokenIssued: () => {
          throw new Error("Should not send email for unknown account");
        },
      },
      "alpha-jewels",
      { email: "nonexistent@example.com" }
    );
    assert.equal(unknownRes.status, 200);

    // Forgot password for real account uses TRUSTED website URL (ignores spoofed X-Forwarded-Host)
    const realRes = await customerForgotPassword(
      {
        db: ctx.db,
        requestUrl: "https://api.webbharari.in/api/v1/storefront/alpha-jewels/auth/forgot-password",
        headers: new Headers({
          origin: "https://alpha-shop.example",
          "x-forwarded-host": "evil-phish.example",
        }),
        allowedOrigins: ["alpha-shop.example"],
        rateLimitStore: rlStore,
        onResetTokenIssued: (payload) => {
          capturedResetUrl = payload.resetUrl;
          capturedToken = payload.token;
        },
      },
      "alpha-jewels",
      { email: "meera@example.com" }
    );
    assert.equal(realRes.status, 200);
    assert.ok(
      capturedResetUrl.startsWith("http://localhost:4001/account?mode=reset&token=") ||
        capturedResetUrl.startsWith("https://alpha-shop.example/account?mode=reset&token="),
      `Unexpected reset URL: ${capturedResetUrl}`
    );
    assert.equal(capturedResetUrl.includes("evil-phish"), false);
    assert.ok(capturedToken);

    // Token cannot cross tenant boundaries
    const crossTenantReset = await customerResetPassword(
      {
        db: ctx.db,
        requestUrl: "https://api.webbharari.in/api/v1/storefront/beta-atelier/auth/reset-password",
        headers: new Headers({ origin: "https://beta-shop.example" }),
        allowedOrigins: ["beta-shop.example"],
        rateLimitStore: rlStore,
      },
      "beta-atelier",
      { token: capturedToken, password: "NewPassword456", confirmPassword: "NewPassword456" }
    );
    assert.equal(crossTenantReset.status, 400);

    // Valid reset succeeds and revokes active session
    const okReset = await customerResetPassword(
      {
        db: ctx.db,
        requestUrl: "https://api.webbharari.in/api/v1/storefront/alpha-jewels/auth/reset-password",
        headers: new Headers({ origin: "https://alpha-shop.example" }),
        allowedOrigins: ["alpha-shop.example"],
        rateLimitStore: rlStore,
      },
      "alpha-jewels",
      { token: capturedToken, password: "NewPassword456", confirmPassword: "NewPassword456" }
    );
    assert.equal(okReset.status, 200);

    // Replay rejected
    const replay = await customerResetPassword(
      {
        db: ctx.db,
        requestUrl: "https://api.webbharari.in/api/v1/storefront/alpha-jewels/auth/reset-password",
        headers: new Headers({ origin: "https://alpha-shop.example" }),
        allowedOrigins: ["alpha-shop.example"],
        rateLimitStore: rlStore,
      },
      "alpha-jewels",
      { token: capturedToken, password: "AnotherPassword7", confirmPassword: "AnotherPassword7" }
    );
    assert.equal(replay.status, 400);

    // Previous customer session revoked
    const revokedSess = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/session", {
      https: true,
      cookies: { "__Host-wb_cust_session": activeSessionTok },
    });
    assert.equal(((await revokedSess.json()) as { authenticated: boolean }).authenticated, false);

    // Old password rejected, new password works
    const oldPwLogin = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/login", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      ip: "10.2.0.5",
      body: { email: "meera@example.com", password: "OldPassword123" },
    });
    assert.equal(oldPwLogin.status, 401);

    const newPwLogin = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/login", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      ip: "10.2.0.6",
      body: { email: "meera@example.com", password: "NewPassword456" },
    });
    assert.equal(newPwLogin.status, 200);

    // CA-013 expired token rejected
    let expToken = "";
    await customerForgotPassword(
      {
        db: ctx.db,
        requestUrl: "https://api.webbharari.in/api/v1/storefront/alpha-jewels/auth/forgot-password",
        headers: new Headers({ origin: "https://alpha-shop.example" }),
        allowedOrigins: ["alpha-shop.example"],
        rateLimitStore: rlStore,
        onResetTokenIssued: (p) => {
          expToken = p.token;
        },
      },
      "alpha-jewels",
      { email: "meera@example.com" }
    );
    await ctx.db
      .update(customerPasswordResetTokens)
      .set({ expiresAt: "2020-01-01T00:00:00.000Z" })
      .where(eq(customerPasswordResetTokens.tenantId, "ten_alpha"));
    const expRes = await customerResetPassword(
      {
        db: ctx.db,
        requestUrl: "https://api.webbharari.in/api/v1/storefront/alpha-jewels/auth/reset-password",
        headers: new Headers({ origin: "https://alpha-shop.example" }),
        allowedOrigins: ["alpha-shop.example"],
        rateLimitStore: rlStore,
      },
      "alpha-jewels",
      { token: expToken, password: "FreshPassword99", confirmPassword: "FreshPassword99" }
    );
    assert.equal(expRes.status, 400);
  } finally {
    ctx.close();
  }
});

test("CA-014 to CA-018: admin isolation, Store Admin customer management & suspension, suspended tenant, rate limit, CORS", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/register", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      ip: "10.3.0.1",
      body: {
        fullName: "Sneha Pawar",
        email: "sneha@example.com",
        mobile: "9890011223",
        password: "CustomerPass123",
        confirmPassword: "CustomerPass123",
      },
    });
    const custLogin = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/login", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      ip: "10.3.0.2",
      body: { email: "sneha@example.com", password: "CustomerPass123" },
    });
    const custTok = extractCookieValue(custLogin, "__Host-wb_cust_session")!;
    const custId = ((await custLogin.json()) as { customer: { id: string } }).customer.id;

    // CA-014 customer session cannot access Store Admin or Super Admin
    const custHitsStoreAdmin = await callWorkerCustom(ctx.env, "/api/store-admin/customers", {
      https: true,
      host: "store-admin.webbharari.in",
      cookies: { "__Host-wb_cust_session": custTok, "__Host-ddo_session": custTok },
    });
    assert.equal(custHitsStoreAdmin.status, 401);

    const custHitsSuperAdmin = await callWorkerCustom(ctx.env, "/api/super-admin/overview", {
      https: true,
      host: "admin.webbharari.in",
      cookies: { "__Host-wb_cust_session": custTok, "__Host-ddo_session": custTok },
    });
    assert.equal(custHitsSuperAdmin.status, 401);

    // Store Admin Alpha lists & manages its customer; Beta CANNOT view Alpha's customer
    const alphaAdminLogin = await callStorefrontWorker(ctx.env, "/api/auth/login", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      body: { email: "alpha-owner@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const alphaCookies = extractAuthCookies(alphaAdminLogin);

    const betaAdminLogin = await callStorefrontWorker(ctx.env, "/api/auth/login", {
      method: "POST",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      body: { email: "beta-owner@test.example", password: TEST_PASSWORD, portal: "store_admin" },
    });
    const betaCookies = extractAuthCookies(betaAdminLogin);

    const alphaList = await callStorefrontWorker(ctx.env, "/api/store-admin/customers?search=sneha", {
      host: "store-admin.webbharari.in",
      sessionToken: alphaCookies.sessionToken,
    });
    assert.equal(alphaList.status, 200);
    const alphaListRaw = await alphaList.text();
    assert.equal(alphaListRaw.includes("passwordHash"), false);
    const alphaListBody = JSON.parse(alphaListRaw) as { items: Array<{ id: string; email: string }> };
    assert.equal(alphaListBody.items.length, 1);
    assert.equal(alphaListBody.items[0].id, custId);

    const betaReadAlphaCust = await callStorefrontWorker(ctx.env, `/api/store-admin/customers/${custId}`, {
      host: "store-admin.webbharari.in",
      sessionToken: betaCookies.sessionToken,
    });
    assert.equal(betaReadAlphaCust.status, 404);

    // Suspend customer -> revokes active session immediately & blocks login
    const suspendRes = await callStorefrontWorker(ctx.env, `/api/store-admin/customers/${custId}`, {
      method: "PATCH",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: alphaCookies.sessionToken,
      csrfToken: alphaCookies.csrfToken,
      body: { accountStatus: "suspended" },
    });
    assert.equal(suspendRes.status, 200);
    assert.equal(((await suspendRes.json()) as { revokedSessionsCount: number }).revokedSessionsCount, 1);

    const afterSuspendSess = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/session", {
      https: true,
      cookies: { "__Host-wb_cust_session": custTok },
    });
    assert.equal(((await afterSuspendSess.json()) as { authenticated: boolean }).authenticated, false);

    const suspendedLogin = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/login", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      ip: "10.3.0.7",
      body: { email: "sneha@example.com", password: "CustomerPass123" },
    });
    assert.equal(suspendedLogin.status, 403);

    // Reactivate restores login
    await callStorefrontWorker(ctx.env, `/api/store-admin/customers/${custId}`, {
      method: "PATCH",
      host: "store-admin.webbharari.in",
      origin: "https://store-admin.webbharari.in",
      sessionToken: alphaCookies.sessionToken,
      csrfToken: alphaCookies.csrfToken,
      body: { accountStatus: "active" },
    });
    const relogin = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/login", {
      method: "POST",
      origin: "https://alpha-shop.example",
      https: true,
      ip: "10.3.0.8",
      body: { email: "sneha@example.com", password: "CustomerPass123" },
    });
    assert.equal(relogin.status, 200);

    // CA-016 suspended tenant & cancelled subscription blocked
    const suspTen = await callWorkerCustom(ctx.env, "/api/v1/storefront/susp-store/auth/register", {
      method: "POST",
      origin: "http://localhost:4001",
      ip: "10.3.0.9",
      body: {
        fullName: "Test",
        email: "t@example.com",
        password: "Password123",
        confirmPassword: "Password123",
      },
    });
    assert.equal(suspTen.status, 403);

    const cancTen = await callWorkerCustom(ctx.env, "/api/v1/storefront/cancelled-sub-store/auth/register", {
      method: "POST",
      origin: "http://localhost:4001",
      ip: "10.3.0.10",
      body: {
        fullName: "Test",
        email: "t@example.com",
        password: "Password123",
        confirmPassword: "Password123",
      },
    });
    assert.equal(cancTen.status, 403);

    // CA-018 CSRF origin mismatch + dynamic CORS on verified tenant custom domain
    const evilOrigin = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/login", {
      method: "POST",
      origin: "https://attacker.example",
      https: true,
      ip: "10.3.0.11",
      body: { email: "sneha@example.com", password: "CustomerPass123" },
    });
    assert.equal(evilOrigin.status, 403);
    assert.equal(evilOrigin.headers.get("access-control-allow-origin"), null);

    const corsPreflight = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/login", {
      method: "OPTIONS",
      origin: "https://alpha-shop.example",
      https: true,
    });
    assert.equal(corsPreflight.status, 204);
    assert.equal(corsPreflight.headers.get("access-control-allow-origin"), "https://alpha-shop.example");
    assert.equal(corsPreflight.headers.get("access-control-allow-credentials"), "true");

    // CA-017 rate limit repeated login abuse
    let saw429 = false;
    for (let i = 0; i < 7; i++) {
      const r = await callWorkerCustom(ctx.env, "/api/v1/storefront/alpha-jewels/auth/login", {
        method: "POST",
        origin: "https://alpha-shop.example",
        https: true,
        ip: "10.9.9.9",
        body: { email: "ratelimit@example.com", password: "WrongPassword1" },
      });
      if (r.status === 429) {
        saw429 = true;
        break;
      }
    }
    assert.equal(saw429, true);

    // Ensure admin users & memberships untouched and customer linked to null userId
    const custRow = await ctx.db
      .select()
      .from(customers)
      .where(and(eq(customers.id, custId), eq(customers.tenantId, "ten_alpha")))
      .limit(1);
    assert.equal(custRow[0]?.userId, null);
    void domains;
  } finally {
    ctx.close();
  }
});

test("CA-019: enforceEntitlement flag blocks basic/non-customerAuth packages when enabled", async () => {
  const ctx = await setupStorefrontTestContext();
  try {
    const blocked = await callWorkerCustom(
      { ...ctx.env, ENFORCE_CUSTOMER_AUTH_ENTITLEMENT: "true" },
      "/api/v1/storefront/gamma-cat/auth/register",
      {
        method: "POST",
        origin: "http://localhost:4001",
        ip: "10.4.0.1",
        body: {
          fullName: "Gamma User",
          email: "gamma@example.com",
          password: "Password123",
          confirmPassword: "Password123",
        },
      }
    );
    assert.equal(blocked.status, 403);
    assert.equal(((await blocked.json()) as { code: string }).code, "FEATURE_NOT_ENABLED");

    const allowed = await callWorkerCustom(
      { ...ctx.env, ENFORCE_CUSTOMER_AUTH_ENTITLEMENT: "true" },
      "/api/v1/storefront/beta-atelier/auth/register",
      {
        method: "POST",
        origin: "http://localhost:4003",
        ip: "10.4.0.2",
        body: {
          fullName: "Beta User",
          email: "beta-cust@example.com",
          password: "Password123",
          confirmPassword: "Password123",
        },
      }
    );
    assert.equal(allowed.status, 201);
  } finally {
    ctx.close();
  }
});
