import { NextResponse, type NextRequest } from "next/server";
import {
  buildCustomerAuthDeps,
  toCustomerJsonResponse,
} from "@/api/v1/storefront/_shared";
import { customerForgotPassword } from "@/services/storefront/customer-auth";

export async function POST(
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
  const result = await customerForgotPassword(deps, tenant, payload);
  return toCustomerJsonResponse(result);
}
