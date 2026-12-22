import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import { processRazorpayWebhook } from "@/services/payments/settlement";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ endpointId: string }> }
) {
  // Read EXACT raw body text before any JSON parsing for strict HMAC verification
  const rawBody = await request.text();
  const { endpointId } = await context.params;
  const db = await getCloudflareDb();
  const result = await processRazorpayWebhook({
    db,
    endpointId,
    rawBody,
    signatureHeader: request.headers.get("x-razorpay-signature"),
    eventIdHeader: request.headers.get("x-razorpay-event-id"),
  });
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "cache-control": "no-store" },
  });
}
