import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { testStoreAdminPaymentConnection } from "@/services/payments/config";

export async function POST(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const result = await testStoreAdminPaymentConnection(guardInput);
  return toServiceNextResponse(result);
}
