import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import {
  getSuperAdminChangeRequestDetail,
  updateSuperAdminChangeRequest,
} from "@/lib/super-admin/hybrid-lifecycle";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await getSuperAdminChangeRequestDetail(guardInput, id);
  return toServiceNextResponse(res);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await updateSuperAdminChangeRequest(guardInput, id, payload);
  return toServiceNextResponse(res);
}
