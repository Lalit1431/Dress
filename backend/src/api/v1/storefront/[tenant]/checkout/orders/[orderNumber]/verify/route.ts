import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import { verifyCheckoutPayment } from "@/services/payments/checkout";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenant: string; orderNumber: string }> }
) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { tenant, orderNumber } = await context.params;
  const db = await getCloudflareDb();
  const result = await verifyCheckoutPayment(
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
