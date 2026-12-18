import type { PackageType } from "@/types/platform";

export type HostClassificationKind =
  | "platform_primary"
  | "platform_demo"
  | "verified_tenant"
  | "rejected_unknown";

export type RouteNamespace =
  | "platform_admin"
  | "platform_store_admin"
  | "platform_public"
  | "demo"
  | "tenant_store_admin"
  | "tenant_storefront"
  | "blocked_route"
  | "rejected_domain";

export type RejectionReason =
  | "invalid_host"
  | "host_mismatch"
  | "unsafe_path"
  | "unknown_domain"
  | "unverified_domain"
  | "suspended_tenant"
  | "blocked_namespace";

export interface TrustedHostConfig {
  platformPrimaryHosts: ReadonlySet<string>;
  platformDemoHosts: ReadonlySet<string>;
  allowDemoOnPrimary: boolean;
}

export interface VerifiedTenantMatch {
  tenantId: string;
  tenantSlug: string;
  packageId: PackageType;
  hostname: string;
}

export type TenantLookupOutcome =
  | { status: "verified_active"; tenant: VerifiedTenantMatch }
  | { status: "unverified" }
  | { status: "suspended" }
  | { status: "unknown" };

export type TenantHostResolver = (hostname: string) => Promise<TenantLookupOutcome>;

export const INTERNAL_ROUTING_HEADERS = [
  "x-resolved-host-kind",
  "x-resolved-route-namespace",
  "x-resolved-trusted-host",
  "x-resolved-tenant-id",
  "x-resolved-tenant-slug",
  "x-resolved-tenant-package",
  "x-tenant-id",
] as const;

export const UNTRUSTED_SPOOF_HEADER_NAMES = [
  "x-forwarded-host",
  "x-original-host",
  "x-host",
  "x-tenant-id",
  "x-resolved-host-kind",
  "x-resolved-route-namespace",
  "x-resolved-trusted-host",
  "x-resolved-tenant-id",
  "x-resolved-tenant-slug",
  "x-resolved-tenant-package",
] as const;

const HOSTNAME_LABEL_REGEX =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

const HOST_HEADER_WITH_OPTIONAL_PORT_REGEX = /^([a-z0-9.-]+)(?::([0-9]{1,5}))?$/;

/**
 * Strips client-supplied spoofing headers and any prior internal routing headers.
 * Must run on every incoming request before internal classification headers are written.
 */
export function stripUntrustedRoutingHeaders(headers: Headers): string[] {
  const detectedSpoofHeaders: string[] = [];
  for (const name of UNTRUSTED_SPOOF_HEADER_NAMES) {
    if (headers.has(name)) {
      detectedSpoofHeaders.push(name);
    }
  }
  for (const name of INTERNAL_ROUTING_HEADERS) {
    headers.delete(name);
  }
  return detectedSpoofHeaders;
}

/**
 * Parses and strictly validates a raw hostname without port.
 * Rejects empty strings, wildcards, paths, userinfo (`@`), whitespace, or invalid RFC labels.
 */
