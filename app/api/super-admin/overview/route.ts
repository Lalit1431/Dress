import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { getSuperAdminOverview } from "@/lib/super-admin/service";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await getSuperAdminOverview(guardInput);
  return toServiceNextResponse(res);
}
