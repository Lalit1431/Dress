# WebBharari — Backend-First SaaS Architecture

WebBharari is structured as a centralized backend platform with independently developed, buildable, and deployable frontend projects.

## Repository Structure

```text
dress/
├── backend/              # Centralized Cloudflare Worker API, D1/R2/KV, Auth & RBAC (port 8787)
├── super-admin/          # Independent Super Admin Portal (Cloudflare Pages, port 3001)
├── store-admin/          # Independent Store Admin Portal (Cloudflare Pages, port 3002)
├── webbharari-website/   # Public WebBharari Marketing Website & Showcase Demos (Cloudflare Pages, port 3000)
├── shared/               # Shared API contracts, API client, and canonical TypeScript types
├── clients/              # Future independent client website projects (ports 4001+) & demo configs
└── .wrangler/state/v3/   # Preserved local D1, R2, and KV persistence state
```

## Optional Root Development Orchestration

Root orchestration is optional — every subproject remains independently installable, buildable, and deployable from its own folder.

```powershell
# Start all four local servers together (Ctrl+C terminates all child processes cleanly)
npm run dev:all

# Start individual services
npm run dev:backend      # http://localhost:8787
npm run dev:website      # http://localhost:3000
npm run dev:superadmin   # http://localhost:3001
npm run dev:storeadmin   # http://localhost:3002

# Sequential workspace verification
npm run typecheck:all
npm run build:all
```

## Local Environment Configuration

Each frontend application reads its own `.env.local` (never exposing backend secrets):
- `webbharari-website/.env.local` → `NEXT_PUBLIC_API_URL=http://localhost:8787`
- `super-admin/.env.local` → `NEXT_PUBLIC_API_URL=http://localhost:8787`
- `store-admin/.env.local` → `NEXT_PUBLIC_API_URL=http://localhost:8787`
- `backend/` → uses `backend/wrangler.jsonc` and `backend/.dev.vars` (optional local secrets), persisting D1/R2/KV to `../.wrangler/state`.

## Cross-Origin Authentication Verification Checklist

Before loosening any cookie protections, validate the actual browser authentication flow across separate origins (`http://localhost:3001` / `http://localhost:3002` → `http://localhost:8787` locally; `https://admin.webbharari.in` / `https://store-admin.webbharari.in` → `https://api.webbharari.in` in production):
1. Confirm CORS preflight (`OPTIONS`) returns `Access-Control-Allow-Credentials: true` and exact allowlisted `Origin`.
2. Verify whether `__Host-` cookie prefixes and `SameSite=Lax` behave as expected over HTTP `localhost` ports (`3001` → `8787`) and HTTPS subdomains (`admin.webbharari.in` → `api.webbharari.in`).
3. Verify CSRF header (`x-csrf-token`) round-trips properly via `setInMemoryCsrfToken` when cookies are scoped to `api.webbharari.in` vs frontend origins.
4. Never broaden cookie `Domain` or weaken `__Host-` / `SameSite` protections without explicit security review after observing actual runtime behavior.

## Deployment Targets

| Project | Folder | Cloudflare Target | Build Output | Domain / Route |
|---|---|---|---|---|
| Centralized Backend API | `backend/` | Cloudflare Worker (`webbharari-api`) | Worker bundle | `api.webbharari.in` |
| Super Admin Portal | `super-admin/` | Cloudflare Pages | `out/` | `admin.webbharari.in` |
| Store Admin Portal | `store-admin/` | Cloudflare Pages | `out/` | `store-admin.webbharari.in` |
| Public Marketing & Demos | `webbharari-website/` | Cloudflare Pages | `out/` | `webbharari.in` |
| Custom Client Websites | `clients/<slug>/` | Cloudflare Pages | `out/` | `<client>.webbharari.in` / custom domain |
