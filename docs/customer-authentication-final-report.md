# Customer Authentication — Final Implementation & Verification Report

**Date:** 2026-12-21  
**Branch:** `feature/backend-first-architecture`  
**Scope:** Tenant-isolated Email & Password Customer Authentication across `backend/`, `shared/`, `store-admin/`, `clients/designer-dresses/`, and `clients/demo-jewellery/`.  
**Out-of-Scope Preserved:** No Google Login, social login, SMS/WhatsApp OTP, saved addresses, cloud cart synchronization, orders, or online payments were introduced.

---

## 1. Implemented Functionality

- **Customer Registration:** Full name, email (normalized lowercase), optional mobile, password (8–128 chars, letter + number), confirm password, atomic duplicate check per tenant, rate limiting, `email_verified = 0` (never falsely verified), zero admin `users`/`memberships` rows.
- **Customer Login:** Constant-time PBKDF2-SHA256 verification (reusing `backend/src/auth/crypto.ts`), generic `401 INVALID_CREDENTIALS` on unknown email/wrong password, suspended account rejection (`403 ACCOUNT_SUSPENDED` after password verification), session token rotation on login, brute-force rate limiting (per IP + per tenant/email).
- **Session Management & Logout:** Server-side `customer_sessions` table, separate customer cookie namespace (`__Host-wb_cust_session` / `__Host-wb_cust_csrf` over HTTPS, `wb_cust_session` / `wb_cust_csrf` on local HTTP), `HttpOnly` session cookie, `SameSite=Lax`, CSRF header validation (`x-csrf-token`) on authenticated mutations, 7-day TTL, explicit server-side revocation on logout, password reset, and Store Admin suspension.
- **Forgot & Reset Password:** Reuses `backend/src/services/email/gmail.ts` (`sendCustomerPasswordResetEmail`), generic HTTP `200` response regardless of account existence/status, cryptographically random token stored solely as SHA-256 hash (`token_hash`), 15-minute expiry, atomic single-use consumption scoped to tenant, trusted reset link built strictly from DB-driven `resolveTenantWebsiteConfiguration` (never trusts `Host`, `Origin`, or `X-Forwarded-Host`), revokes all previous customer sessions upon reset.
- **Customer Profile:** `GET` and `PATCH /api/v1/storefront/:tenant/account/profile` for viewing account info and editing full name and mobile number (email verification status shown honestly as unverified).
- **Common Store Admin Customers Module:** New `Customers` tab in `store-admin/` connected to live tenant-scoped D1 data with search, status filter (`All`, `Active`, `Suspended`), pagination, customer details modal, and activate/suspend actions (suspending immediately revokes active `customer_sessions`). Zero fictional order counts or revenue shown.
- **Designer Dresses Integration (`clients/designer-dresses/`, port 4003):** Integrated into `AccountModal.tsx` (Sign In, Create Account, Forgot Password, show/hide password, signed-in summary, guest shopping preserved), static export-compatible `/account` page (profile editing + `?mode=reset&token=...`), and `Header.tsx` customer first-name display. Preserves burgundy/ivory/gold fashion design.
- **Jewellery Integration (`clients/demo-jewellery/`, port 4001):** Integrated independently using Jewellery's own heritage mahogany/gold rounded pill aesthetic (not copied Designer Dresses styling), `AccountModal.tsx`, static export-compatible `/account` page, `Header.tsx`, and `JewelleryHeaderV2.tsx` account button + signed-in name display.
- **Guest Shopping Unchanged:** Product catalogue, categories, details, search, cart, wishlist, and WhatsApp enquiry/ordering remain fully usable without login.

---

## 2. Architecture Decisions

