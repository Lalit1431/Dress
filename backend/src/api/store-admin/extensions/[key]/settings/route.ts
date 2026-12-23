import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { updateStoreAdminExtensionSettings } from "@/extensions/admin-service";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  let payload: { config?: Record<string, unknown> };
  try {
    payload = (await request.json()) as { config?: Record<string, unknown> };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { key } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await updateStoreAdminExtensionSettings(guardInput, key, payload);
  return toServiceNextResponse(res);
}
