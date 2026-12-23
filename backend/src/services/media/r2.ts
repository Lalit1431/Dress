import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { categories, productImages, products, tenantMediaObjects, tenants } from "@/db/schema";
import { createTenantDb } from "@/db/tenant";
import { assertActiveStorefrontSubscription } from "@/lib/storefront/public";
import {
  generateSecureToken,
  sha256Base64Url,
  signHmacToken,
  verifyHmacToken,
} from "@/lib/auth/crypto";
import { requireStoreMember, type AuthGuardInput } from "@/lib/auth/guards";
import { recordAuditLog } from "@/lib/auth/session";

type TenantPermission =
  | "store:products:read"
  | "store:products:write"
  | "store:categories:read"
  | "store:categories:write"
  | "store:settings:read"
  | "store:settings:write";
import { resolveManagedSecret } from "@/lib/auth/service";
import {
  checkTenantStorageAccountingCompleteness,
  executeAtomicD1Run,
  expireStaleMediaReservations,
  formatStorageBytesForMessage,
  getTenantReferencedMediaKeys,
  getTenantResourceUsage,
} from "@/services/quotas/usage";
import {
  classifyHostAndRoute,
  type TenantHostResolver,
  type TrustedHostConfig,
} from "@/lib/routing/host-classifier";

export const MAX_MEDIA_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIME_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
} as const;

export type AllowedImageMimeType = keyof typeof ALLOWED_IMAGE_MIME_TYPES;
export type MediaFolder = "products" | "categories" | "branding" | "hero";

export const PRIVATE_DOC_MIME_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "application/pdf": "pdf",
} as const;
export type PrivateDocMimeType = keyof typeof PRIVATE_DOC_MIME_TYPES;
export type PrivateDocKind =
  | "requirement_brief"
  | "design_reference"
  | "screenshot"
  | "approval_proof"
  | "cr_attachment";

const ALLOWED_PRIVATE_DOC_KINDS = new Set<PrivateDocKind>([
  "requirement_brief",
  "design_reference",
  "screenshot",
  "approval_proof",
  "cr_attachment",
]);

const ALLOWED_FOLDERS = new Set<MediaFolder>(["products", "categories", "branding", "hero"]);

function getRequiredMediaPermission(folder: string, mode: "read" | "write"): TenantPermission {
  if (folder === "branding" || folder === "hero") {
    return mode === "read" ? "store:settings:read" : "store:settings:write";
  }
  if (folder === "categories") {
    return mode === "read" ? "store:categories:read" : "store:categories:write";
  }
  return mode === "read" ? "store:products:read" : "store:products:write";
}

function matchesMediaReference(candidate: unknown, targetKey: string): boolean {
  if (typeof candidate !== "string" || !candidate) return false;
  if (candidate === targetKey) return true;
  try {
    const parsed = new URL(candidate, "https://placeholder.local");
    return parsed.searchParams.get("key") === targetKey;
  } catch {
    return false;
  }
}

export function isAllowedPrivateDocMimeType(mime: string): mime is PrivateDocMimeType {
  return Object.prototype.hasOwnProperty.call(PRIVATE_DOC_MIME_TYPES, mime);
}

/**
 * Private agency documents live under `tenants/{tenantId}/agency-docs/...` and must NEVER
 * be readable or deletable via Store Admin media APIs or public storefront media routes.
 */
export function isPrivateAgencyDocumentKey(r2Key: string): boolean {
  const parts = r2Key.split("/");
  return parts[0] === "tenants" && parts[2] === "agency-docs";
}

const PRIVATE_TENANT_KEY_PREFIXES = new Set([
  "agency-docs",
  "business-documents",
  "customers",
  "orders",
  "extensions",
  "imports",
  "exports",
  "temporary",
]);

export function isPrivateTenantMediaKey(r2Key: string): boolean {
  const parts = r2Key.split("/");
  return parts[0] === "tenants" && PRIVATE_TENANT_KEY_PREFIXES.has(parts[2] ?? "");
}

export function buildPrivateAgencyDocumentKey(params: {
  tenantId: string;
  docKind: string;
  mimeType: PrivateDocMimeType;
  nowMs?: number;
}): { ok: true; r2Key: string } | { ok: false; error: string } {
  if (!ALLOWED_PRIVATE_DOC_KINDS.has(params.docKind as PrivateDocKind)) {
    return { ok: false, error: "Invalid private document classification." };
  }
  const ext = PRIVATE_DOC_MIME_TYPES[params.mimeType];
  const timestamp = params.nowMs ?? Date.now();
  const r2Key = `tenants/${params.tenantId}/agency-docs/${params.docKind}/${timestamp}-${generateSecureToken(12)}.${ext}`;
  if (!assertTenantOwnedR2Key(params.tenantId, r2Key) || !isPrivateAgencyDocumentKey(r2Key)) {
    return { ok: false, error: "Invalid generated private document key." };
  }
  return { ok: true, r2Key };
}

