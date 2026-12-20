import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import {
  getSuperAdminPlatformSettings,
  updateSuperAdminPlatformSettings,
} from "@/lib/super-admin/service";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await getSuperAdminPlatformSettings(guardInput);
  return toServiceNextResponse(res);
}

export async function PUT(request: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await updateSuperAdminPlatformSettings(guardInput, payload);
  return toServiceNextResponse(res);
}
