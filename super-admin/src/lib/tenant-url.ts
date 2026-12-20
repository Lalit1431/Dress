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

  const isLocalHostRuntime =
    typeof window !== "undefined"
      ? window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1" ||
        window.location.hostname.endsWith(".localhost")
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

  const port =
    envPort ||
    (isLocal
      ? typeof window !== "undefined" && window.location.port
        ? window.location.port
        : "3000"
      : "");

  return { baseDomain, protocol, port, isLocal };
}

export function buildDefaultTenantHostname(slug: string): string {
  const cleanSlug = slug
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const env = getTenantUrlEnvironment();
  return cleanSlug ? `${cleanSlug}.${env.baseDomain}` : env.baseDomain;
}

export function buildTenantOriginUrl(
  hostname: string,
  slugOrOptions?: string | { tenantSlug?: string; domainType?: string },
  domainTypeOrOptions?: string | { tenantSlug?: string; domainType?: string }
): string {
  const slug =
    typeof slugOrOptions === "string" && slugOrOptions
      ? slugOrOptions
      : typeof domainTypeOrOptions === "object"
        ? domainTypeOrOptions?.tenantSlug
        : typeof slugOrOptions === "object"
          ? slugOrOptions?.tenantSlug
          : undefined;
  const domainType =
    typeof domainTypeOrOptions === "object"
      ? domainTypeOrOptions?.domainType
      : typeof domainTypeOrOptions === "string"
        ? domainTypeOrOptions
        : typeof slugOrOptions === "object"
          ? slugOrOptions?.domainType
          : undefined;
  const cleanHost = hostname
    .trim()
    .replace(/^https?:\/\//i, "")
    .split("/")[0]
    .replace(/:\d+$/, "");
  const env = getTenantUrlEnvironment();
  const resolvedHost = (() => {
    if (!env.isLocal) return cleanHost;
    if (domainType === "custom_domain" && !cleanHost.endsWith(".webbharari.in")) {
      return cleanHost;
    }
    if (
      cleanHost === "localhost" ||
      cleanHost === "127.0.0.1" ||
      cleanHost.endsWith(".localhost")
    ) {
      return cleanHost;
    }
    if (slug && (domainType === "platform_subdomain" || cleanHost.endsWith(".webbharari.in"))) {
      return `${slug}.${env.baseDomain}`;
    }
    if (cleanHost.endsWith(".webbharari.in")) {
      const parsedSlug = cleanHost.slice(0, -".webbharari.in".length);
      return parsedSlug ? `${parsedSlug}.${env.baseDomain}` : env.baseDomain;
    }
    return cleanHost;
  })();

  const portSuffix =
    env.port &&
    !(env.protocol === "http" && env.port === "80") &&
    !(env.protocol === "https" && env.port === "443")
      ? `:${env.port}`
      : "";
  return `${env.protocol}://${resolvedHost}${portSuffix}`;
}
