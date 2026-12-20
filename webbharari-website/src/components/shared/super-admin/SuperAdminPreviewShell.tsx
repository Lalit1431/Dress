"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye } from "lucide-react";
import { buildThemeCssVariables } from "@/config/brand.config";
import type { SerializedStorefrontPayload } from "@/lib/storefront/tenant-data";
import { PlatformProvider } from "@/components/shared/providers/PlatformProvider";
import { StoreProvider } from "@/components/shared/providers/StoreProvider";
import { Header } from "@/components/shared/layout/Header";
import { Footer } from "@/components/shared/layout/Footer";
import { HomePageRouter } from "@/components/shared/routing/HomePageRouter";
import { CollectionCatalogClient } from "@/components/shared/product/CollectionCatalogClient";
import { ProductDetailClient } from "@/components/shared/product/ProductDetailClient";
import {
  getStorefrontProductBySlug,
  queryStorefrontCollection,
} from "@/lib/storefront/tenant-data";

export function SuperAdminPreviewShell({
  storefront,
  slugSegments,
}: {
  storefront: SerializedStorefrontPayload;
  slugSegments: string[];
}) {
  const router = useRouter();
  const previewBase = `/admin/preview/${encodeURIComponent(storefront.tenantId)}`;
  const themeVars = buildThemeCssVariables(storefront.brand.colors) as React.CSSProperties;

  const handlePreviewLinkClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const anchor = (e.target as HTMLElement | null)?.closest("a");
    if (!anchor) return;
    const href = anchor.getAttribute("href");
    if (!href || !href.startsWith("/") || href.startsWith("//")) return;
    if (href.startsWith("/admin")) return;

    e.preventDefault();
    const target = href === "/" ? previewBase : `${previewBase}${href}`;
    router.push(target);
  };

  const renderPreviewContent = () => {
    if (slugSegments.length === 0) {
      return <HomePageRouter />;
    }

    const [head, second] = slugSegments;
    if (head === "collections" && second) {
      const result = queryStorefrontCollection(storefront, { slug: second });
      return (
        <CollectionCatalogClient
          currentSlug={second}
          initialProducts={result.items}
        />
      );
    }

    if (head === "products" && second) {
      const product = getStorefrontProductBySlug(storefront, second);
      if (!product) {
        return (
          <div className="mx-auto max-w-2xl px-6 py-20 text-center">
            <h1 className="font-display text-2xl text-charcoal">Product Not Found</h1>
            <p className="mt-2 text-sm text-muted-text">
              This product is not active in {storefront.brand.businessName}.
            </p>
          </div>
        );
      }
      return <ProductDetailClient product={product} />;
    }

    if (head === "care" && second && storefront.policies[second]) {
      const policy = storefront.policies[second];
      return (
        <div className="mx-auto max-w-3xl px-6 py-14">
          <h1 className="font-display text-3xl text-charcoal">{policy.title}</h1>
          <div className="mt-6 space-y-4 text-sm leading-relaxed text-muted-text">
            {policy.sections.map((sec) => (
              <div key={sec.heading}>
                <h2 className="font-semibold text-charcoal">{sec.heading}</h2>
                <p className="mt-1">{sec.body}</p>
              </div>
            ))}
          </div>
        </div>
      );
    }

    return <HomePageRouter />;
  };

  return (
    <div className="min-h-screen">
      {/* Super Admin Preview Mode Banner */}
      <div className="sticky top-0 z-[70] flex flex-wrap items-center justify-between gap-3 border-b border-[#FF7900]/40 bg-[#102544] px-4 py-2.5 text-xs text-white">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded bg-[#FF7900] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#0B1220]">
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Preview Mode
          </span>
          <span className="font-semibold">{storefront.brand.businessName}</span>
          <span className="text-white/70">
            ({storefront.tenantSlug} · {storefront.resolvedTemplate?.templateId ?? storefront.designVariant}
            {storefront.resolvedTemplate?.templateVersion
              ? `@${storefront.resolvedTemplate.templateVersion}`
              : ""}{" "}
            · {storefront.resolvedTemplate?.businessMode ?? "ecommerce"})
          </span>
          <span className="hidden text-white/60 sm:inline">
            · Commerce &amp; public caching disabled
          </span>
        </div>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 rounded border border-white/25 bg-white/10 px-3 py-1 text-xs font-medium text-white hover:bg-white/20"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Super Admin
        </Link>
      </div>

      {/* Isolated Tenant Storefront Render */}
      <div
        style={themeVars}
        onClickCapture={handlePreviewLinkClick}
        className="flex min-h-screen flex-col bg-ivory text-charcoal"
      >
        <PlatformProvider initialStorefront={storefront}>
          <StoreProvider>
            <Header />
            <main className="flex-1">{renderPreviewContent()}</main>
            <Footer />
          </StoreProvider>
        </PlatformProvider>
      </div>
    </div>
  );
}
