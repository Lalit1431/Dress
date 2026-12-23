import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { updateSuperAdminExtensionGlobalStatus } from "@/extensions/admin-service";
import type { ExtensionLifecycleStatus } from "@shared/extensions/types";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  let payload: { globalStatus?: ExtensionLifecycleStatus };
  try {
    payload = (await request.json()) as { globalStatus?: ExtensionLifecycleStatus };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { key } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await updateSuperAdminExtensionGlobalStatus(guardInput, key, payload);
  return toServiceNextResponse(res);
}
