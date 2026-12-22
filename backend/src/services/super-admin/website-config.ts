import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { domains, tenantSettings } from "@/db/schema";
import { generateSecureToken } from "@/lib/auth/crypto";
import { getHostConfigFromEnv, normalizeStrictHostname } from "@/lib/routing/host-classifier";
import { getWorkerContext } from "@/utils/worker-context";

export type WebsiteRuntimeEnvironment = "development" | "production";

export type WebsiteConfigStatus =
  | "custom_domain_verified"
  | "configured"
  | "partial"
  | "not_configured";

export interface StoredTenantWebsiteConfig {
  devWebsiteUrl?: string | null;
  prodWebsiteUrl?: string | null;
  updatedAt?: string;
  updatedByUserId?: string | null;
}

export interface ResolvedTenantWebsiteConfig {
  devWebsiteUrl: string | null;
  prodWebsiteUrl: string | null;
  verifiedCustomDomain: string | null;
  resolvedWebsiteUrl: string | null;
  domainLabel: string | null;
  environment: WebsiteRuntimeEnvironment;
  status: WebsiteConfigStatus;
  statusMessage: string | null;
  updatedAt: string | null;
}

export const STOREFRONT_UNCONFIGURED_MESSAGE =
  "Website not configured. Contact WebBharari support.";

const RESERVED_PLATFORM_PRODUCTION_HOSTS = new Set([
  "webbharari.in",
  "www.webbharari.in",
  "api.webbharari.in",
  "admin.webbharari.in",
  "superadmin.webbharari.in",
  "store-admin.webbharari.in",
  "demo.webbharari.in",
]);

function isLoopbackOrLocalhost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase();
  return (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "0.0.0.0" ||
    lower.endsWith(".localhost")
  );
}

function isIpv4Address(hostname: string): boolean {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname.trim());
}

function hasUnsafeCharacters(raw: string): boolean {
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
}

