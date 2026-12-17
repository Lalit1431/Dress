import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import {
  createSuperAdminTenant,
  listSuperAdminTenants,
} from "@/lib/super-admin/service";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const sp = request.nextUrl.searchParams;
  const res = await listSuperAdminTenants(guardInput, {
    q: sp.get("q"),
    status: sp.get("status"),
    packageId: sp.get("packageId"),
  });
  return toServiceNextResponse(res);
}

export async function POST(request: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await createSuperAdminTenant(guardInput, payload);
  return toServiceNextResponse(res);
}
