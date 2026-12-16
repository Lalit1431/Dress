# Product Architecture

This repository implements a single-codebase, configuration-driven commercial e-commerce platform built on **Next.js 16**, **TypeScript**, **Tailwind CSS v4**, **GSAP**, and **Framer Motion**, initially showcased with **Designer Dresses Official**.

## Core Architecture Principles

1. **Single Master Codebase**: Basic, Premium, and Advanced tiers share the same components, routing, and build system rather than maintaining three forked codebases.
2. **Configuration & Feature Flag Separation**:
   - `config/packages.config.ts` — package pricing, maintenance charges, and comparison matrix.
   - `config/features.config.ts` — strongly typed `FeatureKey` entitlements per `PackageType` (`basic | premium | advanced`).
   - `config/brand.config.ts` — theme presets, CSS variable injection, and live brand customization helpers.
   - `config/app.config.ts` — runtime/build mode (`demo` vs `production`), default package, and separated agency sales enquiry config.
   - `config/active-client.ts` — single client selection barrel rewritten during per-client builds.
3. **Provider Layer (`components/providers/`)**:
   - `PlatformProvider` (`PackageProvider`, `BrandProvider`, `FeatureProvider`) resolves active package, dynamic brand tokens (`--color-burgundy`, `--color-deep-burgundy`, `--color-ivory`, `--color-gold`, etc.), and `hasFeature()`.
   - `StoreProvider` handles local shopping bag, wishlist, search, quick view, reseller modal, and account modal—gated by active feature flags.
4. **Tiered Views**:
   - **Basic (`components/basic/`)**: Lightweight static-friendly homepage, standard product cards (View Details + WhatsApp Enquiry), About & Contact pages, zero GSAP runtime overhead.
   - **Premium (`components/premium/`, `components/home/`)**: Full luxury Designer Dresses Official storefront with 6-stage GSAP hero entrance, mega menu, search overlay, advanced collection filters, Quick View, Wishlist, Shopping Bag, Instagram gallery, and Wholesale/Reseller modal.
   - **Advanced (`components/advanced/`)**: All Premium features plus interactive demo Customer Portal and `/demo/admin` Admin Console (Products, Categories, Inventory, Orders, Customers, Analytics, Website CMS) backed by isolated browser storage (`ddo_demo_admin_v1`).
5. **Isolated Per-Client Deployments (`clients/`)**:
   - Each client lives under `clients/<client-id>/` (`brand.config.ts`, `products.ts`, `categories.ts`, `client.config.ts`).
   - `scripts/build-client.mjs` selects one client at build time so no unrelated client data or assets are bundled into production deployments.