export function normalizeStrictHostname(rawHost: string | null | undefined): string | null {
  if (!rawHost) return null;
  const trimmed = rawHost.trim().toLowerCase();
  if (!trimmed || trimmed.length > 253) return null;
  if (/[\s/@\\?#\x00-\x1f\x7f]/.test(trimmed)) return null;

  const match = trimmed.match(HOST_HEADER_WITH_OPTIONAL_PORT_REGEX);
  if (!match) return null;

  const hostname = match[1];
  const portRaw = match[2];
  if (portRaw !== undefined) {
    const portNum = Number(portRaw);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return null;
    }
  }

  if (hostname.startsWith(".") || hostname.endsWith(".") || hostname.includes("..")) {
    return null;
  }

  if (!HOSTNAME_LABEL_REGEX.test(hostname)) {
    return null;
  }

  return hostname;
}

/**
 * Checks pathname for open-redirect / path-smuggling tricks (e.g. `//evil.com`, `/\evil.com`).
 */
export function isSafePathname(pathname: string): boolean {
  if (!pathname.startsWith("/")) return false;
  if (pathname.startsWith("//") || pathname.startsWith("/\\")) return false;
  if (/[\x00-\x1f\x7f\\]/.test(pathname)) return false;
  const lower = pathname.toLowerCase();
  if (lower.includes("%2f%2f") || lower.includes("%5c")) return false;
  return true;
}

/**
 * Sanitizes relative redirect targets to prevent open-redirect attacks.
 * Rejects protocol-relative URLs, external schemes, backslashes, or control characters.
 */
export function sanitizeSafeRelativeRedirect(
  rawTarget: string | null | undefined,
  fallback = "/"
): string {
  if (!rawTarget) return fallback;
  const trimmed = rawTarget.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (!isSafePathname(trimmed)) return fallback;
  if (/^\/[a-z0-9+.-]*:/i.test(trimmed)) return fallback;
  return trimmed;
}

/**
 * Parses host configuration strictly from server environment variables.
 * Uses exact hostname sets only — never wildcard substring matches.
 */
export function getHostConfigFromEnv(
  env: Record<string, string | undefined> = process.env
): TrustedHostConfig {
  const parseList = (raw: string | undefined, defaults: string[]) => {
    const source = raw?.trim() ? raw.split(",") : defaults;
    const set = new Set<string>();
    for (const item of source) {
      const normalized = normalizeStrictHostname(item);
      if (normalized) {
        set.add(normalized);
      }
    }
    return set;
  };

  const platformPrimaryHosts = parseList(env.PLATFORM_PRIMARY_HOSTS, [
    "platform.localhost",
    "localhost",
    "127.0.0.1",
  ]);
  const rootHost = normalizeStrictHostname(env.PLATFORM_ROOT_DOMAIN);
  if (rootHost && env.PLATFORM_ROOT_DOMAIN && env.PLATFORM_ROOT_DOMAIN !== "localhost:3000") {
    platformPrimaryHosts.add(rootHost);
  }

  const platformDemoHosts = parseList(env.PLATFORM_DEMO_HOSTS, ["demo.localhost"]);
  const appMode = env.NEXT_PUBLIC_APP_MODE?.trim().toLowerCase();
  const allowDemoOnPrimary = appMode !== "production";

  return {
    platformPrimaryHosts,
    platformDemoHosts,
    allowDemoOnPrimary,
  };
}

const LOCAL_LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0"]);

function isLocalhostSubdomainOrLoopback(hostname: string): boolean {
  return (
    LOCAL_LOOPBACK_HOSTS.has(hostname) ||
    hostname.endsWith(".localhost")
  );
}

/**
 * Extracts trusted request hostname ONLY from the server request URL.
 * Rejects mismatched Host headers and completely ignores `x-forwarded-host` & `x-tenant-id`.
 *
 * In non-production local development (`NODE_ENV !== "production"`), Next.js `next dev`
 * binds to `localhost` / `127.0.0.1` so `request.url` carries the bind host while browsers
 * send `Host: <tenant>.localhost:3000`. When both the server bind host is local loopback
 * and the incoming `Host` header is a valid `*.localhost` subdomain (or loopback),
 * the `*.localhost` hostname is accepted without disabling production mismatch checks.
 */
export function extractTrustedHostname(params: {
  requestUrl: string;
  hostHeader?: string | null;
  allowLocalhostSubdomainMismatch?: boolean;
}): { hostname: string; error?: never } | { hostname: null; error: "invalid_host" | "host_mismatch" } {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(params.requestUrl);
  } catch {
    return { hostname: null, error: "invalid_host" };
  }

  const urlHostname = normalizeStrictHostname(parsedUrl.hostname);
  if (!urlHostname) {
    return { hostname: null, error: "invalid_host" };
  }

  if (params.hostHeader !== undefined && params.hostHeader !== null) {
    const normalizedHeaderHost = normalizeStrictHostname(params.hostHeader);
    if (!normalizedHeaderHost) {
      return { hostname: null, error: "invalid_host" };
    }
    if (normalizedHeaderHost !== urlHostname) {
      const allowLocalDev =
        params.allowLocalhostSubdomainMismatch ?? process.env.NODE_ENV !== "production";
      if (
        allowLocalDev &&
        LOCAL_LOOPBACK_HOSTS.has(urlHostname) &&
        isLocalhostSubdomainOrLoopback(normalizedHeaderHost)
      ) {
        return { hostname: normalizedHeaderHost };
      }
      return { hostname: null, error: "host_mismatch" };
    }
  }

  return { hostname: urlHostname };
}

export interface HostRoutingResult {
  action: "next" | "rewrite" | "reject";
  statusCode: 200 | 400 | 403 | 404;
  hostKind: HostClassificationKind;
  routeNamespace: RouteNamespace;
  trustedHostname: string | null;
  rewritePathname?: string;
  tenantContext?: VerifiedTenantMatch;
  rejectionReason?: RejectionReason;
}

function stripLeadingSegment(pathname: string, segmentPrefix: string): string {
  const rest = pathname.slice(segmentPrefix.length);
  if (!rest) return "";
  return rest.startsWith("/") ? rest : `/${rest}`;
}

const PLATFORM_ADMIN_PREFIXES = ["/admin", "/supeadmin", "/superadmin"] as const;

function matchPathPrefix(pathname: string, prefixes: readonly string[]): string | null {
  for (const prefix of prefixes) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return prefix;
    }
  }
  return null;
}

/**
 * Server-side trusted host classification and route namespace resolver.
 * Note: Classification identifies the route namespace only; Phase C enforces
 * authentication, sessions, memberships, and RBAC permissions.
 */
