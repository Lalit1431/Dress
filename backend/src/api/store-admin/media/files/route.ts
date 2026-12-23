import { type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { listStoreAdminMediaFiles } from "@/services/media/storage";

export async function GET(request: NextRequest) {
  const { guardInput, bindings } = await buildGuardInputFromRequest(request);
  const sp = request.nextUrl.searchParams;
  const res = await listStoreAdminMediaFiles(guardInput, {
    folder: sp.get("folder") ?? undefined,
    q: sp.get("q") ?? undefined,
    fileType: sp.get("fileType") ?? undefined,
    visibility: sp.get("visibility") ?? undefined,
    sort: sp.get("sort") ?? undefined,
    page: sp.get("page") ? Number(sp.get("page")) : undefined,
    pageSize: sp.get("pageSize") ? Number(sp.get("pageSize")) : undefined,
    buckets: {
      publicBucket: bindings.mediaBucket,
      privateBucket: bindings.privateDocsBucket,
    },
  });
  return toServiceNextResponse(res as never);
}
