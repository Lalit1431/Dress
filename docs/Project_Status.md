# Project Status

Current Branch: feature/multi-tenant-saas

## Completed
- Phase A: Database Foundation
- Phase B: Trusted Host Classification and Routing
- Phase C: Authentication and Security
- Phase D: Dynamic Storefront
- Phase E: Customer Store Admin
- Phase F: Platform Super Admin
- Premium Jewellery Website Template (Luxury Gold/Diamond/Bridal & Fashion Artificial/Oxidised/Western with configurable tenant theme and GSAP/Framer Motion animations)
- Domain-wise Component Refactoring (`components/fashion`, `components/saree`, `components/jewellery`, `components/footwear`, `components/shared`)
- Phase H1: Hybrid Multi-Tenant Template Registry, Resolver, Ownership Validation & BusinessMode Foundation
- Phase H2: Domain Four-Layer Refactor (`templates/`, `overrides/`, `custom/`, `shared/`), Versioned Base Templates (`1.0.0` / `1.1.0`) & All 6 Typed Override Slots
- Phase H3: Hybrid Schema Migration (`0002_hybrid_client_lifecycle.sql`), Client Requirement Revisions, Change Requests Lifecycle, Deployment Traceability, Private R2 `PRIVATE_DOCS_BUCKET` (`agency-docs`) & Server `businessMode` Enforcement
- Phase H4: Super Admin Template Library, Scoped Client Workspace, Requirements/Documents, Change Requests & Deployments UI + `/api/super-admin/*` Lifecycle APIs
- Super Admin Login Redesign (`/admin/login` & `/supeadmin` split-screen Navy/Orange/Slate UI, light/dark persistence, EN/Marathi translations, password recovery, and dynamic testing/prod MFA toggle)
- Agency Platform Marketing Landing Page (`/`, `/templates`, `/templates/[templateId]`, `/demo/[templateId]`, `/features`, `/pricing`, light-first + dark theme isolation, EN/Marathi support, GSAP ScrollTrigger animations, isolated iframe Live Demo, and Cloudflare Pages static export)
- Stitch Super Admin SaaS Control Plane UI & Real D1 Data Integration (`/admin` collapsible `260px`/`72px` sidebar, `KPICard`, `ChartCard`, `DataTable`, `StatusBadge`, EN/मराठी, light/dark persistence, global search, and `GET /api/super-admin/operations`)
- D1 Database Scalability Preparation (`db/adapter.ts` atomic batching & shard routing, `0003_scalability_indexes.sql` composite indexes, `lib/db/pagination.ts` keyset cursor pagination, `lib/db/telemetry.ts` slow-query monitoring, `lib/cache/tenant-cache.ts` stampede-safe L1+KV cache, Super Admin live DB Health & migration thresholds, and `tests/db-scalability-load.test.ts` benchmark)
- WebBharari Platform Rebrand (landing page, header, footer, Super Admin auth & dashboard, favicon, PWA manifest, SEO metadata, and `/branding/` SVG/PNG assets)
- Permanent Multi-Tenant Local Routing & Super Admin Website Preview (`/admin/preview/[tenantId]`, `*.localhost` local dev routing fix in `extractTrustedHostname`, and Websites/Workspace actions: Preview Website, Open Live Website, Open Store Admin, Connect Domain)
- `jewellery-maison@2.0.0` Royal Maharashtrian Bridal UI (`royal-maharashtrian` theme preset, **Shine Jewellery** / **शाईन ज्वेलरी** demo config under `shine-bridal-jewellery` in `catalogue_whatsapp` mode, EN/मराठी bilingual support, Instagram-inspired catalogue & PDP, preserved `1.0.0` rollback & Layer-3 overrides, and strict `catalogue_whatsapp` entitlement stripping)

## Local Routing & Website Preview Architecture
- **Root Cause & Fix**: `next dev` binds to `localhost`, so `request.url` carried `localhost` while browsers sent `Host: <tenant>.localhost:3000`. `extractTrustedHostname` in `lib/routing/host-classifier.ts` now accepts `*.localhost` host headers only when `NODE_ENV !== "production"` and the server bind host is local loopback (`localhost`, `127.0.0.1`, `0.0.0.0`). Production mismatch checks and spoofed-header stripping remain strictly enforced.
- **Local Development Workflow**: Run `npm run dev` once and open `http://<tenant>.localhost:3000` (e.g., `http://vastraudyog.localhost:3000`) in any modern browser without editing `hosts` or restarting the server.
- **Super Admin Website Preview**: `/admin/preview/[tenantId]/[[...slug]]` (rewritten to `/internal/platform-admin/preview/[tenantId]/[[...slug]]`) enforces Super Admin auth (`evaluatePlatformAdminPageAccess`), loads actual D1 tenant data (`loadTenantStorefrontById(..., { allowPreview: true })`) before domain verification, sets `noindex, nofollow` + `no-store`, and renders a clear Preview Mode banner.
- **Security Guarantees**: Arbitrary external `Host` headers against `localhost` are rejected with HTTP 400; `x-forwarded-host`, `x-original-host`, `x-host`, `x-tenant-id`, and `x-resolved-*` are stripped; customer storefront & Store Admin routes remain isolated.

## Pending
- Phase G: Commerce and Integrations
- Phase H5: First Custom Client Onboarding (`shine-bridal-jewellery`)

## Rules
- No production deployment without approval.
- Preserve existing Demo Mode.
- Update this file after each completed phase.
