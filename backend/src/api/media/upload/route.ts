import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { buildAuthDepsFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { verifyAndStoreTenantMediaUpload } from "@/lib/media/r2";

export async function PUT(request: NextRequest) {
  const { deps, bindings } = await buildAuthDepsFromRequest(request);
  if (!bindings.mediaBucket) {
    return NextResponse.json(
      { error: "R2 media bucket binding is not configured." },
      { status: 503 }
    );
  }

  const bytes = new Uint8Array(await request.arrayBuffer());
  const token = request.nextUrl.searchParams.get("token");

  const result = await verifyAndStoreTenantMediaUpload(
    {
      db: deps.db,
      requestUrl: deps.requestUrl,
      hostHeader: deps.hostHeader,
      headers: deps.headers,
      method: "PUT",
      hostConfig: deps.hostConfig,
      resolveTenantByHost: deps.resolveTenantByHost,
    },
    {
      uploadToken: token,
      declaredContentType: request.headers.get("content-type"),
      bytes,
      bucket: bindings.mediaBucket,
      signingSecret: bindings.mediaSigningKey,
    }
  );

  return toServiceNextResponse(result);
}