1. **Separate Security Boundary:** Customers stay in `customers`, with dedicated `customer_sessions` and `customer_password_reset_tokens` tables. Customer accounts always have `user_id = NULL`, never enter `users`/`memberships`/`sessions`, and never consume staff or product quotas.
2. **Cookie & Origin Isolation:** Admin auth uses `__Host-ddo_session` / `__Host-ddo_csrf`. Customer auth uses `__Host-wb_cust_session` / `__Host-wb_cust_csrf` (HTTPS) and `wb_cust_session` / `wb_cust_csrf` (local HTTP). Admin guards never read customer cookies, and customer guards never read admin cookies. Zero tokens or passwords are stored in `localStorage` (`csrfToken` is kept strictly in memory).
3. **Custom-Domain Authentication Compatibility:**
   - Verified tenant custom domains and configured `devWebsiteUrl`/`prodWebsiteUrl` are dynamically allowed for credentialed CORS strictly on `/api/v1/storefront/:tenant/(auth|account)/*` via `isTrustedTenantOrigin()` in `backend/src/index.ts`.
   - Because Safari ITP / Firefox ETP / Brave can block third-party cross-site cookies between `https://shop.clientdomain.com` and `https://api.webbharari.in`, **recommended production deployment** is a same-origin proxy (Cloudflare Worker Route or Cloudflare Pages Function forwarding `https://shop.clientdomain.com/api/*` → `https://api.webbharari.in/api/*`), making `__Host-wb_cust_session` strictly first-party while preserving `output: "export"`.
4. **Package Entitlement Compatibility (No Unauthorized Changes):**
   - Existing `package_features` rows were **not modified** (`customerAuth` remains enabled on `advanced` only — e.g. `vastra-udyof` — and unset on `premium`/`basic` — e.g. `jwellary`).
   - Backend enforces an explicit `enabled = false` DB row immediately. When `ENFORCE_CUSTOMER_AUTH_ENTITLEMENT=true` is set, non-`customerAuth` packages return `403 FEATURE_NOT_ENABLED` (verified in `CA-019`). Without that flag locally, both `vastra-udyof` and `jwellary` work out of the box for local acceptance testing.
   - **Proposed Package Allocation (awaiting approval before changing DB):** Enable `customerAuth` across `basic` (Starter), `premium` (Business), and `advanced` (Premium), or `premium` + `advanced` if you want it gated as a Business+ capability.
5. **Turbopack Fix Discovered During Verification:** `store-admin/next.config.ts` previously set `turbopack.root` to `store-admin/`, blocking resolution of existing `@shared/contracts/variants` imports in `ProductFormModal.tsx` and `product-io.ts`. Updated `turbopack.root` to the repository root so `store-admin` builds cleanly with zero errors.

---

## 3. Modified & Added Files

### Shared Contracts
- `shared/contracts/customer-auth.ts` *(new)*

### Backend
- `backend/migrations/0010_customer_authentication.sql` *(new)*
- `backend/src/database/schema.ts` *(extended `customers`, added `customerSessions`, `customerPasswordResetTokens`)*
- `backend/src/auth/cookies.ts` *(separate customer cookie helpers)*
- `backend/src/auth/rate-limit.ts` *(customer auth rate limit policies)*
- `backend/src/services/email/gmail.ts` *(`sendCustomerPasswordResetEmail`)*
- `backend/src/services/storefront/customer-auth.ts` *(new)*
- `backend/src/services/store-admin/service.ts` *(`listAdminCustomers`, `getAdminCustomerById`, `updateAdminCustomerStatus`)*
- `backend/src/api/v1/storefront/_shared.ts` *(`buildCustomerAuthDeps`, `toCustomerJsonResponse`)*
- `backend/src/api/v1/storefront/[tenant]/auth/register/route.ts` *(new)*
- `backend/src/api/v1/storefront/[tenant]/auth/login/route.ts` *(new)*
- `backend/src/api/v1/storefront/[tenant]/auth/logout/route.ts` *(new)*
- `backend/src/api/v1/storefront/[tenant]/auth/session/route.ts` *(new)*
- `backend/src/api/v1/storefront/[tenant]/auth/forgot-password/route.ts` *(new)*
- `backend/src/api/v1/storefront/[tenant]/auth/reset-password/route.ts` *(new)*
- `backend/src/api/v1/storefront/[tenant]/account/profile/route.ts` *(new)*
- `backend/src/api/store-admin/customers/route.ts` *(new)*
- `backend/src/api/store-admin/customers/[id]/route.ts` *(new)*
- `backend/src/index.ts` *(registered 9 routes + `isAllowedOriginForRequest`)*

