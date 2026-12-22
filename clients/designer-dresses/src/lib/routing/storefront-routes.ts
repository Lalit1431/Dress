export interface StorefrontRouteOptions {
  isDemoMode?: boolean;
}

export function buildProductHref(
  slug: string,
  options?: StorefrontRouteOptions
): string {
  const clean = encodeURIComponent(slug.trim());
  if (options?.isDemoMode) {
    return `/products/${clean}`;
  }
  return `/products?slug=${clean}`;
}

export function buildCollectionHref(
  slug?: string | null,
  options?: StorefrontRouteOptions
): string {
  const raw = (slug ?? "").trim();
  if (options?.isDemoMode) {
    return `/collections/${encodeURIComponent(raw || "all")}`;
  }
  if (!raw || raw === "all") {
    return "/collections";
  }
  return `/collections?slug=${encodeURIComponent(raw)}`;
}

export function buildCareHref(
  slug: string,
  options?: StorefrontRouteOptions
): string {
  const clean = encodeURIComponent(slug.trim());
  if (options?.isDemoMode) {
    return `/care/${clean}`;
  }
  return `/care?slug=${clean}`;
}
