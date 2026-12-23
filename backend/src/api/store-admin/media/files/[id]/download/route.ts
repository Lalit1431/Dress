import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest } from "@/lib/auth/http";
import { downloadTenantMediaFileById } from "@/services/media/storage";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const inline = request.nextUrl.searchParams.get("inline") === "1";
  const { guardInput, bindings } = await buildGuardInputFromRequest(request);
  const res = await downloadTenantMediaFileById(
    guardInput,
    id,
    {
      publicBucket: bindings.mediaBucket,
      privateBucket: bindings.privateDocsBucket,
    },
    inline
  );

  if (res.status !== 200 || !res.object) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }

  const bytes = await res.object.arrayBuffer();
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "content-type": res.contentType ?? "application/octet-stream",
      "content-disposition": res.contentDisposition ?? "attachment",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
