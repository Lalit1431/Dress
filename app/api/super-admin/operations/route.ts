import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { getSuperAdminOperationsSnapshot } from "@/lib/super-admin/service";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await getSuperAdminOperationsSnapshot(guardInput);
  return toServiceNextResponse(res);
}
