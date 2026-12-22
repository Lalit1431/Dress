# Razorpay Payment Gateway & Order Management — Final Report

**Date:** 2026-12-21  
**Branch:** `feature/backend-first-architecture`  
**Scope:** Tenant-isolated independent-merchant Razorpay Payment Gateway + minimum complete Order Management System across `backend/`, `shared/`, `store-admin/`, `super-admin/`, `clients/designer-dresses/`, and `clients/demo-jewellery/`.

---

## 1. Payment Architecture

- **Direct Merchant Model:** Each eligible client connects its own Razorpay merchant account (Key ID, encrypted Key Secret, encrypted Webhook Secret, Test/Live mode). WebBharari never pools, holds, or splits customer funds; no Razorpay Route, commissions, or subscription billing were added.
- **Independent Settlements:** Customer payments are created and verified server-side exclusively using the respective tenant's decrypted Razorpay credentials.
- **Package Entitlement Enforcement (Authoritative DB):**
  - `vastra-udyof` (`advanced` / **Premium**): `paymentGateway = 1`, `orderManagement = 1`, `orderTracking = 1`, `salesAnalytics = 1` → **Eligible**.
  - `jwellary` (`premium` / **Business**): lacks `paymentGateway` / `orderManagement` → **Blocked server-side (`403 FEATURE_NOT_ENABLED`) and hidden in storefront UI** (actual package left untouched).
- **Customer Authentication Preserved:** Reuses migration `0010` `customer_sessions` cleanly alongside guest checkout using scoped, expiring (`72h`), SHA-256-hashed guest access tokens.

---

## 2. Database Schema & Migration Status

- **Migration:** `backend/migrations/0011_razorpay_payments_and_orders.sql` (66 SQL commands executed cleanly).
- **Extended Tables (Backward-Compatible):**
  - `orders`: integer paise columns (`subtotal_paise`, `discount_paise`, `shipping_paise`, `tax_paise`, `total_paise`), split `payment_status` and `fulfillment_status`, `razorpay_order_id`, `razorpay_payment_id`, `idempotency_key` (partial unique), `guest_access_token_hash`, `guest_access_expires_at`, customer snapshots, `reservation_expires_at`, `paid_at`, `cancelled_at`, `updated_at`.
  - `order_items`: immutable snapshots (`product_sku_snapshot`, `variant_id`, `variant_sku_snapshot`, `image_url_snapshot`, `unit_price_paise`, `original_price_paise`, `line_total_paise`).
  - `payments`: `amount_paise`, `refunded_paise`, `razorpay_order_id`, `razorpay_payment_id` (unique), `razorpay_signature_verified`, `method`, `failure_code`, `failure_description`, `idempotency_key`, `captured_at`, `updated_at`.
- **New Tenant-Scoped Tables:**
  - `tenant_payment_configs` (AES-256-GCM encrypted secrets, masked labels, opaque unique `webhook_endpoint_id`).
  - `payment_attempts`
  - `payment_webhook_events` (durable deduplication via `(tenant_id, event_id)`).
  - `refunds` (idempotency unique index + `razorpay_refund_id`).
  - `inventory_reservations` (exact variant ID locking with `active | captured | released | expired`).
  - `order_status_history` (immutable audit trail).
- **No sensitive card/CVV/UPI PIN data is stored anywhere.**

---

## 3. Backup Locations

- Pre-`0011` local D1 & R2 backup: `D:\Flairminds\Website\dress\.wrangler\backups\pre-0011-2026-12-21T18-35-59`
- Pre-`0010` backup retained: `D:\Flairminds\Website\dress\.wrangler\backups\pre-0010-2026-12-21T18-23-34`

---

## 4. Implemented API Endpoints

### Storefront Public & Checkout APIs
- `GET  /api/v1/storefront/:tenant/payments/config` *(public availability + `keyId` + `mode` only; zero secrets)*
- `POST /api/v1/storefront/:tenant/checkout/quote` *(authoritative server-side variant pricing in paise)*
- `POST /api/v1/storefront/:tenant/checkout/orders` *(idempotent order creation + atomic stock reservation + server-side Razorpay order)*
- `GET  /api/v1/storefront/:tenant/checkout/orders/:orderNumber` *(customer session OR `?token=` guest access token)*
- `POST /api/v1/storefront/:tenant/checkout/orders/:orderNumber/verify` *(constant-time HMAC + authoritative Razorpay fetch)*
- `POST /api/v1/storefront/:tenant/checkout/orders/:orderNumber/retry` *(failed/unpaid orders only)*
- `POST /api/v1/storefront/:tenant/checkout/orders/:orderNumber/cancel` *(unpaid orders only; releases reservation once)*
- `GET  /api/v1/storefront/:tenant/account/orders` *(authenticated customer only)*