### Store Admin (`store-admin/`)
- `store-admin/next.config.ts` *(Turbopack repo root for `@shared/*`)*
- `store-admin/src/components/dashboard/types.ts` *(`customers` tab + EN/MR labels)*
- `store-admin/src/components/dashboard/StoreAdminSidebar.tsx` *(Customers nav item)*
- `store-admin/src/components/customers/CustomersManagement.tsx` *(new)*
- `store-admin/src/components/StoreAdminApp.tsx` *(wired `CustomersManagement`)*

### Designer Dresses (`clients/designer-dresses/`)
- `clients/designer-dresses/src/lib/storefront/customer-auth.ts` *(new)*
- `clients/designer-dresses/src/components/shared/providers/CustomerAuthProvider.tsx` *(new)*
- `clients/designer-dresses/src/components/shared/layout/AccountModal.tsx` *(upgraded)*
- `clients/designer-dresses/src/components/shared/account/AccountPageClient.tsx` *(new)*
- `clients/designer-dresses/src/app/account/page.tsx` *(new)*
- `clients/designer-dresses/src/app/layout.tsx` *(mounted `CustomerAuthProvider`)*
- `clients/designer-dresses/src/components/shared/layout/Header.tsx` *(shows customer first name)*

### Jewellery (`clients/demo-jewellery/`)
- `clients/demo-jewellery/src/lib/storefront/customer-auth.ts` *(new)*
- `clients/demo-jewellery/src/components/shared/providers/CustomerAuthProvider.tsx` *(new)*
- `clients/demo-jewellery/src/components/shared/layout/AccountModal.tsx` *(upgraded — Jewellery theme)*
- `clients/demo-jewellery/src/components/shared/account/AccountPageClient.tsx` *(new — Jewellery theme)*
- `clients/demo-jewellery/src/app/account/page.tsx` *(new)*
- `clients/demo-jewellery/src/app/layout.tsx` *(mounted `CustomerAuthProvider`)*
- `clients/demo-jewellery/src/components/shared/layout/Header.tsx` *(shows customer first name)*
- `clients/demo-jewellery/src/components/jewellery/templates/maison/v2/JewelleryHeaderV2.tsx` *(account button + first name)*

### Tests & Scripts
- `tests/customer-auth/customer-auth.test.ts` *(new — `CA-001` to `CA-019`)*
- `scripts/verify-customer-auth.mjs` *(new — read-only local HTTP smoke check)*
- `package.json` *(added `"test:customer-auth"`)*

---

## 4. Database Migration & Backup Status

- **Backup Directory:** `D:\Flairminds\Website\dress\.wrangler\backups\pre-0010-2026-12-21T18-23-34` (full copy of local D1 + R2 state before migration).
- **Migration Applied:** `0010_customer_authentication.sql` (15 SQL commands executed cleanly against local `dress-saas-db` persisted at `.wrangler/state/v3/d1`).
- **Schema Verified:**
  - `customers` extended with `password_hash`, `account_status`, `email_verified`, `last_login_at`, `updated_at`.
  - Unique case-insensitive index `uq_customers_tenant_email_lower` on `(tenant_id, lower(email))`.
  - New tables: `customer_sessions`, `customer_password_reset_tokens`.
- **Integrity:** `PRAGMA integrity_check = ok`, `PRAGMA foreign_key_check = 0` violations.

### Before vs After Local D1 Counts

| Metric | Before `0010` | After `0010` |
| :--- | ---: | ---: |
| Applied Migrations | 10 (`0000`–`0009`) | 11 (`0000`–`0010`) |
| `tenants` | 2 | 2 |
| `users` (Admins) | 3 | 3 |
| `customers` | 0 | 0 |
| `categories` | 16 | 16 |
| `tenant_media_objects` | 64 | 64 |
| `vastra-udyof` Products | 30 | 30 |
| `vastra-udyof` Variants | 214 | 214 |
| `vastra-udyof` Stock Units | 557 | 557 |
| `jwellary` Products | 15 | 15 |
| `jwellary` Inventory Rows | 15 | 15 |
| `jwellary` Stock Units | 248 | 248 |

