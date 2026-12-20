# Independent Client Website Projects (`clients/`)

This directory is reserved for **custom, independently developed and deployed client storefront projects**.

## Target Structure

```text
clients/
├── client-one/
│   ├── src/
│   ├── public/
│   ├── package.json
│   ├── next.config.ts
│   └── .env.example
└── client-two/
    ├── src/
    ├── public/
    ├── package.json
    ├── next.config.ts
    └── .env.example
```

## Rules for Every Client Project
1. **Independent Frontend**: Each client has its own UI, assets, `package.json`, `next.config.ts`, and Cloudflare Pages deployment.
2. **Centralized Backend Only**: Communicate exclusively with `NEXT_PUBLIC_API_URL` (`https://api.webbharari.in`).
3. **Zero Backend Secrets**: Never include D1/R2/KV bindings, database schemas, or backend credentials in client projects.
4. **No Cross-Client Imports**: Never import source code from another client folder; reuse only `shared/` contracts and API utilities.
5. **Security**: `NEXT_PUBLIC_TENANT_SLUG` is a public identifier only; all protected mutations enforce server-side session & RBAC checks.

## Example Client `.env.example`

```env
NEXT_PUBLIC_API_URL=https://api.webbharari.in
NEXT_PUBLIC_TENANT_SLUG=client-slug
```

*(Note: Existing `clients/demo-fashion`, `clients/demo-jewellery`, and `clients/designer-dresses` folders are preserved for the public demo showcases in `webbharari-website/` during the transition.)*
