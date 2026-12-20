/**
 * Centralized environment-based tenant domain & URL builder.
 *
 * Local development defaults:
 *   baseDomain = "localhost", protocol = "http", port = "3000"
 *   -> http://<slug>.localhost:3000
 *
 * Production defaults (when NODE_ENV === "production" and not localhost):
 *   baseDomain = "webbharari.in", protocol = "https", port = ""
 *   -> https://<slug>.webbharari.in
 */

export interface TenantUrlEnvironment {
  baseDomain: string;
  protocol: "http" | "https";
  port: string;
  isLocal: boolean;
}

export function getTenantUrlEnvironment(): TenantUrlEnvironment {
  const envBase =
    process.env.NEXT_PUBLIC_TENANT_BASE_DOMAIN?.trim().toLowerCase() || "";
  const envProto =
    process.env.NEXT_PUBLIC_PLATFORM_PROTOCOL?.trim().toLowerCase() || "";
  const envPort = process.env.NEXT_PUBLIC_PLATFORM_PORT?.trim() || "";

  const runtimeWindow = (
    globalThis as {
      window?: { location?: { hostname?: string; port?: string } };
    }
  ).window;
  const runtimeHost = runtimeWindow?.location?.hostname ?? "";
  const runtimePort = runtimeWindow?.location?.port ?? "";

  const isLocalHostRuntime = runtimeHost
    ? runtimeHost === "localhost" ||
      runtimeHost === "127.0.0.1" ||
      runtimeHost.endsWith(".localhost")
    : process.env.NODE_ENV !== "production";

  const baseDomain = envBase || (isLocalHostRuntime ? "localhost" : "webbharari.in");
  const isLocal =
    baseDomain === "localhost" ||
    baseDomain === "127.0.0.1" ||
    baseDomain.endsWith(".localhost");

  const protocol: "http" | "https" =
    envProto === "https" || envProto === "http"
      ? envProto
      : isLocal
        ? "http"
        : "https";

  const port = envPort || (isLocal ? runtimePort || "3000" : "");

  return { baseDomain, protocol, port, isLocal };
}

export function buildDefaultTenantHostname(slug: string): string {
  const cleanSlug = slug
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const { baseDomain } = getTenantUrlEnvironment();
  return `${cleanSlug || "store"}.${baseDomain}`;
}

export function buildTenantOriginUrl(
  hostname: string,
  path = "",
  options?: { tenantSlug?: string; domainType?: string }
): string {
  const cleanHost = hostname
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");

  const env = getTenantUrlEnvironment();
  const isPlatformSubdomain =
    options?.domainType === "platform_subdomain" ||
    cleanHost.endsWith(".localhost") ||
    cleanHost.endsWith(".webbharari.in");

  let targetHost = cleanHost;
  if (isPlatformSubdomain) {
    const derivedSlug =
      options?.tenantSlug?.trim().toLowerCase() ||
      cleanHost.split(".")[0] ||
      "store";
    targetHost = `${derivedSlug}.${env.baseDomain}`;
  }

  const isLocalHost =
    targetHost === "localhost" ||
    targetHost === "127.0.0.1" ||
    targetHost.endsWith(".localhost");

  const protocol = isLocalHost ? "http" : env.protocol;
  const port = isLocalHost && !targetHost.includes(":") ? env.port || "3000" : "";
  const portSuffix = port ? `:${port}` : "";
  const normalizedPath = path ? (path.startsWith("/") ? path : `/${path}`) : "";

  return `${protocol}://${targetHost}${portSuffix}${normalizedPath}`;
}

export function isLocalTenantHostname(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase().split(":")[0] ?? "";
  return clean === "localhost" || clean === "127.0.0.1" || clean.endsWith(".localhost");
}