export async function classifyHostAndRoute(params: {
  requestUrl: string;
  hostHeader?: string | null;
  pathname?: string;
  hostConfig?: TrustedHostConfig;
  resolveTenantByHost: TenantHostResolver;
}): Promise<HostRoutingResult> {
  const extracted = extractTrustedHostname({
    requestUrl: params.requestUrl,
    hostHeader: params.hostHeader,
  });

  if (extracted.error) {
    return {
      action: "reject",
      statusCode: 400,
      hostKind: "rejected_unknown",
      routeNamespace: "rejected_domain",
      trustedHostname: null,
      rejectionReason: extracted.error,
    };
  }

  const trustedHostname = extracted.hostname;
  let pathname = params.pathname;
  if (pathname === undefined) {
    pathname = new URL(params.requestUrl).pathname || "/";
  }

  if (!isSafePathname(pathname)) {
    return {
      action: "reject",
      statusCode: 400,
      hostKind: "rejected_unknown",
      routeNamespace: "blocked_route",
      trustedHostname,
      rejectionReason: "unsafe_path",
    };
  }

  // Never allow external clients to call internal rewrite targets directly
  if (pathname === "/internal" || pathname.startsWith("/internal/")) {
    return {
      action: "reject",
      statusCode: 404,
      hostKind: "rejected_unknown",
      routeNamespace: "blocked_route",
      trustedHostname,
      rejectionReason: "blocked_namespace",
    };
  }

  const config = params.hostConfig ?? getHostConfigFromEnv();

  // 1. Dedicated Platform Demo Host (isolated from tenant D1 data and production admin)
  if (config.platformDemoHosts.has(trustedHostname)) {
    if (
      matchPathPrefix(pathname, [
        ...PLATFORM_ADMIN_PREFIXES,
        "/store-admin",
      ])
    ) {
      return {
        action: "reject",
        statusCode: 404,
        hostKind: "platform_demo",
        routeNamespace: "blocked_route",
        trustedHostname,
        rejectionReason: "blocked_namespace",
      };
    }

    return {
      action: "next",
      statusCode: 200,
      hostKind: "platform_demo",
      routeNamespace: "demo",
      trustedHostname,
    };
  }

  // 2. Platform Primary Host (/admin, /supeadmin, /superadmin -> Super Admin; /store-admin -> Shared Customer Admin)
  if (config.platformPrimaryHosts.has(trustedHostname)) {
    const adminPrefix = matchPathPrefix(pathname, PLATFORM_ADMIN_PREFIXES);
    if (adminPrefix) {
      const suffix = stripLeadingSegment(pathname, adminPrefix);
      return {
        action: "rewrite",
        statusCode: 200,
        hostKind: "platform_primary",
        routeNamespace: "platform_admin",
        trustedHostname,
        rewritePathname: `/internal/platform-admin${suffix}`,
      };
    }

    if (pathname === "/store-admin" || pathname.startsWith("/store-admin/")) {
      const suffix = stripLeadingSegment(pathname, "/store-admin");
      return {
        action: "rewrite",
        statusCode: 200,
        hostKind: "platform_primary",
        routeNamespace: "platform_store_admin",
        trustedHostname,
        rewritePathname: `/internal/store-admin${suffix}`,
      };
    }

    if ((pathname === "/demo" || pathname.startsWith("/demo/")) && !config.allowDemoOnPrimary) {
      return {
        action: "reject",
        statusCode: 404,
        hostKind: "platform_primary",
        routeNamespace: "blocked_route",
        trustedHostname,
        rejectionReason: "blocked_namespace",
      };
    }

    return {
      action: "next",
      statusCode: 200,
      hostKind: "platform_primary",
      routeNamespace: pathname.startsWith("/demo") ? "demo" : "platform_public",
      trustedHostname,
    };
  }

  // 3. Verified Customer Custom Domain (/admin -> tenant Store Admin, /* -> tenant Storefront)
  const lookup = await params.resolveTenantByHost(trustedHostname);

  if (lookup.status !== "verified_active") {
    const rejectionReason: RejectionReason =
      lookup.status === "unverified"
        ? "unverified_domain"
        : lookup.status === "suspended"
          ? "suspended_tenant"
          : "unknown_domain";

    return {
      action: "reject",
      statusCode: lookup.status === "suspended" ? 403 : 404,
      hostKind: "rejected_unknown",
      routeNamespace: "rejected_domain",
      trustedHostname,
      rejectionReason,
    };
  }

  // Custom domains must NEVER reach /store-admin, /supeadmin, /superadmin, /demo/* or platform marketing routes
  if (
    matchPathPrefix(pathname, [
      "/store-admin",
      "/supeadmin",
      "/superadmin",
      "/demo",
      "/templates",
      "/features",
      "/pricing",
    ])
  ) {
    return {
      action: "reject",
      statusCode: 404,
      hostKind: "verified_tenant",
      routeNamespace: "blocked_route",
      trustedHostname,
      tenantContext: lookup.tenant,
      rejectionReason: "blocked_namespace",
    };
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const suffix = stripLeadingSegment(pathname, "/admin");
    return {
      action: "rewrite",
      statusCode: 200,
      hostKind: "verified_tenant",
      routeNamespace: "tenant_store_admin",
      trustedHostname,
      tenantContext: lookup.tenant,
      rewritePathname: `/internal/store-admin${suffix}`,
    };
  }

  return {
    action: "next",
    statusCode: 200,
    hostKind: "verified_tenant",
    routeNamespace: "tenant_storefront",
    trustedHostname,
    tenantContext: lookup.tenant,
  };
}
