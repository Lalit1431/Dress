import type { NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import { getPublicPaymentAvailability } from "@/services/payments/config";
import { NextResponse } from "next/server";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ tenant: string }> }
) {
  const { tenant } = await context.params;
  const db = await getCloudflareDb();
  const result = await getPublicPaymentAvailability(db, tenant);
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "cache-control": "no-store" },
  });
}