---

## 5. API Endpoint Documentation

| Method | Path | Auth | CSRF | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/storefront/:tenant/auth/register` | Public | Origin check | Creates inactive-verified (`emailVerified: false`) customer |
| `POST` | `/api/v1/storefront/:tenant/auth/login` | Public | Origin check | Rotates session cookie, returns `csrfToken` |
| `POST` | `/api/v1/storefront/:tenant/auth/logout` | Optional | Required if active | Revokes session, clears customer cookies |
| `GET` | `/api/v1/storefront/:tenant/auth/session` | Optional | — | Restores session & issues fresh in-memory `csrfToken` |
| `POST` | `/api/v1/storefront/:tenant/auth/forgot-password` | Public | Origin check | Always returns generic `200`; 15m hashed token; trusted DB URL |
| `POST` | `/api/v1/storefront/:tenant/auth/reset-password` | Public | Origin check | Atomic single-use reset; revokes all customer sessions |
| `GET` | `/api/v1/storefront/:tenant/account/profile` | Customer | — | Returns projected profile (no hashes/secrets) |
| `PATCH` | `/api/v1/storefront/:tenant/account/profile` | Customer | Required | Updates `fullName` & `mobile` only |
| `GET` | `/api/store-admin/customers` | Store Admin (`store:customers:read`) | — | Search, status filter, pagination, tenant-scoped |
| `GET` | `/api/store-admin/customers/:id` | Store Admin (`store:customers:read`) | — | Single customer detail (no password hash) |
| `PATCH` | `/api/store-admin/customers/:id` | Store Admin (`store:customers:write`) | Required | `active`/`suspended`; suspend revokes all customer sessions |

---

## 6. Automated Test Results (145/145 Passed)

| Suite | Result | Duration |
| :--- | :--- | :--- |
| `npm run test:customer-auth` (`CA-001`–`CA-019`) | **5/5 passed** (0 failed, 0 skipped) | 3.04s |
| `npm run test:auth` | **44/44 passed** (0 failed, 0 skipped) | — |
| `npm run test:storefront` | **45/45 passed** (0 failed, 0 skipped) | 7.91s |
| `npm run test:entitlements` | **17/17 passed** (0 failed, 0 skipped) | 9.49s |
| `npm run test:variants` | **9/9 passed** (0 failed, 0 skipped) | 1.70s |
| `npm run test:clone` | **15/15 passed** (0 failed, 0 skipped) | 21.95s |
| `tests/frontend/designer-dresses.test.ts` | **6/6 passed** (0 failed, 0 skipped) | 377ms |
| `tests/frontend/cart-validation.test.ts` | **4/4 passed** (0 failed, 0 skipped) | 510ms |

---

## 7. TypeScript, ESLint & Build Results

**TypeScript (`tsc --noEmit` — 5/5 Passed)**
- `backend/tsconfig.json`: Exit `0`
- `store-admin/tsconfig.json`: Exit `0`
- `super-admin/tsconfig.json`: Exit `0`
- `clients/designer-dresses/tsconfig.json`: Exit `0`
- `clients/demo-jewellery/tsconfig.json`: Exit `0`

**ESLint (Passed after clean React 19 fixes)**
- Fixed 3 `react-hooks/set-state-in-effect` errors found on initial check (both `AccountPageClient.tsx` files switched to draft overrides; `CustomersManagement.tsx` runs async fetch directly inside `useEffect` with `cancelled` flag).
- Re-run ESLint on all fixed files: Exit `0`, 0 errors, 0 warnings.

**Static Export Builds (4/4 Passed)**
- `clients/designer-dresses`: Exit `0` (**42/42** pages, includes `/account`)
- `clients/demo-jewellery`: Exit `0` (**43/43** pages, includes `/account`)
- `store-admin`: Exit `0` (**3/3** pages)
- `super-admin`: Exit `0` (**3/3** pages)

---

## 8. Browser Verification & Remaining Evidenced Blockers

- **Browser / Live `wrangler dev` Loopback Limitation:** Per existing Windows environment behavior, agent-spawned `wrangler dev` intermittently hangs on `127.0.0.1:8787` (`HTTP 000`). Following instructions, isolated Worker tests (`worker.fetch`) verified all end-to-end API, cookie, CSRF, CORS, reset, and tenant isolation contracts instead of retrying failing background daemons. A read-only smoke script is provided at `scripts/verify-customer-auth.mjs`.
- **Gmail OAuth Credentials:** Automated tests mock reset token delivery (`onResetTokenIssued`). For real forgot-password emails in local/prod, configure `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, and `EMAIL_FROM` in backend Worker secrets/env.
- **Package Feature Entitlement Approval:** `package_features` was intentionally left untouched. Set `ENFORCE_CUSTOMER_AUTH_ENTITLEMENT=true` only after deciding which packages should have `customerAuth` enabled.
- **Custom-Domain First-Party Proxy:** In production on independent client custom domains, configure a same-origin Cloudflare Worker Route or Pages Function forwarding `/api/*` → `https://api.webbharari.in/api/*` so cookies stay first-party across Safari/Firefox/Brave.