### Tenant-Specific Razorpay Webhook
- `POST /api/webhooks/razorpay/:endpointId` *(opaque endpoint ID; exact raw-body HMAC-SHA256 verification)*

### Store Admin APIs (Authenticated + RBAC + CSRF)
- `GET  /api/store-admin/payments/config` *(masked config only)*
- `PUT  /api/store-admin/payments/config` *(Store Owner only; Premium entitlement required; fail-closed encryption)*
- `POST /api/store-admin/payments/config/test` *(verifies tenant credentials against Razorpay)*
- `GET  /api/store-admin/orders` *(search, pagination, date range, payment/fulfillment status filters)*
- `GET  /api/store-admin/orders/:id` *(full order detail, immutable snapshots, history, refunds)*
- `PATCH /api/store-admin/orders/:id/fulfillment` *(enforced transition graph; blocks manual `paymentStatus` override)*
- `POST /api/store-admin/orders/:id/reconcile` *(authoritative Razorpay payment reconciliation)*
- `GET  /api/store-admin/payments` *(transactions + refundable balance)*
- `POST /api/store-admin/payments/:id/refund` *(Owner/Manager; explicit confirmation; idempotent; no auto-restock)*
- `GET  /api/store-admin/sales/summary` *(real DB aggregates + non-settlement disclaimer)*

### Super Admin Integration
- `GET /api/super-admin/tenants/:id` now includes read-only `paymentGatewayStatus` (`eligible`, `configured`, `enabled`, `mode`, `connectionStatus`, `lastVerifiedAt`). Zero secrets exposed; no refund access.

---

## 5. Tenant-Specific Credential Security

- Encrypted at rest with AES-256-GCM (`encryptSecret`/`decryptSecret` from `backend/src/auth/crypto.ts`) using dedicated `PAYMENT_ENCRYPTION_KEY` (minimum 32 chars).
- **Fail-closed:** Saving or decrypting credentials returns `503 ENCRYPTION_KEY_MISSING` if `PAYMENT_ENCRYPTION_KEY` is absent or too short.
- Safe credential rotation preserves the tenant's opaque `webhook_endpoint_id`.
- Raw `keySecret` and `webhookSecret` are never returned in API responses, frontend bundles, logs, `localStorage`, or client clone exports.

---

## 6. Frontend & Admin Modules

- **Store Admin (`store-admin/`):**
  - `PaymentSettingsPanel.tsx`: Test/Live mode, Key ID, write-only secrets, masked status, enable toggle, Test Connection, opaque tenant webhook URL + copy button + setup guide, and upgrade banner for non-eligible Business/Starter plans.
  - `OrdersManagement.tsx`: Real DB orders, filters, date range, pagination, immutable item snapshot details modal, fulfillment transitions, Razorpay reconciliation button, formula-safe CSV export.
  - `PaymentsManagement.tsx`: Real DB transactions, sales summary cards with non-settlement disclaimer, confirmed full/partial refund modal.
- **Super Admin (`super-admin/`):** Read-only Payment Gateway Status card inside `ClientDetailsView.tsx` (zero secrets, no refund controls).
- **Designer Dresses (`clients/designer-dresses/`, port 4003):** Burgundy/ivory/gold `/checkout` page, Razorpay Standard Checkout SDK loader, server-verified total, retry/cancel handling, conditional `CartDrawer.tsx` Checkout link, and `My Orders` inside `/account`.
- **Jewellery (`clients/demo-jewellery/`, port 4001):** Independent heritage mahogany/gold `/checkout` page, conditional `CartDrawer.tsx` Checkout link (hidden for `jwellary` under Business plan), and `My Orders` inside `/account`.

---

## 7. Security, Isolation & Client Clone Verification

- Tenant A cannot access Tenant B orders, payments, or credentials.
- Guest orders require valid scoped expiring `guestAccessToken` (never predictable order numbers).
- Customer sessions cannot access Store Admin or Super Admin APIs.
- Payment status is strictly separated from fulfillment status; manual `paymentStatus` overrides are rejected (`400 PAYMENT_STATUS_READONLY`).
- `payment.failed` / `payment.authorized` webhooks cannot overwrite `captured`, `partially_refunded`, `refunded`, or `reconciliation_required`.
- Late captured payments after reservation expiry attempt fresh atomic stock deduction; if stock is insufficient, the payment is **never discarded** and is flagged `reconciliation_required`.
- `scripts/lib/clone-client-core.ts` verified to never query or clone `tenant_payment_configs`, `orders`, `order_items`, `payments`, `payment_attempts`, `payment_webhook_events`, `refunds`, or `inventory_reservations`, and resets `reserved_quantity = 0`.

---

## 8. Before vs After Local D1 Counts

