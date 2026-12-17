import { type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import {
  removeSuperAdminDomain,
  verifySuperAdminDomain,
} from "@/lib/super-admin/service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await verifySuperAdminDomain(guardInput, id, payload);
  return toServiceNextResponse(res);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await removeSuperAdminDomain(guardInput, id);
  return toServiceNextResponse(res);
}
