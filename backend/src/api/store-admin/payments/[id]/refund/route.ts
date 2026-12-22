import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { issueAdminRefund } from "@/services/payments/admin-orders";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { id } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const result = await issueAdminRefund(guardInput, id, payload);
  return toServiceNextResponse(result);
}
