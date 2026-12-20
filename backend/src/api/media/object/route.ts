import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import {
  deleteTenantScopedMediaObject,
  readTenantScopedMediaObject,
} from "@/lib/media/r2";

export async function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get("key")?.trim() ?? "";
  if (!key) {
    return NextResponse.json({ error: "Missing media key." }, { status: 400 });
  }

  const { guardInput, bindings } = await buildGuardInputFromRequest(request);
  if (!bindings.mediaBucket) {
    return NextResponse.json({ error: "R2 media bucket not configured." }, { status: 503 });
  }

  const res = await readTenantScopedMediaObject(guardInput, {
    r2Key: key,
    bucket: bindings.mediaBucket,
  });

  if (res.status !== 200 || !res.object) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }

  const bytes = await res.object.arrayBuffer();
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "content-type": res.object.httpMetadata?.contentType ?? "application/octet-stream",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

export async function DELETE(request: NextRequest) {
  const key = request.nextUrl.searchParams.get("key")?.trim() ?? "";
  if (!key) {
    return NextResponse.json({ error: "Missing media key." }, { status: 400 });
  }

  const { guardInput, bindings } = await buildGuardInputFromRequest(request);
  if (!bindings.mediaBucket) {
    return NextResponse.json({ error: "R2 media bucket not configured." }, { status: 503 });
  }

  const result = await deleteTenantScopedMediaObject(guardInput, {
    r2Key: key,
    bucket: bindings.mediaBucket,
  });
  return toServiceNextResponse(result);
}
