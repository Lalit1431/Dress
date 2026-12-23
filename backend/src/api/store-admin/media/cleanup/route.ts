import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { cleanupTemporaryMediaFiles } from "@/services/media/storage";

export async function POST(request: NextRequest) {
  let payload: Record<string, unknown> = {};
  try {
    const text = await request.text();
    if (text.trim()) {
      payload = JSON.parse(text) as Record<string, unknown>;
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const { guardInput, bindings } = await buildGuardInputFromRequest(request);
  const res = await cleanupTemporaryMediaFiles(guardInput, {
    dryRun: payload.dryRun !== false,
    olderThanHours: typeof payload.olderThanHours === "number" ? payload.olderThanHours : undefined,
    buckets: {
      publicBucket: bindings.mediaBucket,
      privateBucket: bindings.privateDocsBucket,
    },
  });
  return toServiceNextResponse(res as never);
}
