import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import {
  getSuperAdminTenantDetails,
  updateSuperAdminTenant,
} from "@/lib/super-admin/service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { bindings, guardInput } = await buildGuardInputFromRequest(request);
  const res = await getSuperAdminTenantDetails(guardInput, id, { bucket: bindings.mediaBucket });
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
  const { bindings, guardInput } = await buildGuardInputFromRequest(request);
  const res = await updateSuperAdminTenant(guardInput, id, payload, {
    bucket: bindings.mediaBucket,
  });
  return toServiceNextResponse(res);
}
