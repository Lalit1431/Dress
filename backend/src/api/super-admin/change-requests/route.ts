import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import {
  createSuperAdminChangeRequest,
  listSuperAdminChangeRequests,
} from "@/lib/super-admin/hybrid-lifecycle";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await listSuperAdminChangeRequests(guardInput, {
    tenantId: sp.get("tenantId"),
    status: sp.get("status"),
    classification: sp.get("classification"),
    priority: sp.get("priority"),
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
  const res = await createSuperAdminChangeRequest(guardInput, payload);
  return toServiceNextResponse(res);
}
