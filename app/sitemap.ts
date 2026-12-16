import type { MetadataRoute } from "next";
import { activeClientConfig } from "@/config/active-client";
import { products } from "@/data/products";
import { categories } from "@/data/categories";
import { policyPages } from "@/data/policies";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = activeClientConfig.brand.seo.baseUrl;

  const collectionRoutes = [
    "all",
    "new-arrivals",
    "best-sellers",
    ...categories.map((c) => c.slug),
  ].map((slug) => ({
    url: `${baseUrl}/collections/${slug}`,
  }));

  const productRoutes = products.map((p) => ({
    url: `${baseUrl}/products/${p.slug}`,
  }));

  const careRoutes = Object.keys(policyPages).map((slug) => ({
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
