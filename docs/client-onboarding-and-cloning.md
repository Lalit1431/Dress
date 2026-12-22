# WebBharari — Client Onboarding & Production-to-Local Cloning Guide

This guide documents how WebBharari onboards new independent client storefronts in Production Super Admin and safely clones non-sensitive tenant data into the local development environment (`D1` + `R2`) using `npm run client:clone`.

---

## 1. Architecture Overview

- **Centralized Backend (`backend/`):** Cloudflare Worker API backed by Cloudflare D1 (`dress-saas-db`), R2 (`dress-saas-media`), and KV (`TENANT_CACHE`).
- **Admin Portals:**
  - **Super Admin (`super-admin/`, local port `3001`):** Manages clients, packages, billing, domains, and environment-specific Website URLs.
  - **Store Admin (`store-admin/`, local port `3002`):** Manages business identity, branding, logo/favicon, SEO, policies, products, categories, inventory, and staff.
- **Independent Client Frontends (`clients/<tenant-slug>/`):** Independently developed and deployed Next.js static exports (`output: "export"`) consuming versioned public storefront APIs (`/api/v1/storefront/:tenant/...`).
- **Strict One-Way Isolation:** Cloning runs **Production (Read-Only) → Local Development**. Local test records, local test credentials, and local URLs are **never** pushed back to production.

---

## 2. Prerequisites for Production-to-Local Cloning

1. **Dedicated Read-Only Production API Token (Required):**
   - Set `WEBBHARARI_PROD_READONLY_API_TOKEN` in your current shell session (`$env:WEBBHARARI_PROD_READONLY_API_TOKEN = "<readonly_token>"`) using a dedicated Cloudflare API token with **D1 Read** and **R2 Object Read** permissions only.
   - **No Privileged OAuth Fallback:** The utility explicitly isolates `--remote` Wrangler calls from cached `wrangler login` OAuth profiles (`HOME`/`APPDATA`/`XDG_CONFIG_HOME` isolated) and refuses to fall back to personal/privileged login sessions.
   - Never store production API tokens inside tracked `.env`, `.env.local`, CLI arguments, or frontend files.
2. **Stop Running Local Backend Server:**
   - Stop `npm run dev:backend` / `npm run dev:all` before running a live clone so Miniflare/Wrangler does not hold active SQLite WAL locks or stale KV caches on `.wrangler/state`.
3. **Applied Local Migrations:**
   - Local D1 (`.wrangler/state/v3/d1/`) must exist and match the repository migration history (`backend/migrations/`):
     ```powershell
     npm run db:migrate:local
     ```
   - The clone script verifies that local `d1_migrations` matches both `backend/migrations/*.sql` and production `d1_migrations` before proceeding.
3. **Production Client Already Onboarded:**
   - The target client (`--tenant=<slug>`) must already exist in Production Super Admin (`tenants`, `packages`, `subscriptions`, `tenant_settings`).

---

## 3. Clone Commands & Supported Flags

Run from the repository root (`D:\Flairminds\Website\dress`):

```powershell
# 1. Dry-run preview (read-only; modifies zero files, D1 rows, or R2 objects)
npm run client:clone -- --tenant=sai-collection --dry-run

# 2. Clone core tenant configuration only (tenant, sanitized settings, subscription)
npm run client:clone -- --tenant=sai-collection

# 3. Clone tenant configuration + catalogue (categories, products, product_images metadata, inventory)
npm run client:clone -- --tenant=sai-collection --include-catalogue

# 4. Clone tenant configuration + catalogue + referenced R2 media objects
npm run client:clone -- --tenant=sai-collection --include-catalogue --include-media
```

### Supported Flags

