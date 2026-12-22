import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { buildAuthDepsFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { issueSignedTenantUploadGrant } from "@/lib/media/r2";

export async function POST(request: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const { deps, bindings } = await buildAuthDepsFromRequest(request);
  const result = await issueSignedTenantUploadGrant(
    {
      db: deps.db,
      requestUrl: deps.requestUrl,
      hostHeader: deps.hostHeader,
      headers: deps.headers,
      method: "POST",
      hostConfig: deps.hostConfig,
      resolveTenantByHost: deps.resolveTenantByHost,
    },
    {
      folder: payload.folder,
      contentType: payload.contentType,
      sizeBytes: payload.sizeBytes,
      bucket: bindings.mediaBucket,
      signingSecret: bindings.mediaSigningKey,
    }
  );
  return toServiceNextResponse(result);
}
