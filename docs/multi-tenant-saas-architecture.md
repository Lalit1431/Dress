# Multi-Tenant SaaS Architecture Specification

**Status**: Phase A Foundation Implemented (No production deployment, demo & static exports preserved)

---

## 1. Architecture Overview & Admin Access Decision

The platform evolves **Designer Dresses Official** into a **Single-Codebase, Shared-Database (`tenant_id` isolated), Edge-Routed SaaS** deployed on **Cloudflare Workers** (`@opennextjs/cloudflare`), **Cloudflare D1**, **Cloudflare R2**, and **Cloudflare for SaaS (Custom Hostnames)**.

A single shared Admin Application and a single shared Authentication backend power all three admin access entry points:

| Access Surface | Hostname Class | Route | Intended Audience | Tenant Resolution & Isolation |
| :--- | :--- | :--- | :--- | :--- |
| **1. Platform Admin** | Platform Primary Domain (`platform.ourdomain.com`) | `/admin` | `super_admin` only (`users.is_platform_admin = 1`) | Strictly rejects Store Owners/Managers. Manages `tenants`, `domains`, `users`, `memberships`, `packages`, `package_features`, `platform_settings`, and `audit_logs`. |
| **2. Customer Admin (Platform URL)** | Platform Primary Domain (`platform.ourdomain.com`) | `/store-admin` | Store Owners, Managers, Staff (`memberships`) | Shared login -> lists ONLY stores where user holds an `active` membership -> user selects store (`sessions.active_tenant_id`) -> every protected call verifies membership, role permissions, and tenant status. |
| **3. Customer Admin (Customer Domain)** | Verified Custom Domain (`shop-a.com`, `shop-b.com`) | `/admin` | Authenticated users belonging to that resolved tenant | Host-only session bound to verified `request` hostname -> resolves `tenant_id` strictly from verified `domains` table -> verifies active membership in that tenant -> renders the same shared Store Admin UI with tenant branding. |
| **Public Storefront** | Verified Custom Domain / Preview Subdomain | `/`, `/collections/*`, `/products/*` | Storefront shoppers | SSR + existing Basic / Premium GSAP UI rendered strictly for the verified host's active tenant. |
| **Commercial Demo** | Dedicated Demo Domain (`demo.ourdomain.com`) | `/`, `/demo/pricing`, `/demo/admin` | Prospective SaaS buyers | Preserves isolated Demo Mode (`Basic`/`Premium`/`Advanced` switcher) and static fallback exports. |

```mermaid
flowchart TD
    Req["HTTPS Request"] --> Edge["Cloudflare Edge + Trusted Host Extraction"]
    Edge --> HostClass{"Verified Host Classification"}

    HostClass -->|"Platform Primary Host"| PlatRoutes{"Path"}
    PlatRoutes -->|"/admin/*"| SuperAdmin["Platform Super Admin Console (is_platform_admin + MFA)"]
    PlatRoutes -->|"/store-admin/*"| StorePicker["Shared Store Admin (Login -> Verified Memberships -> Store Switcher)"]

    HostClass -->|"Demo Host"| Demo["Isolated Commercial Demo Mode"]

    HostClass -->|"Customer Hostname"| DomainVerify["D1 / KV Domains Lookup (verification_status = verified AND tenant.status = active)"]
    DomainVerify -->|"Unknown or Unverified Host"| Reject["Reject 404 / Unverified Host Block"]
    DomainVerify -->|"Verified Host -> tenant_id"| TenantRoutes{"Path"}
    TenantRoutes -->|"/admin/*"| CustomStoreAdmin["Same Shared Store Admin UI (Host-Only Session + Active Membership Check)"]
    TenantRoutes -->|"/*"| Storefront["Tenant Storefront (Basic CSS or Premium GSAP + Package Entitlements)"]

    SuperAdmin --> DB[("Cloudflare D1")]
    StorePicker --> Repo["createTenantDb(db, tenantId)"]
    CustomStoreAdmin --> Repo
    Storefront --> Repo
    Repo --> DB
```

---

## 2. Database Architecture (`db/schema.ts`)

Every business record is isolated by `tenant_id` with cascading foreign keys and per-tenant composite unique constraints (`UNIQUE(tenant_id, slug)`, `UNIQUE(tenant_id, sku)`, `UNIQUE(tenant_id, order_number)`). **Client-supplied `tenant_id` from request bodies, query strings, `localStorage`, or untrusted headers is never trusted.**

### Core Identity, Access, Domain & Entitlement Tables