export function inspectPrivateDocumentMagicBytes(
  bytes: Uint8Array,
  declaredMime: PrivateDocMimeType
): boolean {
  if (declaredMime === "application/pdf") {
    return (
      bytes.byteLength >= 5 &&
      bytes[0] === 0x25 && // %
      bytes[1] === 0x50 && // P
      bytes[2] === 0x44 && // D
      bytes[3] === 0x46 && // F
      bytes[4] === 0x2d    // -
    );
  }
  return inspectImageMagicBytes(bytes, declaredMime);
}

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const normalized = new Uint8Array(bytes.byteLength);
  normalized.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", normalized.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface MediaUploadGrantPayload {
  ledgerId: string;
  tenantId: string;
  r2Key: string;
  contentType: AllowedImageMimeType;
  reservedBytes: number;
  maxBytes: number;
  exp: number;
}

export function isAllowedMimeType(mime: string): mime is AllowedImageMimeType {
  return Object.prototype.hasOwnProperty.call(ALLOWED_IMAGE_MIME_TYPES, mime);
}

/**
 * Validates that an R2 key strictly lives inside `tenants/{tenantId}/...`
 * with zero traversal (`..`), null bytes, or double slashes.
 */
export function assertTenantOwnedR2Key(tenantId: string, r2Key: string): boolean {
  if (!tenantId || !r2Key) return false;
  if (r2Key.includes("..") || r2Key.includes("\\") || /[\x00-\x1f\x7f]/.test(r2Key)) {
    return false;
  }
  const expectedPrefix = `tenants/${tenantId}/`;
  if (!r2Key.startsWith(expectedPrefix)) return false;
  const remainder = r2Key.slice(expectedPrefix.length);
  return Boolean(remainder) && !remainder.startsWith("/") && !remainder.includes("//");
}

export function buildTenantMediaKey(params: {
  tenantId: string;
  folder: string;
  mimeType: AllowedImageMimeType;
  nowMs?: number;
}): { ok: true; r2Key: string } | { ok: false; error: string } {
  if (!ALLOWED_FOLDERS.has(params.folder as MediaFolder)) {
    return { ok: false, error: "Invalid media folder." };
  }
  const ext = ALLOWED_IMAGE_MIME_TYPES[params.mimeType];
  const timestamp = params.nowMs ?? Date.now();
  const key = `tenants/${params.tenantId}/${params.folder}/${timestamp}-${generateSecureToken(12)}.${ext}`;
  if (!assertTenantOwnedR2Key(params.tenantId, key)) {
    return { ok: false, error: "Invalid generated key." };
  }
  return { ok: true, r2Key: key };
}

/**
 * Inspects file header magic bytes to reject spoofed non-image payloads (e.g. HTML/JS disguised as PNG).
 */
