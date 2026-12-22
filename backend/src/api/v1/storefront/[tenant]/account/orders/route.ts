import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import { listCustomerOrders } from "@/services/payments/checkout";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenant: string }> }
) {
  const { tenant } = await context.params;
  const db = await getCloudflareDb();
  const result = await listCustomerOrders(
    { db, requestUrl: request.url, headers: request.headers },
    tenant
  );
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "cache-control": "no-store" },
  });
}
