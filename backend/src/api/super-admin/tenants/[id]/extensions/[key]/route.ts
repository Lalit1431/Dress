import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import {
  revokeSuperAdminTenantExtension,
  upsertSuperAdminTenantExtension,
} from "@/extensions/admin-service";
import type { SuperAdminAssignExtensionPayload } from "@shared/extensions/contracts";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string; key: string }> }
) {
  let payload: SuperAdminAssignExtensionPayload;
  try {
    payload = (await request.json()) as SuperAdminAssignExtensionPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { id, key } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await upsertSuperAdminTenantExtension(guardInput, id, key, payload);
  return toServiceNextResponse(res);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; key: string }> }
) {
  const { id, key } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await revokeSuperAdminTenantExtension(guardInput, id, key);
  return toServiceNextResponse(res);
}
