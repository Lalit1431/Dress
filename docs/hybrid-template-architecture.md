# Hybrid Multi-Tenant Template & Agency Lifecycle Architecture

**Status**: Phase H1–H4 Completed (Phase H5 Pending)  
**Branch**: `feature/multi-tenant-saas`  
**Supersedes / Extends**: [multi-tenant-saas-architecture.md](./multi-tenant-saas-architecture.md)

---

## 1. Core Architectural Layers

The platform uses a strict **four-layer frontend architecture** over a **single shared multi-tenant Cloudflare Workers + D1 + R2 backend**:

| Layer | Purpose | Location & Scope | Mutability Across Tenants |
| :--- | :--- | :--- | :--- |
| **Layer 1: Shared Components** | Common UI primitives, `PlatformProvider`, `StoreProvider`, `FeatureGate`, layout chrome, cart, wishlist, product/collection utilities, Store Admin, Super Admin | `components/shared/` & `lib/` | Platform-wide shared; never contains tenant-specific `if (tenantId === ...)` forks |
| **Layer 2: Base Templates** | Reusable industry storefronts (`basic-essential`, `fashion-couture`, `jewellery-maison`) assignable across many clients | `components/<domain>/templates/` | Reusable across tenants; versioned (`1.0.0`, `1.1.0`, ...) |
| **Layer 3: Client Overrides** | Approved per-tenant replacement of individual UI slots (`Hero`, `Header`, `Footer`, `ProductCard`, `ProductDetailLayout`, `HeroAnimation`) without copying an entire template | `components/<domain>/overrides/` + `OVERRIDE_METADATA_REGISTRY` | Explicitly bound to owning `tenantId` (`allowedTenantIds`); typed slot contracts |
| **Layer 4: Custom Templates** | Completely bespoke storefront designs for unique client briefs (`shine-bridal-jewellery`), reusing all Layer 1 data/hooks/services | `components/<domain>/custom/<template-id>/` *(H5 target UI)* | Strictly locked to explicit `allowedTenantIds`; never assigned or leaked to other tenants |

---

## 2. Configuration-First Customization Strategy

Agency client requests must follow this strict precedence ladder:

1. **Tenant Configuration (First Resort)**: Brand colours, theme preset (`themeId`), typography, copy/banners, section visibility, domain-specific toggles (e.g. Jewellery `styleMode`), `supportedLocales`, and `businessMode` stored in `tenant_settings` JSON.
2. **Component Overrides (Second Resort)**: Replace only an individual typed slot via allowlisted build-time keys when JSON configuration cannot achieve the requested layout.
3. **Custom Template (Last Resort)**: Build a dedicated Layer 4 template only when overall visual identity, navigation, or layout architecture is fundamentally bespoke.

Never scatter `tenant_id` or client-name checks across shared components. Never expose source-code editing or dynamic DB component loading in any admin panel.

---

## 3. Backward Compatibility & Configuration Independence

All storefront configuration axes remain orthogonal and independently validated:

- **Business Domain (`industryType`)**: `clothing`, `fashion-boutique`, `saree`, `jewellery`, `footwear`, etc.
- **Template Identity (`templateId`, `templateVersion`, `templateType`)**
- **Theme (`themeId`, `colors`, `typography`)**
- **Commercial Package (`packageId` -> D1 `package_features`)**: Server-authoritative feature entitlements (`basic`, `premium`, `advanced`).
- **Business Mode (`businessMode`)**: `catalogue_only` | `catalogue_whatsapp` | `ecommerce`.
- **Languages (`defaultLocale`, `supportedLocales`)**: e.g., `["en"]`, `["en", "mr"]`.

### Backward Compatibility Rules (Mandatory)
- Existing `designVariant` (`"basic" | "premium" | "jewellery"`) remains valid and maps cleanly to reusable templates when `templateId` is unset.
- **Do not hardcode `catalogue_whatsapp` as a blanket default for existing tenants.** Unconfigured tenants derive `businessMode` dynamically from their active entitlements:
  - Has `shoppingCart` (existing Premium / Advanced stores) -> derives `"ecommerce"` (preserving Cart Drawer & WhatsApp checkout).
  - Lacks `shoppingCart` & has `whatsappEnquiry` (existing Basic stores) -> derives `"catalogue_whatsapp"`.
  - Neither -> derives `"catalogue_only"`.
- **Server-Side Business Mode Enforcement**: `businessMode` actively narrows effective `enabledFeatures` server-side before returning storefront payloads or honoring feature-gated operations (not merely hiding UI icons):
  - `"catalogue_only"`: strips `shoppingCart`, `paymentGateway`, `whatsappOrdering`, `whatsappEnquiry`.
  - `"catalogue_whatsapp"`: strips `shoppingCart`, `paymentGateway`.
  - `"ecommerce"`: retains features allowed by D1 `package_features`.

---

## 4. Template Registry, Ownership, Versioning & Server/Client Boundaries

### Resolution Flow
`Hostname` -> `Host Classifier & Tenant Resolver` -> `Tenant + tenant_settings + package_features` -> `Template Metadata Registry (Ownership, Version & Mode Validation)` -> `Approved Component Overrides` -> `Client Component Map & Storefront Rendering`

