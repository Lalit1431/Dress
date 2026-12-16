# Package Upgrade Guide

Upgrading an existing client from **Basic → Premium**, **Basic → Advanced**, or **Premium → Advanced** does not require rebuilding their website from scratch.

## Upgrade Steps

1. **Preserve Existing Client Config**: Keep `clients/<client-id>/brand.config.ts`, `products.ts`, and `categories.ts` untouched (existing branding, products, and domain remain intact).
2. **Update Package Configuration**:
   - In `clients/<client-id>/client.config.ts`, update `purchasedPackage` to `"premium"` or `"advanced"`.
   - For **Basic → Premium**: Populate optional `homepage.premiumHero` and `homepage.instagramPosts` imagery in `brand.config.ts` if not already supplied.
3. **Additional Infrastructure for Advanced Upgrades**:
   - Provision database (PostgreSQL / D1 / Supabase), authentication provider, server-side entitlement checks, role-based admin authorization, and payment gateway webhooks (Razorpay/Stripe) with server-only environment secrets.
   - Never rely solely on client-side `NEXT_PUBLIC_*` flags for admin or payment security.
4. **Rebuild & Redeploy**:
   - Run `npm run build:client -- --client=<client-id> --mode=production --package=<new-tier>` and redeploy to the client's existing domain.
5. **Update Maintenance Tier**: Transition monthly billing to the upgraded package maintenance rate.
