import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { reconcileAdminOrder } from "@/services/payments/admin-orders";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const result = await reconcileAdminOrder(guardInput, id);
  return toServiceNextResponse(result);
}
