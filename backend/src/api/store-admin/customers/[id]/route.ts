import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import {
  getAdminCustomerById,
  updateAdminCustomerStatus,
} from "@/lib/store-admin/service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const result = await getAdminCustomerById(guardInput, id);
  return toServiceNextResponse(result);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { id } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const result = await updateAdminCustomerStatus(guardInput, id, payload);
  return toServiceNextResponse(result);
}
