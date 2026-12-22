import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { listAdminOrders } from "@/services/payments/admin-orders";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const url = new URL(request.url);
  const result = await listAdminOrders(guardInput, {
    search: url.searchParams.get("search") ?? "",
    paymentStatus: url.searchParams.get("paymentStatus") ?? "",
    fulfillmentStatus: url.searchParams.get("fulfillmentStatus") ?? "",
    dateFrom: url.searchParams.get("dateFrom") ?? "",
    dateTo: url.searchParams.get("dateTo") ?? "",
    page: url.searchParams.get("page") ?? "1",
    pageSize: url.searchParams.get("pageSize") ?? "20",
  });
  return toServiceNextResponse(result);
}
