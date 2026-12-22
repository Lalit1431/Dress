import type { NextRequest } from "next/server";
import {
  buildCustomerAuthDeps,
  toCustomerJsonResponse,
} from "@/api/v1/storefront/_shared";
import { getCustomerSession } from "@/services/storefront/customer-auth";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenant: string }> }
) {
  const { tenant } = await context.params;
  const deps = await buildCustomerAuthDeps(request);
  const result = await getCustomerSession(deps, tenant);
  return toCustomerJsonResponse(result);
}
