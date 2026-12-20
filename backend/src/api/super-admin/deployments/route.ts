import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import {
  createSuperAdminDeploymentBatch,
  listSuperAdminDeploymentBatches,
} from "@/lib/super-admin/hybrid-lifecycle";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await listSuperAdminDeploymentBatches(guardInput);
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
  const res = await createSuperAdminDeploymentBatch(guardInput, payload);
  return toServiceNextResponse(res);
}
