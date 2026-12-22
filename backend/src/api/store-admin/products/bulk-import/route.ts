import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { bulkImportAdminProducts } from "@/lib/store-admin/service";

export async function POST(request: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { guardInput } = await buildGuardInputFromRequest(request);
  const result = await bulkImportAdminProducts(guardInput, payload);
  return toServiceNextResponse(result);
}
