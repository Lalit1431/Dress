import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { getCloudflareDb } from "@/db";
import { tenantMediaObjects } from "@/db/schema";
import { getWorkerRuntimeBindings } from "@/lib/auth/http";
import { sha256Base64Url, verifyHmacToken } from "@/lib/auth/crypto";
import { resolveManagedSecret } from "@/lib/auth/service";
import {
  resolveActiveTenantForCustomerAuth,
  resolveAuthenticatedCustomerSession,
} from "@/services/storefront/customer-auth";
import { computeSha256Hex, MAX_MEDIA_UPLOAD_BYTES } from "@/services/media/r2";
import {
  inspectSupportedFileBytes,
  selectR2Bucket,
} from "@/services/media/storage";
import { executeAtomicD1Run } from "@/services/quotas/usage";
import type { SupportedMediaMimeType } from "@shared/media/types";

interface CustomerUploadGrant {
  ledgerId: string;
  tenantId: string;
  customerId: string;
  bucketId: "private";
  r2Key: string;
  contentType: SupportedMediaMimeType;
  reservedBytes: number;
  exp: number;
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ tenant: string }> }
) {
  const { tenant: tenantSlug } = await context.params;
  const token = request.nextUrl.searchParams.get("token")?.trim() ?? "";
  if (!token) {
    return NextResponse.json({ error: "Missing upload token." }, { status: 400 });
  }

  const db = await getCloudflareDb();
  const bindings = await getWorkerRuntimeBindings();
  const deps = { db, requestUrl: request.url, headers: request.headers };

  const tenantRes = await resolveActiveTenantForCustomerAuth(deps, tenantSlug);
  if (!tenantRes.ok) {
    return NextResponse.json(tenantRes.res.body, { status: tenantRes.res.status });
  }

  const auth = await resolveAuthenticatedCustomerSession(deps, tenantRes.tenant.id);
  if (!auth.ok) {
    return NextResponse.json(
      { error: "Customer authentication required.", code: "CUSTOMER_UNAUTHORIZED" },
      { status: 401 }
    );
  }

  const secret = resolveManagedSecret(
    bindings.mediaSigningKey,
    "AUTH_MEDIA_SIGNING_KEY",
    "dev_only_media_upload_hmac_signing_key!"
  );
  const verifiedRaw = await verifyHmacToken(token, secret);
  if (!verifiedRaw) {
    return NextResponse.json({ error: "Invalid or expired upload grant." }, { status: 403 });
  }
  let grant: CustomerUploadGrant;
  try {
    grant = JSON.parse(verifiedRaw) as CustomerUploadGrant;
  } catch {
    return NextResponse.json({ error: "Invalid upload grant payload." }, { status: 403 });
  }
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  if (grant.exp * 1000 < nowMs) {
    return NextResponse.json({ error: "Upload grant has expired." }, { status: 403 });
  }
  if (grant.tenantId !== tenantRes.tenant.id || grant.customerId !== auth.customer.id) {
    return NextResponse.json({ error: "Cross-customer or cross-tenant upload rejected." }, { status: 403 });
  }

  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > Math.min(MAX_MEDIA_UPLOAD_BYTES, grant.reservedBytes)) {
    return NextResponse.json({ error: "Uploaded file size is out of allowed bounds." }, { status: 400 });
  }

  if (!inspectSupportedFileBytes(bytes, grant.contentType)) {
    return NextResponse.json({ error: "File content failed server-side signature validation." }, { status: 400 });
  }

  const bucket = selectR2Bucket(
    { publicBucket: bindings.mediaBucket, privateBucket: bindings.privateDocsBucket },
    "private"
  );
  if (!bucket) {
    return NextResponse.json({ error: "Private storage bucket is not configured." }, { status: 503 });
  }

  const tokenHash = await sha256Base64Url(token);
  const claimed = await executeAtomicD1Run(
    db,
    `UPDATE tenant_media_objects SET status = 'finalizing', updated_at = ?
     WHERE id = ? AND tenant_id = ? AND owner_id = ? AND grant_token_hash = ? AND status = 'pending_upload' AND expires_at > ?`,
    [nowIso, grant.ledgerId, grant.tenantId, grant.customerId, tokenHash, nowIso]
  );
  if (claimed === 0) {
    return NextResponse.json({ error: "Upload grant already used or expired." }, { status: 409 });
  }

  const checksum = await computeSha256Hex(bytes);
  await bucket.put(grant.r2Key, bytes, {
    httpMetadata: { contentType: grant.contentType },
    customMetadata: {
      tenantId: grant.tenantId,
      customerId: grant.customerId,
      bucketId: "private",
      sha256: checksum,
    },
  });

  await executeAtomicD1Run(
    db,
    `UPDATE tenant_media_objects SET status = 'active', actual_bytes = ?, checksum_sha256 = ?, uploaded_at = ?, updated_at = ?
     WHERE id = ? AND tenant_id = ?`,
    [bytes.byteLength, checksum, nowIso, nowIso, grant.ledgerId, grant.tenantId]
  );

  const [row] = await db
    .select()
    .from(tenantMediaObjects)
    .where(and(eq(tenantMediaObjects.id, grant.ledgerId), eq(tenantMediaObjects.tenantId, grant.tenantId)))
    .limit(1);

  return NextResponse.json({
    ok: true,
    id: grant.ledgerId,
    actualBytes: bytes.byteLength,
    checksumSha256: checksum,
    downloadUrl: row
      ? `/api/v1/storefront/${encodeURIComponent(
          tenantRes.tenant.slug
        )}/account/files/${encodeURIComponent(row.id)}/download`
      : null,
  });
}
