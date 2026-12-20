import type { NextRequest } from "next/server";
import { getPublicStorefrontProductBySlug } from "@/lib/storefront/public";
import { buildPublicStorefrontDeps, toPublicJsonResponse } from "@/api/v1/storefront/_shared";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenant: string; slug: string }> }
) {
  const { tenant, slug } = await context.params;
  const deps = await buildPublicStorefrontDeps(request);
  const res = await getPublicStorefrontProductBySlug(deps, tenant, slug);
  return toPublicJsonResponse(res);
}