export function inspectImageMagicBytes(
  bytes: Uint8Array,
  declaredMime: AllowedImageMimeType
): boolean {
  if (bytes.byteLength < 12) return false;

  if (declaredMime === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (declaredMime === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  if (declaredMime === "image/webp") {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }

  if (declaredMime === "image/avif") {
    const ftyp =
      bytes[4] === 0x66 &&
      bytes[5] === 0x74 &&
      bytes[6] === 0x79 &&
      bytes[7] === 0x70;
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    return ftyp && (brand === "avif" || brand === "avis" || brand === "mif1");
  }

  if (declaredMime === "image/x-icon" || declaredMime === "image/vnd.microsoft.icon") {
    const imageCount = bytes[4] | (bytes[5] << 8);
    return (
      bytes[0] === 0x00 &&
      bytes[1] === 0x00 &&
      bytes[2] === 0x01 &&
      bytes[3] === 0x00 &&
      imageCount >= 1
    );
  }

  return false;
}

export async function issueSignedTenantUploadGrant(
  guardInput: AuthGuardInput,
  params: {
    folder: unknown;
    contentType: unknown;
    sizeBytes: unknown;
    bucket?: R2Bucket;
    signingSecret?: string;
    nowMs?: number;
  }
) {
  const folder = typeof params.folder === "string" ? params.folder.trim() : "";
  const requiredPerm = getRequiredMediaPermission(folder, "write");

  const member = await requireStoreMember(guardInput, requiredPerm);
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const contentType = typeof params.contentType === "string" ? params.contentType.trim().toLowerCase() : "";
  if (!isAllowedMimeType(contentType)) {
    return {
      status: 400,
      body: { error: "Unsupported image format. Allowed: JPEG, PNG, WebP, AVIF, ICO." },
    };
  }

  const sizeBytes = typeof params.sizeBytes === "number" ? params.sizeBytes : Number(params.sizeBytes);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_MEDIA_UPLOAD_BYTES) {
    return {
      status: 400,
      body: { error: `File size must be between 1 byte and ${MAX_MEDIA_UPLOAD_BYTES} bytes.` },
    };
  }
  const cleanSizeBytes = Math.round(sizeBytes);

  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // Expire untouched pending reservations and recover abandoned finalizing uploads older than 10 min
  await expireStaleMediaReservations(guardInput.db, member.tenant.id, nowIso, params.bucket);

  const completeness = await checkTenantStorageAccountingCompleteness({
    db: guardInput.db,
    tenantId: member.tenant.id,
    bucket: params.bucket,
  });
  if (!completeness.complete) {
    return {
      status: 409,
      body: {
        error:
          "Existing store media accounting is incomplete. Please contact WebBharari support to reconcile media storage before uploading new files.",
        code: "STORAGE_ACCOUNTING_INCOMPLETE",
        unaccountedCount: completeness.unaccountedKeys.length,
      },
    };
  }

  const keyResult = buildTenantMediaKey({
    tenantId: member.tenant.id,
    folder,
    mimeType: contentType,
    nowMs,
  });
  if (!keyResult.ok) {
    return { status: 400, body: { error: keyResult.error } };
  }

  const signingSecret = resolveManagedSecret(
    params.signingSecret,
    "AUTH_MEDIA_SIGNING_KEY",
    "dev_only_media_upload_hmac_signing_key!"
  );

  const ledgerId = `med_${generateSecureToken(10)}`;
  const expMs = nowMs + 5 * 60 * 1000;
  const expiresAtIso = new Date(expMs).toISOString();

  const grantPayload: MediaUploadGrantPayload = {
    ledgerId,
    tenantId: member.tenant.id,
    r2Key: keyResult.r2Key,
    contentType,
    reservedBytes: cleanSizeBytes,
    maxBytes: cleanSizeBytes,
    exp: expMs,
  };

  const token = await signHmacToken(JSON.stringify(grantPayload), signingSecret);
  const grantTokenHash = await sha256Base64Url(token);

  // Atomically reserve storage quota inside SQLite/D1 against authoritative packages.storage_limit_mb
  const reservedChanges = await executeAtomicD1Run(
    guardInput.db,
    `INSERT INTO tenant_media_objects (
      id, tenant_id, r2_key, folder, content_type,
      reserved_bytes, actual_bytes, status, grant_token_hash, expires_at, created_at, updated_at
    )
    SELECT ?, ?, ?, ?, ?, ?, 0, 'pending_upload', ?, ?, ?, ?
    WHERE (
      SELECT COALESCE(SUM(
        CASE
          WHEN status IN ('active', 'deleting') THEN actual_bytes
          WHEN status = 'finalizing' THEN CASE WHEN actual_bytes > 0 THEN actual_bytes ELSE reserved_bytes END
          WHEN status = 'pending_upload' AND expires_at > ? THEN reserved_bytes
          ELSE 0
        END
      ), 0)
      FROM tenant_media_objects
      WHERE tenant_id = ?
    ) + ? <= (
      SELECT COALESCE(p.storage_limit_mb, 500) * 1048576
      FROM tenants t
      INNER JOIN packages p ON t.package_id = p.id
      WHERE t.id = ?
    )`,
    [
      ledgerId,
      member.tenant.id,
      keyResult.r2Key,
      folder,
      contentType,
      cleanSizeBytes,
      grantTokenHash,
      expiresAtIso,
      nowIso,
      nowIso,
      nowIso,
      member.tenant.id,
      cleanSizeBytes,
      member.tenant.id,
    ]
  );

  if (reservedChanges === 0) {
    const usage = await getTenantResourceUsage({
      db: guardInput.db,
      tenantId: member.tenant.id,
      nowIso,
    });
    return {
      status: 403,
      body: {
        error: `Storage quota reached (${formatStorageBytesForMessage(usage.storage.effectiveUsedBytes)} of ${formatStorageBytesForMessage(usage.storage.limitBytes)} used, ${formatStorageBytesForMessage(usage.storage.remainingBytes)} remaining). Delete unused media or upgrade your plan.`,
        code: "STORAGE_QUOTA_EXCEEDED",
        usage: usage.storage,
        requestedBytes: cleanSizeBytes,
      },
    };
  }

  return {
    status: 200,
    body: {
      ok: true,
      uploadUrl: `/api/media/upload?token=${encodeURIComponent(token)}`,
      uploadToken: token,
      r2Key: keyResult.r2Key,
      reservedBytes: cleanSizeBytes,
      expiresAt: expiresAtIso,
    },
  };
}

export async function verifyAndStoreTenantMediaUpload(
  guardInput: AuthGuardInput,
  params: {
    uploadToken: string | null | undefined;
    declaredContentType?: string | null;
    bytes: Uint8Array;
    bucket: R2Bucket;
    signingSecret?: string;
    nowMs?: number;
  }
) {
  const token = params.uploadToken?.trim();
  if (!token) {
    return { status: 400, body: { error: "Missing upload token." } };
  }

  const signingSecret = resolveManagedSecret(
    params.signingSecret,
    "AUTH_MEDIA_SIGNING_KEY",
    "dev_only_media_upload_hmac_signing_key!"
  );

  const verifiedRaw = await verifyHmacToken(token, signingSecret);
  if (!verifiedRaw) {
    return { status: 403, body: { error: "Invalid or tampered upload signature." } };
  }

  let grant: MediaUploadGrantPayload;
  try {
    grant = JSON.parse(verifiedRaw) as MediaUploadGrantPayload;
  } catch {
    return { status: 400, body: { error: "Malformed upload grant." } };
  }

  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const folder = grant.r2Key.split("/")[2] ?? "";
  const requiredPerm = getRequiredMediaPermission(folder, "write");

  const member = await requireStoreMember(guardInput, requiredPerm);
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  // Strict cross-tenant grant rejection BEFORE ledger claim
  if (grant.tenantId !== member.tenant.id || !assertTenantOwnedR2Key(member.tenant.id, grant.r2Key)) {
    await recordAuditLog(guardInput.db, {
      actorUserId: member.user.id,
      tenantId: member.tenant.id,
      scope: "tenant",
      action: "media.cross_tenant_upload_blocked",
      targetType: "r2_object",
      targetId: grant.r2Key,
      host: member.trustedHostname,
    });
    return { status: 403, body: { error: "Cross-tenant media write forbidden." } };
  }

  const grantTokenHash = await sha256Base64Url(token);

  if (grant.exp <= nowMs) {
    // Only release reservation if still untouched pending_upload
    if (grant.ledgerId) {
      await executeAtomicD1Run(
        guardInput.db,
        `UPDATE tenant_media_objects
         SET status = 'expired', reserved_bytes = 0, updated_at = ?
         WHERE id = ? AND tenant_id = ? AND status = 'pending_upload' AND expires_at <= ?`,
        [nowIso, grant.ledgerId, member.tenant.id, nowIso]
      );
    }
    return { status: 403, body: { error: "Signed upload token has expired.", code: "UPLOAD_GRANT_EXPIRED" } };
  }

  if (!grant.ledgerId) {
    return { status: 403, body: { error: "Legacy upload grant without reservation ledger is no longer accepted." } };
  }

  // Atomically claim the pending reservation -> 'finalizing' (prevents concurrent/duplicate replay and protects from expiry sweeper while R2 put runs)
  const claimed = await executeAtomicD1Run(
    guardInput.db,
    `UPDATE tenant_media_objects
     SET status = 'finalizing', updated_at = ?
     WHERE id = ? AND tenant_id = ? AND status = 'pending_upload' AND expires_at > ? AND grant_token_hash = ?`,
    [nowIso, grant.ledgerId, member.tenant.id, nowIso, grantTokenHash]
  );

  if (claimed === 0) {
    const existingRow = (
      await guardInput.db
        .select({ status: tenantMediaObjects.status, expiresAt: tenantMediaObjects.expiresAt })
        .from(tenantMediaObjects)
        .where(
          and(
            eq(tenantMediaObjects.id, grant.ledgerId),
            eq(tenantMediaObjects.tenantId, member.tenant.id)
          )
        )
        .limit(1)
    )[0];

    if (!existingRow) {
      return { status: 403, body: { error: "Upload reservation not found.", code: "UPLOAD_GRANT_INVALID" } };
    }
    if (existingRow.status === "active" || existingRow.status === "finalizing") {
      return {
        status: 409,
        body: {
          error: "Upload grant has already been used or is currently finalizing.",
          code: "UPLOAD_GRANT_REPLAYED",
        },
      };
    }
    if (existingRow.status === "expired" || (existingRow.expiresAt && existingRow.expiresAt <= nowIso)) {
      return {
        status: 403,
        body: { error: "Signed upload token has expired.", code: "UPLOAD_GRANT_EXPIRED" },
      };
    }
    return { status: 403, body: { error: "Upload grant is no longer valid.", code: "UPLOAD_GRANT_INVALID" } };
  }

  // Validate payload size strictly against reservedBytes
  const reservedLimit = Math.min(grant.reservedBytes ?? grant.maxBytes, MAX_MEDIA_UPLOAD_BYTES);
  if (params.bytes.byteLength === 0 || params.bytes.byteLength > reservedLimit) {
    await executeAtomicD1Run(
      guardInput.db,
      `UPDATE tenant_media_objects
       SET status = 'failed', reserved_bytes = 0, updated_at = ?
       WHERE id = ? AND tenant_id = ? AND status = 'finalizing'`,
      [nowIso, grant.ledgerId, member.tenant.id]
    );
    return {
      status: 400,
      body: {
        error:
          params.bytes.byteLength === 0
            ? "Uploaded file cannot be empty."
            : `Uploaded size (${params.bytes.byteLength} bytes) exceeds reserved grant (${reservedLimit} bytes).`,
        code: "UPLOAD_SIZE_MISMATCH",
      },
    };
  }

  if (
    params.declaredContentType &&
    params.declaredContentType.split(";")[0].trim().toLowerCase() !== grant.contentType
  ) {
    await executeAtomicD1Run(
      guardInput.db,
      `UPDATE tenant_media_objects
       SET status = 'pending_upload', updated_at = ?
       WHERE id = ? AND tenant_id = ? AND status = 'finalizing' AND expires_at > ?`,
      [nowIso, grant.ledgerId, member.tenant.id, nowIso]
    );
    return { status: 400, body: { error: "Content-Type does not match signed upload grant." } };
  }

  if (!inspectImageMagicBytes(params.bytes, grant.contentType)) {
    // Restore pending_upload so legitimate same-grant retry with valid image bytes remains possible until expiry
    await executeAtomicD1Run(
      guardInput.db,
      `UPDATE tenant_media_objects
       SET status = 'pending_upload', updated_at = ?
       WHERE id = ? AND tenant_id = ? AND status = 'finalizing' AND expires_at > ?`,
      [nowIso, grant.ledgerId, member.tenant.id, nowIso]
    );
    return { status: 400, body: { error: "Uploaded binary content does not match declared image format." } };
  }

  // Re-verify live package storage limit immediately prior to R2 write in case tenant package was downgraded while upload grant was pending
  const downgradeQuotaOk = await executeAtomicD1Run(
    guardInput.db,
    `UPDATE tenant_media_objects
     SET updated_at = ?
     WHERE id = ? AND tenant_id = ? AND status = 'finalizing'
       AND (
         SELECT COALESCE(SUM(
           CASE
             WHEN id = ? THEN 0
             WHEN status IN ('active', 'deleting') THEN actual_bytes
             WHEN status = 'finalizing' THEN CASE WHEN actual_bytes > 0 THEN actual_bytes ELSE reserved_bytes END
             WHEN status = 'pending_upload' AND expires_at > ? THEN reserved_bytes
             ELSE 0
           END
         ), 0)
         FROM tenant_media_objects
         WHERE tenant_id = ?
       ) + ? <= (
         SELECT COALESCE(p.storage_limit_mb, 500) * 1048576
         FROM tenants t
         INNER JOIN packages p ON t.package_id = p.id
         WHERE t.id = ?
       )`,
    [
      nowIso,
      grant.ledgerId,
      member.tenant.id,
      grant.ledgerId,
      nowIso,
      member.tenant.id,
      params.bytes.byteLength,
      member.tenant.id,
    ]
  );

  if (downgradeQuotaOk === 0) {
    await executeAtomicD1Run(
      guardInput.db,
      `UPDATE tenant_media_objects
       SET status = 'failed', reserved_bytes = 0, updated_at = ?
       WHERE id = ? AND tenant_id = ? AND status = 'finalizing'`,
      [nowIso, grant.ledgerId, member.tenant.id]
    );
    const usage = await getTenantResourceUsage({
      db: guardInput.db,
      tenantId: member.tenant.id,
      nowIso,
    });
    return {
      status: 403,
      body: {
        error: `Upload exceeds your current plan's storage limit (${formatStorageBytesForMessage(usage.storage.limitBytes)}). Delete unused media or upgrade your plan.`,
        code: "STORAGE_QUOTA_EXCEEDED",
        usage: usage.storage,
      },
    };
  }

  // Write bytes to R2 while ledger row is held in 'finalizing'
  try {
    await params.bucket.put(grant.r2Key, params.bytes, {
      httpMetadata: { contentType: grant.contentType },
      customMetadata: { tenantId: member.tenant.id },
    });
  } catch {
    // Check if R2 write actually landed before erroring so ledger stays truthful
    let headSize: number | null = null;
    try {
      const maybeHead = (params.bucket as unknown as { head?: (k: string) => Promise<{ size?: number } | null> }).head;
      if (typeof maybeHead === "function") {
        const headObj = await maybeHead.call(params.bucket, grant.r2Key);
        if (headObj) headSize = Number(headObj.size ?? params.bytes.byteLength);
      }
    } catch {
      headSize = null;
    }

    if (headSize !== null) {
      await executeAtomicD1Run(
        guardInput.db,
        `UPDATE tenant_media_objects
         SET status = 'active', actual_bytes = ?, reserved_bytes = 0, uploaded_at = ?, updated_at = ?
         WHERE id = ? AND tenant_id = ?`,
        [headSize, nowIso, nowIso, grant.ledgerId, member.tenant.id]
      );
    } else {
      await executeAtomicD1Run(
        guardInput.db,
        `UPDATE tenant_media_objects
         SET status = 'failed', reserved_bytes = 0, updated_at = ?
         WHERE id = ? AND tenant_id = ? AND status = 'finalizing'`,
        [nowIso, grant.ledgerId, member.tenant.id]
      );
    }
    return { status: 502, body: { error: "Failed to persist media object to R2 storage." } };
  }

  // Finalize D1 ledger row to 'active' with actual uploaded bytes; compensate R2 if D1 write fails
  try {
    const finalized = await executeAtomicD1Run(
      guardInput.db,
      `UPDATE tenant_media_objects
       SET status = 'active', actual_bytes = ?, reserved_bytes = 0, uploaded_at = ?, updated_at = ?
       WHERE id = ? AND tenant_id = ? AND status = 'finalizing'`,
      [params.bytes.byteLength, nowIso, nowIso, grant.ledgerId, member.tenant.id]
    );
    if (finalized === 0) {
      throw new Error("Could not finalize media ledger row.");
    }
  } catch {
    try {
      await params.bucket.delete(grant.r2Key);
    } catch {
      // Reconciliation will clean up if both D1 and compensating R2 delete fail
    }
    await executeAtomicD1Run(
      guardInput.db,
      `UPDATE tenant_media_objects
       SET status = 'failed', reserved_bytes = 0, updated_at = ?
       WHERE id = ? AND tenant_id = ?`,
      [nowIso, grant.ledgerId, member.tenant.id]
    ).catch(() => 0);
    return { status: 500, body: { error: "Failed to finalize storage ledger after upload." } };
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "media.uploaded",
    targetType: "r2_object",
    targetId: grant.r2Key,
    host: member.trustedHostname,
    metadata: { contentType: grant.contentType, sizeBytes: params.bytes.byteLength },
  });

  return {
    status: 200,
    body: {
      ok: true,
      r2Key: grant.r2Key,
      sizeBytes: params.bytes.byteLength,
      contentType: grant.contentType,
    },
  };
}

