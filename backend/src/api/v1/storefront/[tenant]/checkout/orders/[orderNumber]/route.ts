import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import { getAuthorizedOrderDetail } from "@/services/payments/checkout";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenant: string; orderNumber: string }> }
) {
  const { tenant, orderNumber } = await context.params;
  const url = new URL(request.url);
  const guestToken = url.searchParams.get("token");
  const db = await getCloudflareDb();
  const result = await getAuthorizedOrderDetail(
    { db, requestUrl: request.url, headers: request.headers },
    tenant,
    orderNumber,
    guestToken
  );
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "cache-control": "no-store" },
  });
}
