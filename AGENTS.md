<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Multi-Tenant SaaS Project Instructions

## Project Context
We are building a scalable multi-tenant e-commerce SaaS platform using the existing Next.js project.

## Source of Truth
- docs/multi-tenant-saas-architecture.md
- docs/hybrid-template-architecture.md
- docs/project_status.md

Read only relevant sections when working on a task. Do not repeatedly analyze the entire project.

## Tech Stack
- Next.js 16.5.2
- React 19.3.1
- TypeScript
- Tailwind CSS
- Cloudflare Workers + OpenNext
- Cloudflare D1 + Drizzle ORM
- Cloudflare R2 and KV

Do not upgrade dependencies without a verified technical reason.

## Git Safety
- Work on feature/multi-tenant-saas only.
- Preserve existing user changes.
- Never modify master.
- Never merge, push or deploy without approval.

## Architecture Rules
- Strict tenant data isolation.
- Resolve tenant from trusted server-side hostname/session.
- Never trust client-supplied tenant_id.
- Enforce server-side RBAC.
- Keep Super Admin separate from Store Admin.
- Reuse existing components and helpers.
- Preserve Demo Mode, static client builds and GSAP designs.

## Hybrid Template Architecture Rules
- Maintain four clear frontend layers: (1) Shared Components, (2) Base Templates, (3) Client Overrides, (4) Custom Templates.
- Follow configuration-first customization: Tenant Config (`tenant_settings`) -> Typed Component Overrides -> Independent Custom Template.
- Never place tenant-specific `tenantId` conditionals inside shared components.
- Keep serializable template metadata (`lib/templates/metadata.ts`) strictly separate from React component maps (`lib/templates/component-registry.tsx`); never serialize components through payloads or resolve arbitrary imports from DB strings.
- Enforce explicit tenant ownership on private custom templates and client-specific overrides; invalid/unowned assignments must fall back strictly to an approved reusable template.
- Register new breaking template updates under explicit semver versions; preserve existing pinned tenant versions and support safe rollback.
- Business modes (`catalogue_only`, `catalogue_whatsapp`, `ecommerce`) must restrict server-side entitlements/operations, not merely hide UI controls.
- Keep internal agency client requirements, change requests, estimates, and private R2 documents strictly scoped to Super Admin (`audit_logs` on sensitive mutations).
- Run focused tests, full regression tests, `typecheck`, `lint`, `build:pages:demo`, `demo-jewellery` static export, and `npx opennextjs-cloudflare build` after architectural changes.

## Token Efficiency
- Inspect only relevant files.
- Avoid repeating completed audits.
- Do not rewrite existing architecture documentation.
- Avoid unnecessary explanations and duplicate code.
- Combine related implementation tasks.
- Do not refactor unrelated modules.
- Do not repeat completed work in reports.

## Implementation Rules
- Implement only the explicitly requested phase.
- Reuse existing database schema and utilities.
- Avoid unnecessary dependencies.
- Do not implement future phases early.
- Stop when the requested task is complete.

## Testing
Run focused tests first.
Then run:
- npm run typecheck
- npm run lint
- npm test

Run relevant builds:
- npm run build:pages:demo
- npx opennextjs-cloudflare build

Never report tests as passed unless actually executed.

## Final Report
Keep reports concise:
1. Implemented
2. Files changed
3. Tests passed/failed
4. Blockers or risks
5. Next step

Do not repeat architecture details already documented.