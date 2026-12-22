import type { NextRequest } from "next/server";
import {
  buildCustomerAuthDeps,
  toCustomerJsonResponse,
} from "@/api/v1/storefront/_shared";
import { customerLogout } from "@/services/storefront/customer-auth";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenant: string }> }
) {
  const { tenant } = await context.params;
  const deps = await buildCustomerAuthDeps(request);
  const result = await customerLogout(deps, tenant);
  return toCustomerJsonResponse(result);
}
