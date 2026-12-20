import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { createAdminProduct, listAdminProducts } from "@/lib/store-admin/service";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const sp = request.nextUrl.searchParams;
  const result = await listAdminProducts(guardInput, {
    q: sp.get("q"),
    categoryId: sp.get("categoryId"),
    status: sp.get("status"),
    page: sp.get("page") ? Number(sp.get("page")) : 1,
    pageSize: sp.get("pageSize") ? Number(sp.get("pageSize")) : 12,
  });
  return toServiceNextResponse(result);
}

export async function POST(request: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { guardInput } = await buildGuardInputFromRequest(request);
  const result = await createAdminProduct(guardInput, payload);
  return toServiceNextResponse(result);
}
