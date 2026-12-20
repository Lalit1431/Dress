import { APP_CONFIG } from "@/config/app.config";

const PLATFORM_MARKETING_EXACT_PATHS = new Set([
  "/",
  "/templates",
  "/features",
  "/pricing",
  "/about",
  "/contact",
]);

/**
 * Determines whether the current route path belongs to the Platform Agency Marketing UI
 * rather than a client storefront, Store Admin, or standalone interactive Demo route.
 *
 * Strictly returns `false` on verified tenant custom domains and production single-client builds.
 */
export function isPlatformMarketingPath(
  pathname: string | null | undefined,
  opts?: { isTenantRuntime?: boolean; isProductionMode?: boolean }
): boolean {
  if (opts?.isTenantRuntime) return false;
  if (opts?.isProductionMode ?? APP_CONFIG.mode === "production") return false;
  if (!pathname) return false;
  if (PLATFORM_MARKETING_EXACT_PATHS.has(pathname)) return true;
  return pathname.startsWith("/templates/");
}
