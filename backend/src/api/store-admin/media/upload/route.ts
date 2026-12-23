import { type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { finalizeCentralizedUpload } from "@/services/media/storage";

export async function PUT(request: NextRequest) {
  const { guardInput, bindings } = await buildGuardInputFromRequest(request);
  const bytes = new Uint8Array(await request.arrayBuffer());
  const token = request.nextUrl.searchParams.get("token");

  const res = await finalizeCentralizedUpload(guardInput, {
    uploadToken: token,
    declaredContentType: request.headers.get("content-type"),
    bytes,
    buckets: {
      publicBucket: bindings.mediaBucket,
      privateBucket: bindings.privateDocsBucket,
    },
    signingSecret: bindings.mediaSigningKey,
  });

  return toServiceNextResponse(res);
}
