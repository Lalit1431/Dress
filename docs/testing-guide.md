# Testing Guide

## Available Automated Checks

```bash
npm run typecheck      # TypeScript validation (tsc --noEmit)
npm run lint           # ESLint validation
npm test               # Unit & asset integrity tests (tsx --test tests/storefront.test.ts)
npm run build          # Production Next.js build
npm run build:export   # Cloudflare static export verification (out/)
```

## Unit & Asset Integrity (`tests/storefront.test.ts`)

- INR currency formatting (`formatINR`)
- WhatsApp product enquiry URL generation (`buildProductWhatsAppUrl`)
- Agency-separated sales package WhatsApp URL generation (`buildSalesPackageWhatsAppUrl`)
- Email & reseller enquiry validation (`validateEmail`, `validateResellerEnquiry`)
- Package feature entitlements (`hasFeature`) across `basic`, `premium`, and `advanced`
- Package pricing configuration (`PACKAGES_CONFIG`)
- Isolated live brand customization (`applyBrandCustomization`)
- Verification that all local image assets referenced across all configured clients exist in `public/`

## Manual & Browser Verification Checklist

- **Basic Package**: Standard homepage, View Details & WhatsApp enquiry on cards, About/Contact pages, no Wishlist/Cart/QuickView/GSAP hero, `/demo/admin` blocked.
- **Premium Package**: GSAP cinematic hero, search overlay, collection filters, Quick View, Wishlist, Shopping Bag, Reseller modal, `/demo/admin` blocked.
- **Advanced Demo**: Customer Portal preview, `/demo/admin` sidebar modules (Dashboard, Products, Categories, Inventory, Orders, Customers, Analytics, Website CMS), Reset Demo Data.
- **Package Switching & Brand Customization**: Instant switching across Basic/Premium/Advanced, clean GSAP teardown/remount, live theme presets and brand name/WhatsApp overrides, zero console errors.
- **Production Mode (`NEXT_PUBLIC_APP_MODE=production`)**: Demo Control Panel hidden, `/demo/pricing` and `/demo/admin` return `404`, fixed client branding and package enforced.
- **Responsive Breakpoints**: Verified at `1920px`, `1440px`, `1024px`, `768px`, `430px`, `390px`, and `360px` with zero horizontal overflow.
