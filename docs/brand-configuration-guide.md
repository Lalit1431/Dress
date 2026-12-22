# Brand Configuration Guide

A new client storefront is created by configuring `clients/<client-id>/` rather than editing UI components.

## Client Directory Files

Each client folder under `clients/` contains four files:

1. `brand.config.ts` — Business name, logo text/image, favicon, tagline, colour palette (`primary`, `primaryDeep`, `secondary`, `accent`, `accentLight`, `background`, `backgroundMuted`, `text`, `mutedText`), contact details (WhatsApp, phone, email, address, business hours), social links, currency, SEO metadata, homepage copy/hero imagery, and policy notes.
2. `categories.ts` — Client category list (`CategoryItem[]`) and optional occasion items (`OccasionItem[]`).
3. `products.ts` — Client product catalogue (`Product[]`).
4. `client.config.ts` — Combines `clientId`, `domain`, `purchasedPackage`, `appMode`, `brand`, `categories`, `occasions`, and `products`.

## Dynamic Theme Tokens

`config/brand.config.ts` maps `BrandColors` to CSS custom properties in `styles/tokens.css` (`--color-burgundy`, `--color-deep-burgundy`, `--color-soft-rose`, `--color-gold`, `--color-gold-light`, `--color-ivory`, `--color-ivory-muted`, `--color-charcoal`, `--color-muted-text`).

Included theme presets (`THEME_PRESETS`):
- Luxury Burgundy & Gold
- Modern Black & White
- Elegant Rose & Ivory
- Royal Blue & Gold
- Minimal Beige & Brown
- Emerald Green & Cream

## Multi-Industry Support

`IndustryType` supports `"clothing"`, `"fashion-boutique"`, `"jewellery"`, `"footwear"`, `"cosmetics"`, `"handbags"`, `"gifts"`, and `"retail"`. Sample client configurations are included at `clients/designer-dresses/` and `clients/demo-jewellery/`.
