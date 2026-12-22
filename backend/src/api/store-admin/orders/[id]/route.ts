import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { getAdminOrderById } from "@/services/payments/admin-orders";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const result = await getAdminOrderById(guardInput, id);
  return toServiceNextResponse(result);
}