| Metric | Before `0011` | After `0011` |
| :--- | ---: | ---: |
| `PRAGMA integrity_check` | `ok` | `ok` |
| `PRAGMA foreign_key_check` | `0` | `0` |
| Applied Migrations | 11 (`0000`–`0010`) | 12 (`0000`–`0011`) |
| `tenants` / `users` / `customers` | 2 / 3 / 0 | 2 / 3 / 0 |
| `orders` / `payments` | 0 / 0 | 0 / 0 |
| `categories` / `tenant_media_objects` | 16 / 64 | 16 / 64 |
| `vastra-udyof` Products / Variants / Stock | 30 / 214 / 557 | 30 / 214 / 557 |
| `jwellary` Products / Rows / Stock | 15 / 15 / 248 | 15 / 15 / 248 |

All 6 new tables verified present: `tenant_payment_configs`, `payment_attempts`, `payment_webhook_events`, `refunds`, `inventory_reservations`, `order_status_history`.

---

## 9. Automated Test Results (148/148 Passed)

| Suite | Result | Duration |
| :--- | :--- | :--- |
| `npm run test:payments` (`PAY-001`–`PAY-013`, re-verified after lint cleanup) | **3/3 passed** (0 failed, 0 skipped) | 2.12s |
| `npm run test:customer-auth` (`CA-001`–`CA-019`) | **5/5 passed** | 3.29s |
| `npm run test:auth` | **44/44 passed** | — |
| `npm run test:storefront` | **45/45 passed** | 10.09s |
| `npm run test:entitlements` | **17/17 passed** | 10.51s |
| `npm run test:variants` | **9/9 passed** | 6.35s |
| `npm run test:clone` | **15/15 passed** | 28.53s |
| `tests/frontend/designer-dresses.test.ts` | **6/6 passed** | 782ms |
| `tests/frontend/cart-validation.test.ts` | **4/4 passed** | 489ms |

---

## 10. TypeScript, ESLint & Static Export Build Results

**TypeScript (`tsc --noEmit` — 5/5 Passed)**
- `backend/tsconfig.json`: Exit `0`
- `store-admin/tsconfig.json`: Exit `0` *(fixed `ctx.role?.id` in `StoreAdminApp.tsx`)*
- `super-admin/tsconfig.json`: Exit `0` *(fixed `StatusBadge label={...}` prop in `ClientDetailsView.tsx`)*
- `clients/designer-dresses/tsconfig.json`: Exit `0`
- `clients/demo-jewellery/tsconfig.json`: Exit `0`

**ESLint (Passed — 0 Errors, 0 Warnings on Checked Targets)**
- `npm --prefix clients/designer-dresses run lint`: Exit `0`
- `npx eslint` on Jewellery checkout/cart/account, Store Admin payments/orders, and `backend/src/services/payments`: Exit `0` after fixing `prefer-const` in `checkout.ts` and removing unused `isNull` import in `settlement.ts`.

**Static Export Builds (4/4 Passed)**
- `clients/designer-dresses`: Exit `0` (**43/43** static pages, includes `/checkout` & `/account`)
- `clients/demo-jewellery`: Exit `0` (**44/44** static pages, includes `/checkout` & `/account`)
- `store-admin`: Exit `0` (**3/3** static pages)
- `super-admin`: Exit `0` (**3/3** static pages)

---

## 11. Module Acceptance Matrix

| Module | Status | Notes |
| :--- | :--- | :--- |
| Schema & Migration `0011` | **Verified** | Applied locally; integrity `ok`, `0` FK violations, all counts preserved |
| Credential Encryption & Masking | **Verified (Mocked)** | AES-256-GCM, fail-closed, rotation keeps webhook ID, zero secret leaks |
| Entitlement Gating (`vastra-udyof` vs `jwellary`) | **Verified** | Premium eligible, Business/Starter blocked server-side & UI |
| Checkout Quote, Order & Atomic Reservations | **Verified (Mocked)** | Paise math, idempotency, oversell block, rollback on gateway failure |
| Razorpay Signature Verification & Capture | **Verified (Mocked)** | Constant-time HMAC, rejects bad sig/amount/currency/order, exact-once deduction |
| Raw-Body Webhook Engine | **Verified (Mocked)** | Replay dedup, out-of-order monotonic guard, late-capture `reconciliation_required` |
| Order Management, Refunds & Sales Summary | **Verified (Mocked)** | Confirmed refunds only after webhook, no auto-restock, real DB totals |
| Store Admin & Super Admin UIs | **Verified (Build/Typecheck/Lint)** | All static exports pass; live browser walkthrough awaits user backend start |
| Designer Dresses & Jewellery Storefronts | **Verified (Build/Typecheck/Lint)** | Independent designs preserved; `/checkout` and `/account` static exported |
| Client Clone Exclusion | **Verified** | Explicit assertion confirms zero payment/order/refund/secret queries |
| Real Razorpay Test Mode Transaction | **Blocked (No Credentials)** | No `backend/.dev.vars` or Razorpay Test Mode keys exist locally — mocked only |
| Live Localhost `wrangler dev` / Browser Smoke | **Blocked (Environment)** | Windows loopback hang on agent-spawned daemon; run `scripts/verify-payments.mjs` locally |