export async function readTenantScopedMediaObject(
  guardInput: AuthGuardInput,
  params: {
    r2Key: string;
    bucket: R2Bucket;
  }
) {
  const folder = params.r2Key.split("/")[2] ?? "";
  const member = await requireStoreMember(
    guardInput,
    getRequiredMediaPermission(folder, "read")
  );
  if (!member.ok) {
    return { status: member.status, error: member.message, object: null };
  }

  if (!assertTenantOwnedR2Key(member.tenant.id, params.r2Key) || isPrivateAgencyDocumentKey(params.r2Key)) {
    await recordAuditLog(guardInput.db, {
      actorUserId: member.user.id,
      tenantId: member.tenant.id,
      scope: "tenant",
      action: "media.cross_tenant_read_blocked",
      targetType: "r2_object",
      targetId: params.r2Key,
      host: member.trustedHostname,
    });
    return { status: 403 as const, error: "Private or cross-tenant media access forbidden.", object: null };
  }

  const obj = await params.bucket.get(params.r2Key);
  if (!obj) {
    return { status: 404 as const, error: "Media object not found.", object: null };
  }

  return { status: 200 as const, error: null, object: obj };
}

/**
 * Deletes an R2 object belonging strictly to the authenticated tenant member.
 * Also cleans up matching `product_images` database references scoped to that tenant.
 */
