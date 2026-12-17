import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { buildAuthDepsFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { handleSuperAdminMfaVerify } from "@/lib/auth/service";

export async function POST(request: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const { deps } = await buildAuthDepsFromRequest(request);
  const result = await handleSuperAdminMfaVerify(deps, payload);
  return toServiceNextResponse(result);
}
