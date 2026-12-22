import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { getAdminSalesSummary } from "@/services/payments/admin-orders";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const result = await getAdminSalesSummary(guardInput);
  return toServiceNextResponse(result);
}
