import { type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { listStoreAdminMediaFolders } from "@/services/media/storage";

export async function GET(request: NextRequest) {
  const { guardInput, bindings } = await buildGuardInputFromRequest(request);
  const res = await listStoreAdminMediaFolders(guardInput, {
    publicBucket: bindings.mediaBucket,
    privateBucket: bindings.privateDocsBucket,
  });
  return toServiceNextResponse(res as never);
}
