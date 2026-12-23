import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import {
  deleteMediaFileById,
  getStoreAdminMediaFileDetail,
  updateStoreAdminMediaFile,
} from "@/services/media/storage";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await getStoreAdminMediaFileDetail(guardInput, id);
  return toServiceNextResponse(res as never);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { guardInput } = await buildGuardInputFromRequest(request);
  const res = await updateStoreAdminMediaFile(guardInput, id, {
    displayName: payload.displayName,
    logicalFolder: payload.logicalFolder,
  });
  return toServiceNextResponse(res as never);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { guardInput, bindings } = await buildGuardInputFromRequest(request);
  const res = await deleteMediaFileById(guardInput, id, {
    publicBucket: bindings.mediaBucket,
    privateBucket: bindings.privateDocsBucket,
  });
  return toServiceNextResponse(res as never);
}