export async function deleteTenantScopedMediaObject(
  guardInput: AuthGuardInput,
  params: {
    r2Key: string;
    bucket: R2Bucket;
  }
) {
  const folder = params.r2Key.split("/")[2] ?? "";
  const requiredPerm = getRequiredMediaPermission(folder, "write");

  const member = await requireStoreMember(guardInput, requiredPerm);
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  if (!assertTenantOwnedR2Key(member.tenant.id, params.r2Key) || isPrivateAgencyDocumentKey(params.r2Key)) {
    await recordAuditLog(guardInput.db, {
      actorUserId: member.user.id,
      tenantId: member.tenant.id,
      scope: "tenant",
      action: "media.cross_tenant_delete_blocked",
      targetType: "r2_object",
      targetId: params.r2Key,
      host: member.trustedHostname,
    });
    return {
      status: 403 as const,
      body: { error: "Private or cross-tenant media deletion forbidden." },
    };
  }

  const tenantDb = createTenantDb(guardInput.db, member.tenant.id);
  const [tenantCategories, settingsRow, matchingProductImages, allReferencedKeys] = await Promise.all([
    tenantDb.listCategories(false),
    tenantDb.getSettings(),
    guardInput.db
      .select({ id: productImages.id, productId: productImages.productId })
      .from(productImages)
      .where(
        and(
          eq(productImages.tenantId, member.tenant.id),
          eq(productImages.r2Key, params.r2Key)
        )
      ),
    getTenantReferencedMediaKeys(guardInput.db, member.tenant.id),
  ]);

  const referencedInCategories = tenantCategories.some((cat) =>
    matchesMediaReference(cat.imageUrl, params.r2Key)
  );
  const referencedInSettings = (() => {
    if (!settingsRow) return false;
    try {
      const brand = JSON.parse(settingsRow.brandJson) as Record<string, unknown>;
      const homepage = JSON.parse(settingsRow.homepageJson) as Record<string, unknown>;
      const seo = JSON.parse(settingsRow.seoJson) as Record<string, unknown>;
      return (
        matchesMediaReference(brand.logoR2Key, params.r2Key) ||
        matchesMediaReference(brand.logoUrl, params.r2Key) ||
        matchesMediaReference(brand.faviconR2Key, params.r2Key) ||
        matchesMediaReference(brand.faviconUrl, params.r2Key) ||
        matchesMediaReference(seo.ogImageUrl, params.r2Key) ||
        matchesMediaReference(homepage.heroImage, params.r2Key)
      );
    } catch {
      return false;
    }
  })();

  const isSharedProductRef =
    folder === "products" ? matchingProductImages.length > 1 : matchingProductImages.length > 0;
  const isReferencedOutsideSingleProduct =
    folder !== "products" && allReferencedKeys.has(params.r2Key);

  if (
    referencedInCategories ||
    referencedInSettings ||
    isSharedProductRef ||
    isReferencedOutsideSingleProduct
  ) {
    return {
      status: 409 as const,
      body: {
        error: "Shared or referenced media object cannot be deleted while in use.",
        code: "MEDIA_IN_USE",
      },
    };
  }

  const nowIso = new Date().toISOString();
  // Mark 'deleting' so storage quota stays reserved until R2 delete is confirmed
  await guardInput.db
    .update(tenantMediaObjects)
    .set({ status: "deleting", updatedAt: nowIso })
    .where(
      and(
        eq(tenantMediaObjects.tenantId, member.tenant.id),
        eq(tenantMediaObjects.r2Key, params.r2Key)
      )
    );

  if (typeof (params.bucket as { delete?: (key: string) => Promise<void> }).delete === "function") {
    try {
      await params.bucket.delete(params.r2Key);
    } catch {
      return {
        status: 502 as const,
        body: {
          error: "Failed to delete media object from R2 storage. Quota was not released.",
          code: "R2_DELETE_FAILED",
        },
      };
    }
  }

  // Release D1 ledger quota ONLY after confirmed R2 deletion
  await guardInput.db
    .delete(tenantMediaObjects)
    .where(
      and(
        eq(tenantMediaObjects.tenantId, member.tenant.id),
        eq(tenantMediaObjects.r2Key, params.r2Key)
      )
    );

  if (folder === "products" && matchingProductImages.length > 0) {
    await member.tenantDb.deleteProductImageByR2Key(params.r2Key);
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "media.deleted",
    targetType: "r2_object",
    targetId: params.r2Key,
    host: member.trustedHostname,
  });

  return { status: 200 as const, body: { ok: true, deletedKey: params.r2Key } };
}

