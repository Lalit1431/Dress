import type { MetadataRoute } from "next";
import { isProductionMode } from "@/config/app.config";
import {
  PLATFORM_AGENCY_CONFIG,
  PLATFORM_TEMPLATE_SHOWCASE,
} from "@/config/platform-marketing.config";
import {
  buildStaticFallbackStorefront,
  getStorefrontForCurrentRequest,
} from "@/lib/storefront/tenant-data";

export const dynamic = "force-static";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const storefront =
    (await getStorefrontForCurrentRequest()) ?? buildStaticFallbackStorefront();

  if (storefront.source !== "d1_tenant" && !isProductionMode()) {
    const base = PLATFORM_AGENCY_CONFIG.seo.baseUrl;
    return [
      { url: base },
      { url: `${base}/templates` },
      ...PLATFORM_TEMPLATE_SHOWCASE.map((tpl) => ({
        url: `${base}/templates/${tpl.id}`,
      })),
      { url: `${base}/features` },
      { url: `${base}/pricing` },
      { url: `${base}/about` },
      { url: `${base}/contact` },
    ];
  }

  const baseUrl = storefront.brand.seo.baseUrl;

  const collectionRoutes = [
    "all",
    "new-arrivals",
    "best-sellers",
    ...storefront.categories.map((c) => c.slug),
  ].map((slug) => ({
    url: `${baseUrl}/collections/${slug}`,
  }));

  const productRoutes = storefront.products.map((p) => ({
    url: `${baseUrl}/products/${p.slug}`,
  }));

  const careRoutes = Object.keys(storefront.policies).map((slug) => ({
    url: `${baseUrl}/care/${slug}`,
  }));

  return [
    { url: baseUrl },
    { url: `${baseUrl}/about` },
    { url: `${baseUrl}/contact` },
    ...collectionRoutes,
    ...productRoutes,
    ...careRoutes,
  ];
}