function parseJsonObject(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/**
 * Determines active runtime environment strictly from trusted server-side configuration.
 * Never trusts client-supplied headers or incoming request hostnames alone.
 */
export function resolveWebsiteRuntimeEnvironment(): WebsiteRuntimeEnvironment {
  const workerEnv = (getWorkerContext()?.env ?? {}) as Record<string, unknown>;
  const explicitEnv =
    (typeof workerEnv.WEBSITE_ENVIRONMENT === "string" && workerEnv.WEBSITE_ENVIRONMENT) ||
    process.env.WEBSITE_ENVIRONMENT ||
    (typeof workerEnv.ENVIRONMENT === "string" && workerEnv.ENVIRONMENT) ||
    process.env.ENVIRONMENT ||
    "";
  const normalizedExplicit = explicitEnv.trim().toLowerCase();
  if (normalizedExplicit === "development" || normalizedExplicit === "dev") {
    return "development";
  }
  if (normalizedExplicit === "production" || normalizedExplicit === "prod") {
    return "production";
  }

  const baseDomain =
    (typeof workerEnv.PLATFORM_TENANT_BASE_DOMAIN === "string" &&
      workerEnv.PLATFORM_TENANT_BASE_DOMAIN.trim().toLowerCase()) ||
    process.env.PLATFORM_TENANT_BASE_DOMAIN?.trim().toLowerCase() ||
    "";

  if (baseDomain && isLoopbackOrLocalhost(baseDomain)) {
    return "development";
  }
  if (baseDomain) {
    return "production";
  }

  return process.env.NODE_ENV === "production" ? "production" : "development";
}

function getAuthorizedPlatformSubdomainSuffixes(): string[] {
  const workerEnv = (getWorkerContext()?.env ?? {}) as Record<string, unknown>;
  const rawList =
    (typeof workerEnv.AUTHORIZED_STOREFRONT_BASE_DOMAINS === "string" &&
      workerEnv.AUTHORIZED_STOREFRONT_BASE_DOMAINS) ||
    process.env.AUTHORIZED_STOREFRONT_BASE_DOMAINS ||
    (typeof workerEnv.PLATFORM_TENANT_BASE_DOMAIN === "string" &&
      workerEnv.PLATFORM_TENANT_BASE_DOMAIN) ||
    process.env.PLATFORM_TENANT_BASE_DOMAIN ||
    "";

  const suffixes = new Set<string>(["webbharari.in"]);
  for (const part of rawList.split(",")) {
    const clean = normalizeStrictHostname(part);
    if (clean && !isLoopbackOrLocalhost(clean)) {
      suffixes.add(clean);
    }
  }
  return Array.from(suffixes);
}

/**
 * Validates and normalizes a Super Admin configured website URL for development or production.
 */
export function validateConfiguredWebsiteUrl(
  rawValue: unknown,
  target: "development" | "production"
): { ok: true; url: string | null; hostname: string | null } | { ok: false; error: string } {
  if (rawValue === null || rawValue === undefined) {
    return { ok: true, url: null, hostname: null };
  }
  if (typeof rawValue !== "string") {
    return { ok: false, error: `Invalid ${target} website URL value.` };
  }

  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { ok: true, url: null, hostname: null };
  }
  if (trimmed.length > 512 || hasUnsafeCharacters(trimmed)) {
    return { ok: false, error: `Malformed ${target} website URL.` };
  }
  if (trimmed.includes("@")) {
    return {
      ok: false,
      error: "Website URLs must not contain embedded credentials or '@' characters.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: `Enter a full ${target} URL including scheme (e.g. ${
        target === "development" ? "http://localhost:4001" : "https://store.example.com"
      }).`,
    };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "Website URLs must not contain credentials." };
  }
  if (parsed.search || parsed.hash) {
    return {
      ok: false,
      error: "Website URLs must be clean origin/base URLs without query parameters or fragments.",
    };
  }

  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== "http:" && protocol !== "https:") {
    return { ok: false, error: "Only HTTP (localhost dev) and HTTPS URLs are permitted." };
  }

  const rawHost = parsed.hostname.toLowerCase();
  const normalizedHost = normalizeStrictHostname(rawHost);
  if (!normalizedHost) {
    return { ok: false, error: "Website URL contains an invalid hostname." };
  }

  const hostCfg = getHostConfigFromEnv();

  if (target === "development") {
    if (protocol === "http:" && !isLoopbackOrLocalhost(normalizedHost)) {
      return {
        ok: false,
        error: "Plain HTTP development URLs are permitted only for localhost or 127.0.0.1 hosts.",
      };
    }
    if (
      hostCfg.platformPrimaryHosts.has(normalizedHost) &&
      !isLoopbackOrLocalhost(normalizedHost)
    ) {
      return {
        ok: false,
        error: "Platform primary control-plane hosts cannot be assigned as a client website URL.",
      };
    }
  } else {
    if (protocol !== "https:") {
      return { ok: false, error: "Production website URLs must use HTTPS." };
    }
    if (isLoopbackOrLocalhost(normalizedHost) || isIpv4Address(normalizedHost)) {
      return {
        ok: false,
        error: "Production website URLs cannot point to localhost or raw IP addresses.",
      };
    }
    if (!normalizedHost.includes(".")) {
      return {
        ok: false,
        error: "Production website URL must use a valid public hostname.",
      };
    }
    if (
      RESERVED_PLATFORM_PRODUCTION_HOSTS.has(normalizedHost) ||
      hostCfg.platformPrimaryHosts.has(normalizedHost) ||
      hostCfg.platformDemoHosts.has(normalizedHost)
    ) {
      return {
        ok: false,
        error: "Reserved WebBharari platform hostnames cannot be assigned as client storefront URLs.",
      };
    }
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  const normalizedUrl = cleanPath ? `${parsed.origin}${cleanPath}` : parsed.origin;
  return { ok: true, url: normalizedUrl, hostname: normalizedHost };
}

export async function assertProductionUrlAuthorizedForTenant(
  db: AppDatabase,
  tenantId: string,
  prodUrlResult: { url: string | null; hostname: string | null },
  tenantDomainRows: Array<{ hostname: string; domainType: string; verificationStatus: string }>
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!prodUrlResult.url || !prodUrlResult.hostname) {
    return { ok: true };
  }

  const hostname = prodUrlResult.hostname;

  // Reject claiming a hostname registered to another tenant
  const existingDomainRow = (
    await db.select().from(domains).where(eq(domains.hostname, hostname)).limit(1)
  )[0];
  if (existingDomainRow && existingDomainRow.tenantId !== tenantId) {
    return {
      ok: false,
      error: `Hostname '${hostname}' is already registered to another client.`,
    };
  }

  // Must match either a registered domain for this tenant OR an authorized platform subdomain suffix
  const belongsToTenantDomains = tenantDomainRows.some((d) => d.hostname.toLowerCase() === hostname);
  const authorizedSuffixes = getAuthorizedPlatformSubdomainSuffixes();
  const matchesAuthorizedSuffix = authorizedSuffixes.some(
    (suffix) => hostname.endsWith(`.${suffix}`) && hostname.length > suffix.length + 1
  );

  if (!belongsToTenantDomains && !matchesAuthorizedSuffix) {
    return {
      ok: false,
      error: `Production URL hostname '${hostname}' must be a subdomain under an authorized WebBharari domain or registered in Domains for this client first.`,
    };
  }

  return { ok: true };
}

export function extractStoredWebsiteConfig(
  homepageJson: string | null | undefined
): StoredTenantWebsiteConfig {
  const parsed = parseJsonObject(homepageJson);
  const rawCfg = parsed.websiteConfig;
  if (!rawCfg || typeof rawCfg !== "object" || Array.isArray(rawCfg)) {
    return {};
  }
  const obj = rawCfg as Record<string, unknown>;
  return {
    devWebsiteUrl: typeof obj.devWebsiteUrl === "string" ? obj.devWebsiteUrl : null,
    prodWebsiteUrl: typeof obj.prodWebsiteUrl === "string" ? obj.prodWebsiteUrl : null,
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : undefined,
    updatedByUserId: typeof obj.updatedByUserId === "string" ? obj.updatedByUserId : null,
  };
}

export function stripInternalWebsiteConfigFromHomepage(
  homepageObj: Record<string, unknown>
): Record<string, unknown> {
  const copy = { ...homepageObj };
  delete copy.websiteConfig;
  return copy;
}

export function resolveTenantWebsiteConfiguration(params: {
  homepageJson?: string | null;
  tenantDomains: Array<{
    hostname: string;
    domainType: string;
    isPrimary: boolean;
    verificationStatus: string;
  }>;
  environment?: WebsiteRuntimeEnvironment;
}): ResolvedTenantWebsiteConfig {
  const environment = params.environment ?? resolveWebsiteRuntimeEnvironment();
  const stored = extractStoredWebsiteConfig(params.homepageJson);

  const devCheck = validateConfiguredWebsiteUrl(stored.devWebsiteUrl ?? null, "development");
  const devWebsiteUrl = devCheck.ok ? devCheck.url : null;

  const prodCheck = validateConfiguredWebsiteUrl(stored.prodWebsiteUrl ?? null, "production");
  const prodWebsiteUrl = prodCheck.ok ? prodCheck.url : null;

  const verifiedCustomDomainRow =
    params.tenantDomains.find(
      (d) =>
        d.verificationStatus === "verified" &&
        d.domainType === "custom_domain" &&
        d.isPrimary &&
        !isLoopbackOrLocalhost(d.hostname)
    ) ??
    params.tenantDomains.find(
      (d) =>
        d.verificationStatus === "verified" &&
        d.domainType === "custom_domain" &&
        !isLoopbackOrLocalhost(d.hostname)
    ) ??
    null;

  const verifiedCustomDomain = verifiedCustomDomainRow
    ? normalizeStrictHostname(verifiedCustomDomainRow.hostname)
    : null;

  let resolvedWebsiteUrl: string | null = null;
  let status: WebsiteConfigStatus = "not_configured";

  if (environment === "development") {
    resolvedWebsiteUrl = devWebsiteUrl;
    if (resolvedWebsiteUrl) {
      status = "configured";
    } else if (prodWebsiteUrl || verifiedCustomDomain) {
      status = "partial";
    } else {
      status = "not_configured";
    }
  } else {
    if (verifiedCustomDomain) {
      resolvedWebsiteUrl = `https://${verifiedCustomDomain}`;
      status = "custom_domain_verified";
    } else if (prodWebsiteUrl) {
      resolvedWebsiteUrl = prodWebsiteUrl;
      status = "configured";
    } else if (devWebsiteUrl) {
      status = "partial";
    } else {
      status = "not_configured";
    }
  }

  let domainLabel: string | null = null;
  if (resolvedWebsiteUrl) {
    try {
      domainLabel = new URL(resolvedWebsiteUrl).host;
    } catch {
      domainLabel = verifiedCustomDomain;
    }
  }

  const statusMessage = resolvedWebsiteUrl ? null : STOREFRONT_UNCONFIGURED_MESSAGE;

  return {
    devWebsiteUrl,
    prodWebsiteUrl,
    verifiedCustomDomain,
    resolvedWebsiteUrl,
    domainLabel,
    environment,
    status,
    statusMessage,
    updatedAt: stored.updatedAt ?? null,
  };
}