/**
 * Safe public storefront image delivery scoped strictly to the verified domain's tenant.
 * Prevents serving tenant B images on tenant A's public domain and validates content type.
 */
export async function readPublicStorefrontMediaObject(params: {
  db: AppDatabase;
  requestUrl: string;
  hostHeader?: string | null;
  tenantSlug?: string;
  r2Key: string;
  bucket: R2Bucket;
  hostConfig?: TrustedHostConfig;
  resolveTenantByHost: TenantHostResolver;
}) {
  const decision = await classifyHostAndRoute({
    requestUrl: params.requestUrl,
    hostHeader: params.hostHeader,
    pathname: "/api/public/media",
    hostConfig: params.hostConfig,
    resolveTenantByHost: params.resolveTenantByHost,
  });

  let targetTenantId: string | null = null;

  if (params.tenantSlug) {
    const normalizedSlug = params.tenantSlug.trim().toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(normalizedSlug)) {
      return { status: 400 as const, error: "Invalid tenant slug.", object: null };
    }
    const tenantRows = await params.db
      .select({ id: tenants.id, status: tenants.status })
      .from(tenants)
      .where(eq(tenants.slug, normalizedSlug))
      .limit(1);
    const tenantRow = tenantRows[0];
    if (!tenantRow || tenantRow.status !== "active") {
      return { status: 404 as const, error: "Storefront not found.", object: null };
    }
    if (
      decision.hostKind === "verified_tenant" &&
      decision.tenantContext &&
      decision.tenantContext.tenantId !== tenantRow.id
    ) {
      return {
        status: 403 as const,
        error: "Conflicting verified-host and tenant mapping.",
        object: null,
      };
    }
    targetTenantId = tenantRow.id;
  } else {
    if (decision.hostKind !== "verified_tenant" || !decision.tenantContext) {
      return { status: 404 as const, error: "Storefront media unavailable on this hostname.", object: null };
    }
    targetTenantId = decision.tenantContext.tenantId;
  }

  if (!assertTenantOwnedR2Key(targetTenantId, params.r2Key) || isPrivateTenantMediaKey(params.r2Key)) {
    return { status: 403 as const, error: "Private or cross-tenant public media access denied.", object: null };
  }

  const [ledgerRow] = await params.db
    .select({ visibility: tenantMediaObjects.visibility, bucketId: tenantMediaObjects.bucketId, status: tenantMediaObjects.status })
    .from(tenantMediaObjects)
    .where(and(eq(tenantMediaObjects.tenantId, targetTenantId), eq(tenantMediaObjects.r2Key, params.r2Key)))
    .limit(1);

  if (ledgerRow && (ledgerRow.visibility === "private" || ledgerRow.bucketId === "private")) {
    return { status: 403 as const, error: "Private files cannot be served via public storefront endpoints.", object: null };
  }

  const subCheck = await assertActiveStorefrontSubscription(params.db, targetTenantId);
  if (!subCheck.ok) {
    return { status: subCheck.status, error: subCheck.error, object: null };
  }

  const tenantDb = createTenantDb(params.db, targetTenantId);
  const [activeImageRows, tenantCategories, settingsRow] = await Promise.all([
    params.db
      .select({ id: productImages.id })
      .from(productImages)
      .innerJoin(
        products,
        and(
          eq(productImages.productId, products.id),
          eq(products.tenantId, targetTenantId),
          eq(products.isActive, true)
        )
      )
      .innerJoin(
        categories,
        and(
          eq(products.categoryId, categories.id),
          eq(categories.tenantId, targetTenantId),
          eq(categories.isActive, true)
        )
      )
      .where(and(eq(productImages.tenantId, targetTenantId), eq(productImages.r2Key, params.r2Key)))
      .limit(1),
    tenantDb.listCategories(true),
    tenantDb.getSettings(),
  ]);

  const isLinkedImage = activeImageRows.length > 0;
  const isLinkedCategory = tenantCategories.some((cat) =>
    matchesMediaReference(cat.imageUrl, params.r2Key)
  );
  const isReferencedInSettings = (() => {
    if (!settingsRow) return false;
    try {
      const brand = JSON.parse(settingsRow.brandJson) as Record<string, unknown>;
      const homepage = JSON.parse(settingsRow.homepageJson) as Record<string, unknown>;
      const seo = JSON.parse(settingsRow.seoJson) as Record<string, unknown>;
      return (
        matchesMediaReference(brand.logoR2Key, params.r2Key) ||
        matchesMediaReference(brand.logoUrl, params.r2Key) ||
        matchesMediaReference(brand.faviconR2Key, params.r2Key) ||
        matchesMediaReference(brand.faviconUrl, params.r2Key) ||
        matchesMediaReference(seo.ogImageUrl, params.r2Key) ||
        matchesMediaReference(homepage.heroImage, params.r2Key)
      );
    } catch {
      return false;
    }
  })();

  if (!isLinkedImage && !isLinkedCategory && !isReferencedInSettings) {
    return { status: 404 as const, error: "Media object not published for this storefront.", object: null };
  }

  const obj = await params.bucket.get(params.r2Key);
  if (!obj) {
    return { status: 404 as const, error: "Media object not found.", object: null };
  }

  const mime = obj.httpMetadata?.contentType ?? "";
  if (!isAllowedMimeType(mime)) {
    return { status: 403 as const, error: "Unsupported public media content type.", object: null };
  }

  return { status: 200 as const, error: null, object: obj, contentType: mime };
}
