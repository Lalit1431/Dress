import { type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { listSuperAdminStorageOverview } from "@/services/media/storage";

export async function GET(request: NextRequest) {
  const { guardInput, bindings } = await buildGuardInputFromRequest(request);
  const sp = request.nextUrl.searchParams;
  const res = await listSuperAdminStorageOverview(guardInput, {
    q: sp.get("q") ?? undefined,
    page: sp.get("page") ? Number(sp.get("page")) : undefined,
    pageSize: sp.get("pageSize") ? Number(sp.get("pageSize")) : undefined,
    buckets: {
      publicBucket: bindings.mediaBucket,
      privateBucket: bindings.privateDocsBucket,
    },
  });
  return toServiceNextResponse(res as never);
}
