import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { listSuperAdminTemplates } from "@/lib/super-admin/hybrid-lifecycle";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await listSuperAdminTemplates(guardInput);
  return toServiceNextResponse(res);
}
