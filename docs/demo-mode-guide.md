# Demo Mode Guide

Demo Mode (`NEXT_PUBLIC_APP_MODE=demo`) allows live presentation of **Basic**, **Premium**, and **Advanced** tiers inside a single site without rebuilding.

## Floating Demo Control Panel

Rendered in Demo Mode (`components/demo/DemoControlPanel.tsx`):
- **Segmented Package Switcher**: Instant switching between Basic, Premium, and Advanced (`ddo_demo_package_v1` in `localStorage`). GSAP timelines clean up automatically when switching between Basic and Premium/Advanced.
- **Pricing Display**: Shows active one-time charge and monthly maintenance fee.
- **Compare Packages**: Opens `/demo/pricing` with all three cards, full comparison table, live preview triggers, and an agency-routed WhatsApp package enquiry form.
- **Admin Preview**: Appears when Advanced is selected, linking to `/demo/admin`.
- **Customize Brand**: Opens the live Brand Customizer drawer allowing temporary changes to business name, uploaded logo preview, primary/secondary/accent/background colours, 6 presets, tagline, WhatsApp number, and Instagram URL (`ddo_demo_brand_v1`).
- **Reset / Hide**: Resets demo state to defaults or minimizes the panel to a small restore pill.

## Production Mode Separation

When `NEXT_PUBLIC_APP_MODE=production`:
- The Demo Control Panel is not rendered.
- `/demo/pricing` and `/demo/admin` return `404` (`notFound()`).
- `localStorage` overrides and query parameters cannot unlock disabled package features.
