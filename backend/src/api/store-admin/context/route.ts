import type { NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { getStoreAdminContext } from "@/lib/store-admin/service";

export async function GET(request: NextRequest) {
  const { bindings, guardInput } = await buildGuardInputFromRequest(request);
  const result = await getStoreAdminContext(guardInput, { bucket: bindings.mediaBucket });
  return toServiceNextResponse(result);
}
