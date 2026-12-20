import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import {
  createTenantRequirementRevision,
  listTenantRequirementRevisions,
} from "@/lib/super-admin/hybrid-lifecycle";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await listTenantRequirementRevisions(guardInput, id);
  return toServiceNextResponse(res);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await createTenantRequirementRevision(guardInput, id, payload);
  return toServiceNextResponse(res);
}
