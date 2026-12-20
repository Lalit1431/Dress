import { NextResponse, type NextRequest } from "next/server";
import { getCloudflarePrivateDocsBucket } from "@/db";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import {
  listPrivateTenantDocuments,
  uploadPrivateTenantDocument,
} from "@/lib/super-admin/hybrid-lifecycle";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await listPrivateTenantDocuments(guardInput, id);
  return toServiceNextResponse(res);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data upload." }, { status: 400 });
  }

  const file = formData.get("file");
  const docKind = String(formData.get("docKind") ?? "requirement_brief").trim();
  const requirementRevisionId =
    typeof formData.get("requirementRevisionId") === "string"
      ? String(formData.get("requirementRevisionId"))
      : null;
  const changeRequestId =
    typeof formData.get("changeRequestId") === "string"
      ? String(formData.get("changeRequestId"))
      : null;

  if (
    typeof file !== "object" ||
    file === null ||
    typeof (file as File).arrayBuffer !== "function"
  ) {
    return NextResponse.json({ error: "Missing uploaded file field." }, { status: 400 });
  }
  const uploadedFile = file as File;

  let bucket: R2Bucket;
  try {
    bucket = await getCloudflarePrivateDocsBucket();
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Private R2 bucket unavailable." },
      { status: 503 }
    );
  }

  const bytes = new Uint8Array(await uploadedFile.arrayBuffer());
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await uploadPrivateTenantDocument(guardInput, id, {
    docKind,
    fileName: uploadedFile.name || "document",
    contentType: uploadedFile.type || "application/octet-stream",
    bytes,
    bucket,
    requirementRevisionId,
    changeRequestId,
  });
  return toServiceNextResponse(res);
}