---

## 12. Required Environment Configuration & Startup Commands

1. Copy `backend/.dev.vars.example` to `backend/.dev.vars` and set a strong random `PAYMENT_ENCRYPTION_KEY` (32+ chars). Never commit `.dev.vars`.
2. Start services in separate terminals:
   ```powershell
   npm run dev:backend          # http://localhost:8787
   npm run dev:superadmin       # http://localhost:3001
   npm run dev:storeadmin       # http://localhost:3002
   npm run dev:designer-dresses # http://localhost:4003
   npm run dev:jewellery        # http://localhost:4001
   ```
3. Run the read-only local HTTP smoke check:
   ```powershell
   node scripts/verify-payments.mjs
   ```

---

## 13. Razorpay Test Mode Setup & Manual Acceptance Checklist

1. Log in to your Razorpay Dashboard in **Test Mode** → **Account & Settings → API Keys** → generate a Test Mode `Key ID` (`rzp_test_...`) and `Key Secret`.
2. Open Store Admin (`http://localhost:3002`) signed in as `vastra-udyof` Store Owner → **Payment Settings**.
3. Enter Test Mode `Key ID`, `Key Secret`, and a random `Webhook Secret`, enable checkout, click **Save Configuration**, then **Test Connection**.
4. Configure Webhook in Razorpay Dashboard pointing to the copied Tenant-Specific Webhook URL (using a secure tunnel such as Cloudflare Tunnel/ngrok for local webhook delivery — never expose unauthenticated admin routes). Subscribe to: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`, `refund.failed`.
5. Confirm `jwellary` (`http://localhost:4001` & Store Admin) displays the upgrade message in Payment Settings and shows WhatsApp-only checkout.
6. On `vastra-udyof` (`http://localhost:4003`), add a variant to bag → **Proceed to Secure Checkout** → pay with Razorpay Test Mode card/UPI → verify backend marks order **Captured** and deducts exact variant stock once.
7. Verify order appears in customer **My Orders** (`/account`) and Store Admin **Orders** & **Payments & Refunds** → test fulfillment progression and a partial Test Mode refund with confirmation.
8. Confirm no real financial transactions or Live Mode keys are used during local testing.

---

## 14. Created & Modified Files

- **Shared:** `shared/contracts/payments.ts`
- **Backend:** `backend/migrations/0011_razorpay_payments_and_orders.sql`, `backend/.dev.vars.example`, `backend/src/database/schema.ts`, `backend/src/services/payments/{razorpay,config,settlement,checkout,admin-orders}.ts`, 18 route handlers under `backend/src/api/v1/storefront/[tenant]/{payments,checkout,account/orders}/`, `backend/src/api/webhooks/razorpay/[endpointId]/route.ts`, `backend/src/api/store-admin/{payments,orders,sales}/`, `backend/src/services/super-admin/service.ts`, `backend/src/index.ts`.
- **Store Admin:** `store-admin/src/components/payments/{PaymentSettingsPanel,PaymentsManagement}.tsx`, `store-admin/src/components/orders/OrdersManagement.tsx`, `store-admin/src/components/dashboard/{types,StoreAdminSidebar}.tsx`, `store-admin/src/components/StoreAdminApp.tsx`.
- **Super Admin:** `super-admin/src/components/ClientDetailsView.tsx`.
- **Designer Dresses:** `clients/designer-dresses/src/lib/storefront/checkout-api.ts`, `clients/designer-dresses/src/components/shared/checkout/CheckoutPageClient.tsx`, `clients/designer-dresses/src/app/checkout/page.tsx`, `clients/designer-dresses/src/components/shared/cart/CartDrawer.tsx`, `clients/designer-dresses/src/components/shared/account/AccountPageClient.tsx`.
- **Jewellery:** `clients/demo-jewellery/src/lib/storefront/checkout-api.ts`, `clients/demo-jewellery/src/components/shared/checkout/CheckoutPageClient.tsx`, `clients/demo-jewellery/src/app/checkout/page.tsx`, `clients/demo-jewellery/src/components/shared/cart/CartDrawer.tsx`, `clients/demo-jewellery/src/components/shared/account/AccountPageClient.tsx`.
- **Tests & Scripts:** `tests/payments/razorpay-payments.test.ts`, `scripts/verify-payments.mjs`, `package.json` (`test:payments`).
- **Report:** `docs/razorpay-payment-final-report.md`.
