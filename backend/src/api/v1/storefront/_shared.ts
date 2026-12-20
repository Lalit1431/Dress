import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import { lookupTenantDomainOutcome } from "@/db/tenant";
import { getRuntimeHostConfig } from "@/lib/routing/server-context";
import type {
  PublicServiceResult,
  PublicStorefrontDeps,
} from "@/lib/storefront/public";

export async function buildPublicStorefrontDeps(
  request: NextRequest
): Promise<PublicStorefrontDeps> {
  const [db, hostConfig] = await Promise.all([
    getCloudflareDb(),
    getRuntimeHostConfig(),
  ]);

  return {
    db,
    requestUrl: request.url,
    hostHeader: request.headers.get("host"),
    hostConfig,
    resolveTenantByHost: (hostname: string) => lookupTenantDomainOutcome(db, hostname),
  };
}

export function toPublicJsonResponse(result: PublicServiceResult): NextResponse {
  return NextResponse.json(result.body, {
    status: result.status,
    headers: {
      "cache-control": "no-store",
    },
  });
}
