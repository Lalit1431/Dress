import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { getAdminCustomization, updateAdminCustomization } from "@/lib/store-admin/service";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const result = await getAdminCustomization(guardInput);
  return toServiceNextResponse(result);
}

export async function PUT(request: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { bindings, guardInput } = await buildGuardInputFromRequest(request);
  const result = await updateAdminCustomization(guardInput, payload, {
    bucket: bindings.mediaBucket,
  });
  return toServiceNextResponse(result);
}
