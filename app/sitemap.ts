import type { MetadataRoute } from "next";
import { products } from "@/data/products";
import { categories } from "@/data/categories";
import { policyPages } from "@/data/policies";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://designerdressesofficial.example";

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

  return [{ url: baseUrl }, ...collectionRoutes, ...productRoutes, ...careRoutes];
}
