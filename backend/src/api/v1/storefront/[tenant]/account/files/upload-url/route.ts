import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import { getWorkerRuntimeBindings } from "@/lib/auth/http";
import {
  resolveActiveTenantForCustomerAuth,
  resolveAuthenticatedCustomerSession,
} from "@/services/storefront/customer-auth";
import { resolveAllExtensionsForTenant } from "@/extensions/resolver";
import {
  generateSecureToken,
  sha256Base64Url,
  signHmacToken,
} from "@/lib/auth/crypto";
import { resolveManagedSecret } from "@/lib/auth/service";
import { MAX_MEDIA_UPLOAD_BYTES } from "@/services/media/r2";
import {
  buildCanonicalObjectKey,
  isSupportedMediaMime,
  sanitizeDisplayFilename,
} from "@/services/media/storage";
import {
  executeAtomicD1Run,
  expireStaleMediaReservations,
  getTenantResourceUsage,
} from "@/services/quotas/usage";
import { ALLOWED_MEDIA_MIME_TO_EXT, MEDIA_CATEGORY_BY_MIME } from "@shared/media/types";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenant: string }> }
) {
  const { tenant: tenantSlug } = await context.params;
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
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

  const exts = await resolveAllExtensionsForTenant(db, {
    tenantId: tenantRes.tenant.id,
    tenantStatus: tenantRes.tenant.status,
    packageId: tenantRes.tenant.packageId,
  });
  const uploadCapableExt = exts.find(
    (e) => e.effectiveEnabled && e.manifest.publicCapabilities.includes("customer_file_uploads")
  );
  if (!uploadCapableExt) {
    return NextResponse.json(
      {
        error: "Customer file uploads require an enabled business purpose or extension.",
        code: "CUSTOMER_UPLOADS_NOT_ENABLED",
      },
      { status: 403 }
    );
  }

  const contentType = typeof payload.contentType === "string" ? payload.contentType.trim().toLowerCase() : "";
  if (!isSupportedMediaMime(contentType) || MEDIA_CATEGORY_BY_MIME[contentType] === "spreadsheet") {
    return NextResponse.json(
      { error: "Only JPEG, PNG, WebP, or PDF files are permitted for customer uploads." },
      { status: 400 }
    );
  }

  const sizeBytes = Number(payload.sizeBytes ?? 0);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_MEDIA_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: `File size must be between 1 byte and ${MAX_MEDIA_UPLOAD_BYTES} bytes.` },
      { status: 400 }
    );
  }
  const cleanSizeBytes = Math.round(sizeBytes);
  const ext = ALLOWED_MEDIA_MIME_TO_EXT[contentType];

  // Force customer-owned private key strictly using authenticated session customer.id
  const keyRes = buildCanonicalObjectKey({
    tenantId: tenantRes.tenant.id,
    folder: "customers",
    subFolder: "uploads",
    ownerId: auth.customer.id,
    fileExtension: ext,
  });
  if (!keyRes.ok) {
    return NextResponse.json({ error: keyRes.error }, { status: 400 });
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(nowMs + 10 * 60 * 1000).toISOString();

  await expireStaleMediaReservations(db, tenantRes.tenant.id, nowIso);
  const usage = await getTenantResourceUsage({
    db,
    tenantId: tenantRes.tenant.id,
    bucket: bindings.mediaBucket,
    privateBucket: bindings.privateDocsBucket,
    nowIso,
  });
  if (usage.storage.effectiveUsedBytes + cleanSizeBytes > usage.storage.limitBytes) {
    return NextResponse.json(
      { error: "Store storage quota reached.", code: "QUOTA_STORAGE_EXCEEDED" },
      { status: 403 }
    );
  }

  const ledgerId = `med_${generateSecureToken(12)}`;
  const secret = resolveManagedSecret(
    bindings.mediaSigningKey,
    "AUTH_MEDIA_SIGNING_KEY",
    "dev_only_media_upload_hmac_signing_key!"
  );
  const uploadToken = await signHmacToken(
    JSON.stringify({
      ledgerId,
      tenantId: tenantRes.tenant.id,
      customerId: auth.customer.id,
      bucketId: "private",
      r2Key: keyRes.r2Key,
      contentType,
      reservedBytes: cleanSizeBytes,
      exp: Math.floor((nowMs + 10 * 60 * 1000) / 1000),
      nonce: generateSecureToken(16),
    }),
    secret
  );
  const tokenHash = await sha256Base64Url(uploadToken);
  const safeOrig = sanitizeDisplayFilename(
    typeof payload.originalFilename === "string" ? payload.originalFilename : undefined,
    `${ledgerId}.${ext}`
  );

  const inserted = await executeAtomicD1Run(
    db,
    `INSERT INTO tenant_media_objects (
      id, tenant_id, r2_key, folder, bucket_id, original_filename, display_name,
      content_type, file_extension, reserved_bytes, actual_bytes, visibility,
      owner_type, owner_id, uploader_actor_type, uploader_id, retention_policy,
      status, grant_token_hash, expires_at, created_at, updated_at
    ) VALUES (?, ?, ?, 'customers', 'private', ?, ?, ?, ?, ?, 0, 'private', 'customer', ?, 'customer', ?, 'persistent', 'pending_upload', ?, ?, ?, ?)`,
    [
      ledgerId,
      tenantRes.tenant.id,
      keyRes.r2Key,
      safeOrig,
      safeOrig,
      contentType,
      ext,
      cleanSizeBytes,
      auth.customer.id,
      auth.customer.id,
      tokenHash,
      expiresAtIso,
      nowIso,
      nowIso,
    ]
  );

  if (inserted === 0) {
    return NextResponse.json({ error: "Failed to reserve upload." }, { status: 403 });
  }

  return NextResponse.json({
    ok: true,
    ledgerId,
    uploadToken,
    uploadUrl: `/api/v1/storefront/${encodeURIComponent(
      tenantRes.tenant.slug
    )}/account/files/upload?token=${encodeURIComponent(uploadToken)}`,
    expiresInSeconds: 600,
  });
}
