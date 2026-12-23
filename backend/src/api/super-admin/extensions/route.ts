import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { listSuperAdminExtensions } from "@/extensions/admin-service";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await listSuperAdminExtensions(guardInput);
  return toServiceNextResponse(res);
}