### Security & Ownership Rules
1. **Build-Time Registration Only**: All templates and override components are registered explicitly at build time. Unregistered, dynamic, or arbitrary DB strings are rejected.
2. **Strict Tenant Ownership**: Private custom templates (`templateType: "custom"`) and private override keys (`allowedTenantIds`) validate that the resolved `tenantId` is explicitly listed. Any unauthorized or cross-tenant assignment is rejected server-side (`updateAdminCustomization`, Super Admin APIs) and at render resolution.
3. **Safe Reusable Fallback Only**: When an assignment is missing, unowned, or invalid, resolution falls back **exclusively to an approved `"reusable"` template** aligned with `industryType` / `designVariant`. It **never** falls back to another tenant's private custom template or override.
4. **Server/Client Serialization Boundary**: Serializable metadata and validation live in pure server-safe TypeScript modules (`lib/templates/contracts.ts`, `lib/templates/metadata.ts`). React components stay strictly in client UI modules (`lib/templates/component-registry.tsx`) and are never serialized across server payloads.

### Template Versioning, Deprecation & Rollback
- Templates register explicit semver entries (`"1.0.0"`, `"1.1.0"`, ...), each marked `"active" | "deprecated" | "sunset"` with an optional `rollbackVersion` / `migrationTarget`.
- Breaking template updates **must** register a new minor/major version rather than mutating existing pinned tenants in-place.
- Existing tenants keep their pinned `templateVersion` unless explicitly upgraded and validated by Super Admin.
- Deprecated versions continue rendering safely for pinned tenants while emitting warnings on new assignments; rollback restores a tenant's previous pinned `templateId` + `templateVersion` + snapshot immediately without code deploys.

---

## 5. Phase H2–H5 Architecture Status (H2–H4 Implemented; H5 Pending)

### Phase H1 vs H3 Database Evolution
- **Phase H1** introduced `lib/templates/*` adapters with zero schema changes so unmigrated environments remained compatible.
- **Phase H3** added `db/migrations/0002_hybrid_client_lifecycle.sql` (backward-compatible `ALTER TABLE` columns on `tenants` and `tenant_settings`, plus `client_requirement_revisions`, `change_requests`, `change_request_history`, `change_request_git_commits`, `deployment_batches`, `deployment_batch_items`, and `tenant_private_documents`), wired cleanly to `lib/storefront/tenant-data.ts` and `lib/store-admin/service.ts` with fallback support.
- **Phase H4** integrated 10 `/api/super-admin/*` lifecycle endpoints and `TemplateLibraryPanel`, `ChangeRequestsPanel`, `DeploymentsPanel`, and `ClientWorkspaceView` into `components/shared/super-admin/SuperAdminApp.tsx`.

### Client Requirement Management (Phase H3–H4)
Reuses `tenants`, `domains`, `tenant_settings`, `subscriptions`, and `audit_logs` (no separate CRM or duplicate tenant rows):
- **`client_requirement_revisions`** (append-only revision history linked to `tenant_id`): preserves the **original requirement** (`revision_number = 1`) and records every subsequent scope revision, structured brief, reference assets, approval timestamp, `approved_by_user_id`, internal notes, and approval reference—never silently overwriting prior approved briefs.
- Change requests reference the exact `requirement_revision_id` they implement or supersede.

### Change Request Management & Traceability (Phase H3–H4)
- **Classifications**: `1. content_update`, `2. branding_theme`, `3. layout_config`, `4. component_override`, `5. custom_template`, `6. shared_feature`, `7. bug_fix`, `8. business_logic`.
- **Lifecycle**: `requested -> analysis -> estimated -> approved -> in_development -> testing -> client_review -> ready_for_deployment -> deployed -> completed` (plus `rejected`, `cancelled`, `on_hold`).
- **Append-Only Audit & Cost Integrity**:
  - Store monetary estimates strictly in **integer minor units** (`estimated_cost_paise` / `currency`).
  - Status transitions, approvals, and internal comments are **append-only** in `change_request_history` (immutable timestamps & responsible user IDs).
  - Support **many-to-many deployment & commit traceability** (`change_request_git_commits`, `deployment_batches`, `deployment_batch_items`) so one CR can link multiple commits and one shared Workers/Pages deployment can ship multiple verified tenant CRs.
  - Transitioning to `deployed` / `completed` requires verified deployment evidence / authorized confirmation and must match tenant ownership across `tenant_id`.

### Private Document Security (Phase H3)
- Dedicated **`PRIVATE_DOCS_BUCKET`** R2 binding is the preferred production isolation strategy alongside tenant-prefixed keys (`tenants/{tenantId}/agency-docs/...`) and server-only download endpoints (`requirePlatformSuperAdmin()` + MFA + CSRF + file magic-byte validation + `audit_logs`).
- Private agency documents, internal developer notes, and cost estimates are **strictly forbidden** in `/api/public/media`, `/api/store-admin/*` (unless explicitly shared), and public storefront SSR payloads.

### Custom Client Example Target (Phase H5)
- **Tenant**: `shine-bridal-jewellery` (`domain: "jewellery"`, custom template `shine-bridal-jewellery`, theme `royal-luxury`, `supportedLocales: ["en", "mr"]`, `businessMode: "catalogue_whatsapp"`, cart & online payment disabled, code location `components/jewellery/custom/shine-bridal-jewellery/`).
