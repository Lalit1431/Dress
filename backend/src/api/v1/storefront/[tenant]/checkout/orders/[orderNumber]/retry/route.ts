import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import { retryCheckoutPayment } from "@/services/payments/checkout";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenant: string; orderNumber: string }> }
) {
  const payload = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const { tenant, orderNumber } = await context.params;
  const db = await getCloudflareDb();
  const result = await retryCheckoutPayment(
    { db, requestUrl: request.url, headers: request.headers },
    tenant,
    orderNumber,
    payload
  );
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "cache-control": "no-store" },
  });
}
