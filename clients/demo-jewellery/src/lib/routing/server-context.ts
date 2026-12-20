import type { PackageType } from "@/types/platform";
import {
  getHostConfigFromEnv,
  type HostClassificationKind,
  type RouteNamespace,
  type TenantLookupOutcome,
} from "./host-classifier";

export interface ServerRoutingContext {
  hostKind: HostClassificationKind;
  routeNamespace: RouteNamespace;
  trustedHostname: string | null;
  tenantId: string | null;
  tenantSlug: string | null;
  packageId: PackageType | null;
}

const DEFAULT_FALLBACK_CONTEXT: ServerRoutingContext = {
  hostKind: "platform_demo",
  routeNamespace: "demo",
  trustedHostname: null,
  tenantId: null,
  tenantSlug: process.env.NEXT_PUBLIC_TENANT_SLUG?.trim() || null,
  packageId: null,
};

export async function resolveTenantHostFromRuntime(
  _hostname: string
): Promise<TenantLookupOutcome> {
  return { status: "unknown" };
}

export async function getRuntimeHostConfig() {
  return getHostConfigFromEnv();
}

export async function getServerRoutingContext(): Promise<ServerRoutingContext> {
  return DEFAULT_FALLBACK_CONTEXT;
}
