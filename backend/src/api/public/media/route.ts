import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest } from "@/lib/auth/http";
import { readPublicStorefrontMediaObject } from "@/lib/media/r2";

export async function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get("key")?.trim() ?? "";
  const tenantSlug = request.nextUrl.searchParams.get("tenant")?.trim() || undefined;
  if (!key) {
    return NextResponse.json({ error: "Missing media key." }, { status: 400 });
  }

  const { guardInput, bindings } = await buildGuardInputFromRequest(request);
  if (!bindings.mediaBucket) {
    return NextResponse.json({ error: "R2 media bucket not configured." }, { status: 503 });
  }

  const res = await readPublicStorefrontMediaObject({
    db: guardInput.db,
    requestUrl: guardInput.requestUrl,
    hostHeader: guardInput.hostHeader,
    tenantSlug,
    r2Key: key,
    bucket: bindings.mediaBucket,
    hostConfig: guardInput.hostConfig,
    resolveTenantByHost: guardInput.resolveTenantByHost,
  });

  if (res.status !== 200 || !res.object) {
    return NextResponse.json(
      { error: res.error },
      { status: res.status, headers: { "cache-control": "no-store" } }
    );
  }

  const bytes = await res.object.arrayBuffer();
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "content-type": res.contentType,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