| Flag | Required | Description |
| --- | --- | --- |
| `--tenant=<slug>` | Yes | Exact lowercase tenant slug (preserves original `tenant.id` and `tenant.slug`). |
| `--dry-run` | No | Performs migration, conflict, and media checks and prints clone counts without writing anything. |
| `--include-catalogue` | No | Additionally clones `categories`, `products`, `product_images`, and `inventory`. |
| `--include-media` | No | Copies referenced `tenants/<tenantId>/...` objects from production R2 to local R2. |
| `--owner-email=<email>` | No | Custom email for the newly generated local test Store Owner account. |
| `--prompt-owner-password` | No | Prompt interactively with hidden terminal input for the local test Store Owner password (plaintext `--owner-password` CLI flags are strictly rejected). |
| `--env=<wrangler-env>` | No | Optional production Wrangler environment name (cannot be `local`/`dev`/`remote`). |
| `--yes` / `--confirm` | No | Skip interactive confirmation prompt (always run `--dry-run` first). |

---

## 4. What Is Cloned vs. Excluded (Security Precautions)

### Included Allowlisted Tables
- Always cloned (tenant-scoped):
  - `tenants` (preserves original `id`, `slug`, `package_id`, locales, and `business_mode`)
  - `tenant_settings` (sanitized before local insert)
  - `subscriptions`
  - Missing `packages` / `package_features` rows only if absent locally (existing shared platform package rows are **never** overwritten silently)
- Conditionally cloned with `--include-catalogue`:
  - `categories`
  - `products`
  - `product_images`
  - `inventory` (local `reserved_quantity` is reset to `0` since orders are never cloned)

### Never Cloned (Strict Security Boundary)
- `users`, password hashes, `mfa_secret_encrypted`, `mfa_last_verified_step`
- `sessions` and `password_reset_tokens`
- `customers`, `orders`, `order_items`, `payments`
- `audit_logs` and `deployment_batches`
- `domains` (verified production domains and Cloudflare hostname IDs are excluded)
- `homepage_json.websiteConfig` (production `prodWebsiteUrl` / `devWebsiteUrl` are stripped)
- Private R2 documents under `tenants/<tenantId>/agency-docs/...`
- API credentials or secret tokens

---

## 5. Local Test Store Owner Account Setup

Because production `users` and `memberships` are never cloned, the utility creates an isolated **local-only** test account using `hashPassword()` (`pbkdf2_sha256_v1`, 100,000 iterations) from `backend/src/auth/crypto.ts`:

- **Default Email:** `<slug>-owner@local.webbharari.test` (override with `--owner-email=...`)
- **Password:** Either enter a password safely via hidden TTY prompt (`--prompt-owner-password`, never logged or printed), or omit it to auto-generate a cryptographically strong random local password (displayed one-time only in interactive TTY terminals and suppressed in non-TTY logs/reports). Plaintext `--owner-password` CLI flags are rejected to prevent process-list / shell-history exposure.
- **Membership:** `role_id = 'store_owner'`, `status = 'active'` for the cloned tenant
- **Email Safety:** No emails or password-reset links are ever triggered.

Sign in locally at `http://localhost:3002` (Store Admin) to test product, category, media, and settings workflows for the cloned tenant.

---

## 6. R2 Media Cloning & Broken-Link Prevention

- When `--include-media` is enabled, the utility collects validated `tenants/<tenantId>/...` keys referenced by `brandJson` (`logoR2Key`, `logoUrl`, `faviconR2Key`, `faviconUrl`), `seoJson.ogImageUrl`, `homepageJson.heroImage`, `categories.image_url`, and `product_images.r2_key` / `url`.
- Cross-tenant keys and `agency-docs/` paths are strictly rejected.
- Objects are downloaded via read-only `wrangler r2 object get --remote` into temporary OS files, content-type verified by binary magic bytes, and uploaded via `wrangler r2 object put --local --persist-to ../.wrangler/state`.
- **Broken Reference Protection:**
  - If `--include-media` is **omitted**, uncloned production `tenants/<tenantId>/...` media references are cleared from cloned `tenant_settings` and `categories`, and uncloned `product_images` rows are omitted, preventing local 404 media errors.
  - If a production R2 object is missing or fails to copy during `--include-media`, the failure is reported in the final summary and that broken reference is omitted from local D1.

