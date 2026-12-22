import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import {
  getStoreAdminPaymentConfig,
  saveStoreAdminPaymentConfig,
} from "@/services/payments/config";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const result = await getStoreAdminPaymentConfig(guardInput);
  return toServiceNextResponse(result);
}

export async function PUT(request: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { guardInput } = await buildGuardInputFromRequest(request);
  const result = await saveStoreAdminPaymentConfig(guardInput, payload);
  return toServiceNextResponse(result);
}
