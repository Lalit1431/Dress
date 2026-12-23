import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { issueCentralizedUploadGrant } from "@/services/media/storage";

export async function POST(request: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const { guardInput, bindings } = await buildGuardInputFromRequest(request);
  const res = await issueCentralizedUploadGrant(guardInput, {
    folder: typeof payload.folder === "string" ? payload.folder : "",
    subFolder: typeof payload.subFolder === "string" ? payload.subFolder : undefined,
    contentType: typeof payload.contentType === "string" ? payload.contentType : "",
    sizeBytes: Number(payload.sizeBytes ?? 0),
    originalFilename: typeof payload.originalFilename === "string" ? payload.originalFilename : undefined,
    displayName: typeof payload.displayName === "string" ? payload.displayName : undefined,
    visibility: payload.visibility === "private" || payload.visibility === "public" ? payload.visibility : undefined,
    ownerType: typeof payload.ownerType === "string" ? (payload.ownerType as never) : undefined,
    ownerId: typeof payload.ownerId === "string" ? payload.ownerId : undefined,
    extensionId: typeof payload.extensionId === "string" ? payload.extensionId : undefined,
    colorId: typeof payload.colorId === "string" ? payload.colorId : undefined,
    retentionPolicy: payload.retentionPolicy === "temporary" ? "temporary" : "persistent",
    buckets: {
      publicBucket: bindings.mediaBucket,
      privateBucket: bindings.privateDocsBucket,
    },
    signingSecret: bindings.mediaSigningKey,
  });

  return toServiceNextResponse(res);
}
