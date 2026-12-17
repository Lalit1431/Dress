import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { listSuperAdminUsers } from "@/lib/super-admin/service";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await listSuperAdminUsers(guardInput, {
    q: request.nextUrl.searchParams.get("q"),
  });
  return toServiceNextResponse(res);
}
