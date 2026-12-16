# Deployment Guide & Cloudflare Compatibility

## Environment Variables

- `NEXT_PUBLIC_APP_MODE`: `"demo"` (interactive showcase) or `"production"` (fixed client deployment)
- `NEXT_PUBLIC_DEFAULT_PACKAGE`: `"basic"` | `"premium"` | `"advanced"`
- `NEXT_PUBLIC_CLIENT_ID`: client folder name under `clients/`
- `STATIC_EXPORT`: `"true"` to enable `output: "export"` + `images: { unoptimized: true }` for static hosting
- `NEXT_PUBLIC_SALES_WHATSAPP_NUMBER` / `NEXT_PUBLIC_SALES_WHATSAPP_DIGITS`: agency sales number for `/demo/pricing`

## Client-Specific Build Commands

```bash
# Build standard Next.js production bundle for a specific client
npm run build:client -- --client=designer-dresses --mode=production --package=premium

# Build static export (out/) for Cloudflare Pages free hosting
npm run build:client -- --client=demo-boutique --mode=production --package=basic --export
```

## Cloudflare Free Hosting Evaluation

### Static Export (`output: "export"`) Compatibility
- **Dynamic Routes**: `/collections/[slug]`, `/products/[slug]`, and `/care/[slug]` all implement `generateStaticParams()` and pre-render statically.
- **Images**: Under `STATIC_EXPORT=true`, `next.config.ts` sets `images: { unoptimized: true }` so local WebP/JPEG assets render directly from `out/images/` with zero Node image-optimizer server required.
- **Client Features**: GSAP animations, Wishlist (`localStorage`), Shopping Bag (`localStorage`), Search Overlay, Collection filters, and WhatsApp links all execute client-side and work in static export.
- **Server Features Excluded from Static Export**: `cacheComponents` and `partialPrefetching` are automatically disabled when `STATIC_EXPORT=true`.

### Recommended Hosting by Package
- **Basic & Premium**: **Cloudflare Pages** (static `out/` export — free bandwidth & SSL, 500 builds/month limit on free tier) or **Vercel**.
- **Advanced (when backend is provisioned)**: **Cloudflare Workers** (`@opennextjs/cloudflare` + D1/R2) or a dedicated **Hostinger VPS / Cloud VM** running Node.js, PostgreSQL, and payment webhooks.
