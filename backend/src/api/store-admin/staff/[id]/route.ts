import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { removeStoreStaffMember, updateStoreStaffMember } from "@/lib/store-admin/service";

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
  const result = await updateStoreStaffMember(guardInput, id, payload);
  return toServiceNextResponse(result);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const result = await removeStoreStaffMember(guardInput, id);
  return toServiceNextResponse(result);
}
