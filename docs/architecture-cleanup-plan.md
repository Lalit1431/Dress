# Legacy Root Cleanup & Migration Plan

## Current Status
Obsolete monolithic `app/`, `open-next.config.ts`, and root `.next/` / `.open-next/` / `out/` build artifacts have been removed.
All four target applications (`backend/`, `super-admin/`, `store-admin/`, `webbharari-website/`) build independently without referencing legacy root folders.

## Audit of Remaining Root Folders & Files

| Root Path | Current Consumers | Classification | Safe Action |
|---|---|---|---|
| `.wrangler/state/v3/` | `backend/` (`--persist-to ../.wrangler/state`) | **Required State** | Keep permanently at root (or migrate intentionally later). |
| `db/` (`migrations/`, `schema.ts`, `tenant.ts`, `seed.ts`) | `tests/*.test.ts`, root `drizzle.config.ts` | **Required for Root Tests** | Keep until `tests/` are migrated into `backend/tests/`. |
| `lib/` (`auth/`, `super-admin/`, `store-admin/`, `media/`, `routing/`, `templates/`, `storefront/`) | `tests/*.test.ts`, `proxy.ts` | **Required for Root Tests** | Keep until `tests/` import from `backend/src/` and `webbharari-website/src/`. |
| `components/`, `data/`, `config/`, `hooks/`, `styles/`, `public/`, `types/` | `tests/*.test.ts` (`storefront`, `platform-landing`, `jewellery-template`, `hybrid-template-*`, `super-admin-login`), `scripts/build-client.mjs` | **Required for Root Tests & Scripts** | Keep until storefront/admin tests are relocated to `webbharari-website/` & `super-admin/`. |
| `proxy.ts` | `tests/host-routing.test.ts` | **Required for Root Tests** | Migrate host-routing tests to `backend/src/middleware/host-classifier.ts`, then remove `proxy.ts`. |
| `scripts/build-client.mjs` | Legacy root `build:pages:demo` / `build:client` scripts | **Legacy Script** | Retire once CI/CD switches to `webbharari-website/` and `clients/<slug>/` builds. |
| `scripts/orchestrate.mjs` | Root `dev:all`, `build:all`, `typecheck:all` | **Active Optional Orchestration** | Keep at root. |
| `wrangler.jsonc`, `drizzle.config.ts`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs` | Root scripts & `tests/` | **Legacy Root Configs** | Remove only after Phase 2 test migration completes. |

## Safe Phased Cleanup Sequence
1. **Phase A — Migrate Backend Tests**: Move `auth-rbac-r2`, `db-isolation`, `db-scalability-load`, `host-routing`, `store-admin`, `super-admin`, `hybrid-lifecycle-h3/h4` tests to `backend/tests/` importing from `../src/...`.
2. **Phase B — Migrate Frontend & Demo Tests**: Move `storefront`, `platform-landing`, `jewellery-template`, `hybrid-template-h1/h2`, `super-admin-login` tests to `webbharari-website/tests/` and `super-admin/tests/`.
3. **Phase C — Remove Legacy Root Code**: Once `npm run test` passes from the target subprojects, safely delete root `db/`, `lib/`, `components/`, `data/`, `config/`, `hooks/`, `styles/`, `public/`, `types/`, `proxy.ts`, `wrangler.jsonc`, `drizzle.config.ts`, `next.config.ts`, and `tsconfig.json`.
