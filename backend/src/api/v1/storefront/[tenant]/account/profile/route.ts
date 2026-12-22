import { NextResponse, type NextRequest } from "next/server";
import {
  buildCustomerAuthDeps,
  toCustomerJsonResponse,
} from "@/api/v1/storefront/_shared";
import {
  getCustomerProfile,
  updateCustomerProfile,
} from "@/services/storefront/customer-auth";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenant: string }> }
) {
  const { tenant } = await context.params;
  const deps = await buildCustomerAuthDeps(request);
  const result = await getCustomerProfile(deps, tenant);
  return toCustomerJsonResponse(result);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ tenant: string }> }
) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { tenant } = await context.params;
  const deps = await buildCustomerAuthDeps(request);
  const result = await updateCustomerProfile(deps, tenant, payload);
  return toCustomerJsonResponse(result);
}
