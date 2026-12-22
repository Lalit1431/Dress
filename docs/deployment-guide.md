# Deployment Guide & Cloudflare Pages Compatibility

## 1. Cloudflare Pages Compatibility Report

The **Demo Mode** commercial showcase (`NEXT_PUBLIC_APP_MODE=demo`, `NEXT_PUBLIC_DEFAULT_PACKAGE=premium`, `STATIC_EXPORT=true`) is **100% compatible with Cloudflare Pages free static hosting**:

| Check | Status | Notes |
| :--- | :---: | :--- |
| `output: "export"` static generation | ✓ | Generates `out/` across 38 static/SSG routes (`index.html`, `404.html`, `/about`, `/contact`, `/demo/pricing`, `/demo/admin`, 11 `/collections/*`, 10 `/products/*`, 7 `/care/*`, `robots.txt`, `sitemap.xml`). |
| Server-side dependencies | ✓ None | Zero database connections, zero API routes, zero Server Actions, zero Node runtime middleware, zero secrets in `NEXT_PUBLIC_*`. |
| Image Strategy | ✓ | `images: { unoptimized: true }` when `STATIC_EXPORT=true`; serves optimized local WebP/JPEG assets directly from `out/images/`. |
| Client Isolation & Security | ✓ | `scripts/build-client.mjs` rewrites `config/active-client.ts` to bundle only the selected client (`designer-dresses` for Demo Mode), preventing leakage of other client catalogs. |
| Interactive Features in Static Build | ✓ | GSAP animations, Demo Control Panel, Basic/Premium/Advanced switching, Brand Customizer & Presets, Wishlist, Shopping Bag, Search, Collection Filters, WhatsApp URLs, and `/demo/admin` run purely client-side. |
| Windows Local Export Compatibility | ✓ | `scripts/build-client.mjs` includes `flattenWindowsSegmentFiles()` to normalize Windows backslash segment folders (`__next.*/*.txt` -> `__next.*.*.txt`) so local static servers match Linux/Cloudflare behavior with zero 404s. |

---

## 2. Exact Cloudflare Pages Build Settings (Commercial Demo)

- **Framework preset**: `None` (or `Next.js (Static HTML Export)`)
- **Build command**:
  ```bash
  npm run build:pages:demo
  ```
- **Build output directory**:
  ```text
  out
  ```
- **Node.js version**: `20` (set `NODE_VERSION=20` in Cloudflare Pages if needed)

---

## 3. Required Environment Variables

Safe public variables (also documented in `.env.example`):

```env
NEXT_PUBLIC_APP_MODE=demo
NEXT_PUBLIC_DEFAULT_PACKAGE=premium
NEXT_PUBLIC_CLIENT_ID=designer-dresses
STATIC_EXPORT=true
NEXT_PUBLIC_SALES_WHATSAPP_NUMBER=+91 9000000000
NEXT_PUBLIC_SALES_WHATSAPP_DIGITS=919000000000
NEXT_PUBLIC_SALES_EMAIL=sales@ateliercommerce.example
```

> **Note**: `npm run build:pages:demo` already passes `--client=designer-dresses --mode=demo --package=premium --export`. Set `NEXT_PUBLIC_SALES_WHATSAPP_NUMBER` / `NEXT_PUBLIC_SALES_WHATSAPP_DIGITS` in Cloudflare Pages Environment Variables so `/demo/pricing` enquiries route to your sales number.

---

## 4. GitHub Repository & Automatic Deployment Setup

1. Push the repository (branch `main` or `master` — or your active branch) to a private or public GitHub repository.
2. Included CI verification workflow at `.github/workflows/ci.yml` automatically runs `typecheck`, `lint`, `npm test`, and `npm run build:pages:demo` on every push and pull request.
3. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**:
   - Select your GitHub repository.
   - Set **Production branch** to `main` (or `master`).
   - Set **Build command** to `npm run build:pages:demo`.
   - Set **Build output directory** to `out`.
   - Add the environment variables from Section 3 (Production & Preview).
   - Save and deploy. Every subsequent `git push` triggers an automatic Cloudflare Pages rebuild and preview URL.

---

## 5. Custom Domain Configuration (Optional)

1. Once the Cloudflare Pages project is live on `*.pages.dev`, open **Custom domains → Set up a custom domain**.
2. Enter your demo domain (e.g., `demo.youragency.com`).
3. If DNS is managed on Cloudflare, Cloudflare automatically adds the `CNAME` record pointing to `<project>.pages.dev` and issues an automatic SSL/TLS certificate (`Full (strict)`).
4. If DNS is external (GoDaddy / Namecheap / Hostinger), create the `CNAME` record instructed by Cloudflare (`demo` -> `<project>.pages.dev`) and wait for SSL activation.

---

## 6. Client-Specific Production Deployments

```bash
# Static export for Basic or Premium client (Cloudflare Pages)
npm run build:client -- --client=demo-jewellery --mode=production --package=basic --export

# Standard Node.js / Vercel production build
npm run build:client -- --client=designer-dresses --mode=production --package=premium
```

### Recommended Hosting by Package
- **Basic & Premium**: **Cloudflare Pages** (`output: "export"` into `out/`, free bandwidth & SSL, up to 500 builds/month on Cloudflare Pages free tier) or **Vercel**.
- **Advanced (when live backend is provisioned)**: **Cloudflare Workers** (`@opennextjs/cloudflare` + D1/R2) or a **Hostinger VPS / Cloud VM** running Node.js, database, and payment webhooks.

---

## 7. Known Limitations (Free Static Demo)

- Demo Mode state (`ddo_demo_package_v1`, `ddo_demo_brand_v1`, `ddo_demo_admin_v1`, `ddo_bag_v1`, `ddo_wishlist_v1`) persists per browser via `localStorage`—not synced across devices.
- Uploaded logos in **Customize Brand** use client-side Data URLs in browser memory/storage and reset via **Reset Branding**.
- Admin Dashboard (`/demo/admin`) and Customer Portal represent interactive simulated previews; real authentication, database persistence, and live payments require backend provisioning for Advanced client production deployments.
