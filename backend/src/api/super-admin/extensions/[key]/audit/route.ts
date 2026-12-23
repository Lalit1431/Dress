import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { listSuperAdminExtensionAuditLogs } from "@/extensions/admin-service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const { key } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await listSuperAdminExtensionAuditLogs(guardInput, key);
  return toServiceNextResponse(res);
}
