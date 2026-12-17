import { NextResponse, type NextRequest } from "next/server";
import { getCloudflarePrivateDocsBucket } from "@/db";
import { buildGuardInputFromRequest } from "@/lib/auth/http";
import { downloadPrivateTenantDocument } from "@/lib/super-admin/hybrid-lifecycle";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string; docId: string }> }
) {
  const { id, docId } = await context.params;
  let bucket: R2Bucket;
  try {
    bucket = await getCloudflarePrivateDocsBucket();
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Private R2 bucket unavailable." },
      { status: 503 }
    );
  }

  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await downloadPrivateTenantDocument(guardInput, id, docId, bucket);
  if (res.status !== 200 || !res.object || !res.doc) {
    return NextResponse.json({ error: res.error ?? "Document access denied." }, { status: res.status });
  }

  const body = await res.object.arrayBuffer();
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": res.doc.mimeType,
      "Content-Disposition": `attachment; filename="${res.doc.fileName}"`,
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