---

## 7. Conflict Detection

Before any backup or write occurs, `client:clone` aborts with a conflict report if:

- Local D1 already contains a `tenants` row with the same `id` or `slug`.
- Tenant-scoped tables (`tenant_settings`, `subscriptions`, `categories`, `products`, `product_images`, `inventory`) already have rows for that `tenant_id`.
- Shared local `packages` or `package_features` differ from production quotas/entitlements (requiring migration synchronization rather than silent overwrite).
- The generated or requested local test owner email already exists in local `users`.

Resolve conflicts manually (or use a unique `--owner-email`) before re-running.

---

## 8. Database Backup, Verification & Recovery

Before modifying local data, the utility automatically:
1. Confirms no local backend server is actively serving on port `8787`.
2. Runs `PRAGMA wal_checkpoint(TRUNCATE);` and `PRAGMA integrity_check;` on local D1.
3. Saves a timestamped SQLite snapshot to `.wrangler/backups/local-d1-pre-clone-<slug>-<timestamp>.sqlite`.
4. Tracks **newly created** local R2 object keys and snapshots any **pre-existing** local R2 objects before overwriting.
5. Executes all local inserts inside `BEGIN IMMEDIATE; ... COMMIT;` and verifies `PRAGMA foreign_key_check;` and `PRAGMA integrity_check;` afterward.
6. **Automatic Rollback on Failure:** If local R2 copy, D1 import, or post-import integrity verification fails, the utility automatically restores the pre-clone SQLite backup, deletes newly created local R2 keys, and restores any overwritten pre-existing local R2 objects.

### Manual Rollback Procedure

1. Stop all running local servers (`Ctrl+C` on `npm run dev:all`).
2. Copy the timestamped `.sqlite` backup file printed by the clone script back over `.wrangler/state/v3/d1/miniflare-D1DatabaseObject/<database-hash>.sqlite` (remove stale `-wal`/`-shm` files if present).
3. If `--include-media` uploaded local R2 objects, delete those keys using the `wrangler r2 object delete ... --local --persist-to ../.wrangler/state` commands printed at the end of the clone output.

---

## 9. End-to-End Developer Workflow & Deployment

1. **Onboard Client in Production Super Admin:** Create the client, assign package tier (`Starter`, `Business`, `Premium`), and collect initial settings.
2. **Dry-Run Clone:** Run `npm run client:clone -- --tenant=<slug> --dry-run`.
3. **Execute Local Clone:** Run `npm run client:clone -- --tenant=<slug> --include-catalogue --include-media`, verify counts, and record the printed local test Store Owner credentials.
4. **Create Independent Client Frontend:** Build the tailored client storefront under `clients/<slug>/` on its assigned local port (e.g., `4004+`).
5. **Configure Local Environment (`clients/<slug>/.env.local`):**
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:8787
   NEXT_PUBLIC_TENANT_SLUG=<slug>
   ```
6. **Configure Local Development URL in Super Admin:**
   - Open local Super Admin (`http://localhost:3001`) → **Clients** → open client details → set **Development Website URL** (e.g., `http://localhost:4004`) and save.
   - Store Admin's `View Website` link will now open your local frontend directly.
7. **Develop & Test Locally:** Verify all storefront pages, dynamic routing, categories, products, R2 media, and Store Admin management.
8. **Deploy Client Frontend for Production:**
   - Configure the production Cloudflare Pages / build environment with:
     ```env
     NEXT_PUBLIC_API_URL=https://api.webbharari.in
     NEXT_PUBLIC_TENANT_SLUG=<slug>
     ```
   - Build static export (`output: "export"`) and deploy the independent frontend.
   - Configure the **Production Website URL** and verify the custom domain in **Production Super Admin**.