---

## 9. Required Environment Configuration

**Backend (`backend/.dev.vars` or Cloudflare Secrets):**
- `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `EMAIL_FROM` *(for real password reset emails)*
- `ALLOWED_ORIGINS` *(optional comma-separated extra origins; verified tenant domains & configured `devWebsiteUrl`/`prodWebsiteUrl` are allowed automatically)*
- `ENFORCE_CUSTOMER_AUTH_ENTITLEMENT` *(optional `"true"` once package allocation is approved)*

**Storefronts:**
- Designer Dresses (`clients/designer-dresses/.env.local`): `NEXT_PUBLIC_API_URL=http://localhost:8787`, `NEXT_PUBLIC_TENANT_SLUG=vastra-udyof`
- Jewellery (`clients/demo-jewellery/.env.local`): `NEXT_PUBLIC_API_URL=http://localhost:8787`, `NEXT_PUBLIC_TENANT_SLUG=jwellary`

---

## 10. Exact Local Startup Commands

```powershell
# Terminal 1: Centralized Backend (port 8787)
npm run dev:backend

# Terminal 2: Common Store Admin (port 3002)
npm run dev:storeadmin

# Terminal 3: Designer Dresses (port 4003)
npm run dev:designer-dresses

# Terminal 4: Jewellery (port 4001)
npm run dev:jewellery

# Optional read-only HTTP smoke check (creates zero customer records)
node scripts/verify-customer-auth.mjs
```

---

## 11. Manual Acceptance Testing Checklist

1. **Guest Shopping:** On both `:4003` and `:4001`, browse collections, product details, add to cart/wishlist, and open WhatsApp enquiry without signing in.
2. **Registration:** Open Account modal → **Create Account** → register on `:4003` (`vastra-udyof`), then register the **exact same email** on `:4001` (`jwellary`) — both must succeed independently.
3. **Duplicate & Validation:** Try registering the same email again on `:4003` (expect error), and test mismatched passwords / weak password.
4. **Login & Persistence:** Sign in on `:4003` → verify first name appears in header → refresh page → verify session stays active. Verify `localStorage` contains zero passwords/tokens.
5. **My Account Profile:** Visit `/account` → confirm `Email Not Verified` badge → update Full Name & Mobile → refresh → confirm saved.
6. **Store Admin Customers & Suspension:** Open Store Admin (`:3002`) → **Customers** → confirm tenant-isolated customer list (zero fake order counts/revenue) → search/filter → open Details → click **Suspend** → confirm storefront session is invalidated and login is blocked → click **Activate** → confirm login works again.
7. **Forgot & Reset Password:** Configure Gmail OAuth (optional) or inspect server logs/audit logs for `customer.password_reset.requested`; open `/account?mode=reset&token=...`, set a new password, verify old password fails and new password succeeds.
8. **Logout:** Sign out from modal or `/account` → verify header resets to guest icon and `/account` prompts sign-in.