1. **`packages`**: `basic`, `premium`, `advanced` pricing (`₹5,000 + ₹500/mo`, `₹10,000 + ₹750/mo`, `₹25,000+ + ₹1,500/mo`), limits (`max_products`, `max_staff_users`), active status.
2. **`package_features`**: Normalized `(package_id, feature_key, enabled)` table with `UNIQUE(package_id, feature_key)` — authoritative server-side entitlement source.
3. **`tenants`**: Tenant accounts (`id`, `slug`, `business_name`, `industry_type`, `package_id`, `status`: `active | suspended | onboarding | archived`).
4. **`domains`**: Hostnames mapped to tenants (`hostname` `UNIQUE`, `domain_type`: `platform_subdomain | custom_domain`, `is_primary`, `verification_status`: `pending | verified | failed`, `verification_token`, `ssl_status`, `cloudflare_hostname_id`, `verified_at`).
5. **`users`**: Shared global identity table (`id`, `email` `UNIQUE`, `password_hash`, `full_name`, `phone`, `is_platform_admin`, `mfa_enabled`, `mfa_secret_encrypted`, `status`, `last_login_at`). One user can belong to zero, one, or many stores.
6. **`roles`**: `super_admin` (`platform` scope) and tenant roles (`store_owner`, `store_manager`, `product_manager`, `order_manager`).
7. **`permissions`**: Granular permission registry (`scope`, `resource`, `action`, `description`).
8. **`role_permissions`**: Normalized role-to-permission mappings (`UNIQUE(role_id, permission_id)`).
9. **`memberships`**: Many-to-many user-to-tenant memberships (`user_id`, `tenant_id`, `role_id`, `custom_permissions_json` for configurable `store_manager` permissions, `status`: `active | invited | suspended`, `UNIQUE(user_id, tenant_id)`).
10. **`sessions`**: Server-side session records (`token_hash` `UNIQUE`, `user_id`, `host`, `host_kind`: `platform_admin | platform_store_admin | tenant_custom_domain`, `active_tenant_id`, `csrf_token_hash`, `ip_hash`, `user_agent`, `mfa_verified`, `expires_at`, `revoked_at`).
11. **`password_reset_tokens`**: Hashed one-time reset tokens (`token_hash` `UNIQUE`, `user_id`, `expires_at`, `used_at`).
12. **`platform_settings`**: Primary platform settings (`primary_domain`, `demo_domain`, `brand_name`, `preferred_payment_gateway`, `mfa_required_for_super_admin`).
13. **`audit_logs`**: Immutable platform & tenant security/admin event trail (`actor_user_id`, `tenant_id`, `scope`, `action`, `target_type`, `target_id`, `host`, `metadata_json`, `created_at`).
14. **`tenant_settings`**: Per-tenant brand, contact, homepage copy/hero config, SEO, and policy JSON configuration (`UNIQUE(tenant_id)`).

### Tenant-Scoped Billing & Retail Commerce Tables

- `subscriptions`, `categories`, `products`, `product_images`, `inventory`, `customers`, `orders`, `order_items`, `payments` (`provider` defaults to `razorpay`).

---

## 3. Shared Authentication, Session & CSRF Design

1. **Single Users Table, Host-Only Cookies**:
   - One email/password credential in `users` works across `/store-admin` and authorized custom domains `/admin`.
   - Cookies MUST be issued **Host-Only** (`__Host-ddo_session`, **no `Domain=` attribute**, `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`).
   - Logging in on `shop-a.com` creates a session row with `host = "shop-a.com"` and `host_kind = "tenant_custom_domain"`; that cookie is never transmitted to or accepted on `platform.ourdomain.com` or `shop-b.com`.
2. **Server-Side Session Lookup & Revocation**:
   - Only SHA-256 `token_hash` is persisted in D1 `sessions`.
   - Logout, password reset, suspension, or membership removal sets `sessions.revoked_at` immediately.
3. **CSRF Protection, Password Reset & Rate Limiting**:
   - State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) verify Origin/Host match AND per-session CSRF token (`csrf_token_hash` in `sessions`).
   - Login, password reset (`password_reset_tokens` with short TTL + single-use `used_at`), and OTP/MFA endpoints enforce Cloudflare KV / Rate Limiting API throttling plus Cloudflare Turnstile.
4. **Super Admin MFA Plan**:
   - `users.mfa_enabled`, `users.mfa_secret_encrypted`, `platform_settings.mfa_required_for_super_admin`, and `sessions.mfa_verified` prepare TOTP MFA enforcement before `/admin` on the platform domain unlocks sensitive mutations.

---

## 4. Domain Security & Cloudflare Custom Hostnames Plan

1. **Trusted Hostname Resolution**:
   - Never trust `x-forwarded-host`, `x-tenant-id`, query parameters, or unverified `Host` headers.
   - Normalize incoming request hostname strictly to lowercase without port (`shop-a.com:443` -> `shop-a.com`).
2. **Strict Verification Gate**:
   - Public storefront & custom-domain `/admin` resolution requires **both** `domains.verification_status = 'verified'` **and** `tenants.status = 'active'`.
   - Unknown or pending/failed verification hostnames are rejected explicitly and never fall back to another client's tenant.
3. **Custom Domain Onboarding (Cloudflare for SaaS)**:
   - Store domain added in Platform Admin -> `verification_token` generated (TXT/CNAME verification) -> Cloudflare Custom Hostnames API issues TLS -> `cloudflare_hostname_id`, `verification_status = 'verified'`, and `ssl_status = 'active'` recorded -> KV domain cache warmed.

---

## 5. Authorization & RBAC Matrix

| Role ID | Scope | Permissions & Guardrails |
| :--- | :--- | :--- |
| **`super_admin`** | `platform` | `platform:*` permissions only (`is_platform_admin = true` on `platform` host `/admin`). Strictly isolated from customer Store Owner workflows and never granted via tenant `memberships`. |
| **`store_owner`** | `tenant` | Full store permissions: products, categories, inventory, orders, customers, staff/membership management, branding/settings, domains, analytics. |
| **`store_manager`** | `tenant` | Operational default permissions (products, categories, inventory, orders, customers, settings read, analytics read) + **per-membership configurable overrides** via `memberships.custom_permissions_json`. |
| **`product_manager`** | `tenant` | Catalog & stock permissions (`store:products:read/write`, `store:categories:read/write`, `store:inventory:read/write`). Denied order/staff/billing mutations. |
| **`order_manager`** | `tenant` | Fulfillment permissions (`store:orders:read/write`, `store:customers:read`, `store:products:read`, `store:inventory:read`). Denied catalog deletion/branding/staff mutations. |

Every protected Store Admin request executes:
`Authenticated User -> Host-Matched Active Session -> Verified Tenant Context -> Active Membership -> Role + Configurable Permissions + Package Feature Entitlement -> createTenantDb(db, tenantId)`.
