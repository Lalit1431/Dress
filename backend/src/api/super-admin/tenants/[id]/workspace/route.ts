import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { getSuperAdminClientWorkspace } from "@/lib/super-admin/hybrid-lifecycle";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await getSuperAdminClientWorkspace(guardInput, id);
  return toServiceNextResponse(res);
}
