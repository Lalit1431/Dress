import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import { createCheckoutOrder } from "@/services/payments/checkout";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenant: string }> }
) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { tenant } = await context.params;
  const db = await getCloudflareDb();
  const result = await createCheckoutOrder(
    { db, requestUrl: request.url, headers: request.headers },
    tenant,
    payload
  );
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "cache-control": "no-store" },
  });
}