export async function saveTenantWebsiteConfigToSettings(params: {
  db: AppDatabase;
  tenantId: string;
  devWebsiteUrl: string | null;
  prodWebsiteUrl: string | null;
  actorUserId: string;
}): Promise<{ updatedAt: string }> {
  const existing = (
    await params.db
      .select()
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, params.tenantId))
      .limit(1)
  )[0];

  const existingHomepage = parseJsonObject(existing?.homepageJson);
  const nowIso = new Date().toISOString();

  const nextHomepage = {
    ...existingHomepage,
    websiteConfig: {
      devWebsiteUrl: params.devWebsiteUrl,
      prodWebsiteUrl: params.prodWebsiteUrl,
      updatedAt: nowIso,
      updatedByUserId: params.actorUserId,
    },
  };

  if (existing) {
    await params.db
      .update(tenantSettings)
      .set({
        homepageJson: JSON.stringify(nextHomepage),
        updatedAt: nowIso,
      })
      .where(eq(tenantSettings.tenantId, params.tenantId));
  } else {
    await params.db.insert(tenantSettings).values({
      id: `tset_${generateSecureToken(10)}`,
      tenantId: params.tenantId,
      brandJson: "{}",
      contactJson: "{}",
      homepageJson: JSON.stringify(nextHomepage),
      seoJson: "{}",
      policiesJson: "{}",
      updatedAt: nowIso,
    });
  }

  return { updatedAt: nowIso };
}
