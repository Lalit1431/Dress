# Client Onboarding Guide

Follow this 12-step process to onboard and launch a new client:

1. **Demonstrate All Three Packages**: Share the live Demo Mode URL (`NEXT_PUBLIC_APP_MODE=demo`), walk through Basic, Premium, Advanced (`/demo/admin`), and `/demo/pricing`, and preview their brand name/colours live using **Customize Brand**.
2. **Confirm Selected Package**: Finalize Basic (`₹5,000 + ₹500/mo`), Premium (`₹10,000 + ₹750/mo`), or Advanced (`From ₹25,000 + ₹1,500/mo`). Clarify that domain, paid hosting/infra, and payment gateway fees are separate.
3. **Collect Branding Information**: Business name, logo/favicon files, primary/secondary/accent/background colours, WhatsApp number, email, address, Instagram handle, and policy text.
4. **Collect Product Photographs & Details**: Product titles, codes, categories, prices, sizes, colours, fabric/craft details, and portrait/square images placed in `public/images/...`.
5. **Create Client Configuration**: Duplicate `clients/designer-dresses/` into `clients/<new-client-id>/` and update `brand.config.ts`, `categories.ts`, `products.ts`, and `client.config.ts`.
6. **Apply Selected Package**: Set `purchasedPackage` (`"basic" | "premium" | "advanced"`) and `appMode: "production"` in `clients/<new-client-id>/client.config.ts`.
7. **Generate Client-Specific Build**: Run `npm run build:client -- --client=<new-client-id> --mode=production --package=<tier>` (add `--export` for static Cloudflare Pages output).
8. **Run Functional & Responsive Testing**: Validate `npm run typecheck`, `npm run lint`, `npm test`, and Playwright E2E checks against desktop, tablet, and mobile breakpoints.
9. **Obtain Client Approval**: Deploy a preview URL (Vercel / Cloudflare Pages preview) for sign-off.
10. **Deploy Website**: Deploy `.next/` or static `out/` to the client's hosting environment.
11. **Connect Custom Domain & SSL**: Point DNS (`A` / `CNAME`) and verify HTTPS certificate issuance.
12. **Start Monthly Maintenance**: Track monthly retainer schedule for updates, product additions, and uptime checks.
