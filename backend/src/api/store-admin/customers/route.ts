import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { listAdminCustomers } from "@/lib/store-admin/service";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const url = new URL(request.url);
  const result = await listAdminCustomers(guardInput, {
    search: url.searchParams.get("search") ?? "",
    status: url.searchParams.get("status") ?? "",
    page: url.searchParams.get("page") ?? "1",
    pageSize: url.searchParams.get("pageSize") ?? "20",
  });
  return toServiceNextResponse(result);
}
