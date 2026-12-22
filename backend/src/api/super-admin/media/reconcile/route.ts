import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { reconcileSuperAdminTenantStorage } from "@/lib/super-admin/service";

export async function POST(request: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { bindings, guardInput } = await buildGuardInputFromRequest(request);
  const res = await reconcileSuperAdminTenantStorage(guardInput, payload, bindings.mediaBucket);
  return toServiceNextResponse(res);
}
