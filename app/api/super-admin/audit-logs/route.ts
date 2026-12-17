import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { listSuperAdminAuditLogs } from "@/lib/super-admin/service";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const sp = request.nextUrl.searchParams;
  const res = await listSuperAdminAuditLogs(guardInput, {
    scope: sp.get("scope"),
    action: sp.get("action"),
    tenantId: sp.get("tenantId"),
    page: sp.get("page") ? Number(sp.get("page")) : 1,
    pageSize: sp.get("pageSize") ? Number(sp.get("pageSize")) : 20,
  });
  return toServiceNextResponse(res);
}
