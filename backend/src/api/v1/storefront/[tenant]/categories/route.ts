import type { NextRequest } from "next/server";
import { listPublicStorefrontCategories } from "@/lib/storefront/public";
import { buildPublicStorefrontDeps, toPublicJsonResponse } from "@/api/v1/storefront/_shared";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenant: string }> }
) {
  const { tenant } = await context.params;
  const deps = await buildPublicStorefrontDeps(request);
  const res = await listPublicStorefrontCategories(deps, tenant);
  return toPublicJsonResponse(res);
}
