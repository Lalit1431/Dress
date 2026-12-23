import { and, desc, eq, inArray, like, or, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  categories,
  customFieldValues,
  mediaEntityReferences,
  orders,
  packages,
  productImages,
  products,
  tenantMediaObjects,
  tenants,
  tenantSettings,
} from "@/db/schema";
import {
  generateSecureToken,
  sha256Base64Url,
  signHmacToken,
  verifyHmacToken,
} from "@/lib/auth/crypto";
import { requirePlatformSuperAdmin, requireStoreMember, type AuthGuardInput } from "@/lib/auth/guards";
import { recordAuditLog } from "@/lib/auth/session";
import { resolveManagedSecret } from "@/lib/auth/service";
import { resolveExtensionAvailability } from "@/extensions/resolver";
import { getPackageEntitlements } from "@/db/tenant";
import type { PackageType } from "@/types/platform";
import {
  assertTenantOwnedR2Key,
  computeSha256Hex,
  inspectImageMagicBytes,
  isAllowedMimeType,
  isPrivateAgencyDocumentKey,
  MAX_MEDIA_UPLOAD_BYTES,
  type AllowedImageMimeType,
} from "@/services/media/r2";
import {
  executeAtomicD1Run,
  expireStaleMediaReservations,
  formatStorageBytesForMessage,
  getTenantResourceUsage,
} from "@/services/quotas/usage";
import {
  ALLOWED_MEDIA_MIME_TO_EXT,
  MEDIA_CATEGORY_BY_MIME,
  MEDIA_FOLDERS,
  type CanonicalMediaFolder,
  type MediaBucketId,
  type MediaLifecycleStatus,
  type MediaOwnerType,
  type MediaRetentionPolicy,
  type MediaUploaderActorType,
  type MediaVisibility,
  type SupportedMediaMimeType,
} from "@shared/media/types";
import type {
  MediaCleanupResponse,
  MediaFileDetailResponse,
  MediaFilesListResponse,
  MediaFoldersResponse,
  SuperAdminStorageListResponse,
  SuperAdminTenantStorageSummary,
} from "@shared/media/contracts";
import type { MediaEntityReferenceRecord, MediaFileRecord } from "@shared/media/types";

const FOLDER_DEF_BY_KEY = new Map(MEDIA_FOLDERS.map((f) => [f.key, f]));

export interface StorageBuckets {
  publicBucket?: R2Bucket;
  privateBucket?: R2Bucket;
}

export function normalizeLogicalFolder(folder: string): CanonicalMediaFolder {
  const clean = folder.trim().toLowerCase();
  if (clean === "hero") return "website";
  if (FOLDER_DEF_BY_KEY.has(clean as CanonicalMediaFolder)) {
    return clean as CanonicalMediaFolder;
  }
  return "library";
}

export function sanitizeDisplayFilename(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? "")
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
  return cleaned || fallback;
}

function sanitizeIdSegment(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(trimmed)) return null;
  return trimmed;
}

export function resolveBucketForFolder(
  folder: CanonicalMediaFolder,
  requestedVisibility?: MediaVisibility
): { bucketId: MediaBucketId; visibility: MediaVisibility } {
  const def = FOLDER_DEF_BY_KEY.get(folder);
  if (!def || def.bucketId === "private") {
    return { bucketId: "private", visibility: "private" };
  }
  if ((folder === "products" || folder === "library") && requestedVisibility === "private") {
    return { bucketId: "private", visibility: "private" };
  }
  return { bucketId: "public", visibility: "public" };
}

export function selectR2Bucket(
  buckets: StorageBuckets,
  bucketId: MediaBucketId
): R2Bucket | undefined {
  if (bucketId === "private") {
    return buckets.privateBucket ?? buckets.publicBucket;
  }
  return buckets.publicBucket;
}

export function buildCanonicalObjectKey(params: {
  tenantId: string;
  folder: string;
  subFolder?: string;
  ownerId?: string;
  extensionId?: string;
  colorId?: string;
  fileExtension: string;
  nowMs?: number;
}): { ok: true; r2Key: string; logicalFolder: CanonicalMediaFolder } | { ok: false; error: string } {
  const tenantId = sanitizeIdSegment(params.tenantId);
  if (!tenantId) {
    return { ok: false, error: "Invalid tenant identifier." };
  }

  const rawFolder = params.folder.trim().toLowerCase();
  const logicalFolder = normalizeLogicalFolder(rawFolder);
  if (rawFolder !== "hero" && !FOLDER_DEF_BY_KEY.has(rawFolder as CanonicalMediaFolder)) {
    return { ok: false, error: `Unsupported folder '${params.folder}'.` };
  }

  const ext = params.fileExtension.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!ext || ext.length > 8) {
    return { ok: false, error: "Invalid file extension." };
  }

  const fileId = `${params.nowMs ?? Date.now()}-${generateSecureToken(12)}`;
  const ownerId = sanitizeIdSegment(params.ownerId);
  const sub = sanitizeIdSegment(params.subFolder);
  const colorId = sanitizeIdSegment(params.colorId);
  const extId = sanitizeIdSegment(params.extensionId);

  let relativePath: string;
  switch (rawFolder) {
    case "hero":
      relativePath = `hero/${fileId}.${ext}`;
      break;
    case "branding": {
      const targetSub = sub === "favicons" ? "favicons" : "logos";
      relativePath = `branding/${targetSub}/${fileId}.${ext}`;
      break;
    }
    case "website": {
      const targetSub = sub === "gallery" || sub === "pages" ? sub : "banners";
      relativePath = `website/${targetSub}/${fileId}.${ext}`;
      break;
    }
    case "categories":
      relativePath = ownerId ? `categories/${ownerId}/${fileId}.${ext}` : `categories/${fileId}.${ext}`;
      break;
    case "products":
      if (ownerId && colorId) {
        relativePath = `products/${ownerId}/variants/${colorId}/${fileId}.${ext}`;
      } else if (ownerId && sub === "documents") {
        relativePath = `products/${ownerId}/documents/${fileId}.${ext}`;
      } else if (ownerId) {
        relativePath = `products/${ownerId}/images/${fileId}.${ext}`;
      } else {
        relativePath = `products/${fileId}.${ext}`;
      }
      break;
    case "library": {
      const targetSub = sub === "documents" ? "documents" : "images";
      relativePath = `library/${targetSub}/${fileId}.${ext}`;
      break;
    }
    case "business-documents":
      relativePath = `business-documents/${fileId}.${ext}`;
      break;
    case "customers": {
      if (!ownerId) return { ok: false, error: "Customer folder uploads require a valid customer ownerId." };
      const targetSub = sub === "profile" || sub === "documents" ? sub : "uploads";
      relativePath = `customers/${ownerId}/${targetSub}/${fileId}.${ext}`;
      break;
    }
    case "orders": {
      if (!ownerId) return { ok: false, error: "Order folder uploads require a valid order ownerId." };
      const targetSub = sub === "invoices" ? "invoices" : "attachments";
      relativePath = `orders/${ownerId}/${targetSub}/${fileId}.${ext}`;
      break;
    }
    case "extensions": {
      const resolvedExtId = extId ?? ownerId;
      if (!resolvedExtId) return { ok: false, error: "Extension uploads require an extensionId." };
      relativePath = `extensions/${resolvedExtId}/${fileId}.${ext}`;
      break;
    }
    case "imports":
    case "exports":
    case "temporary":
      relativePath = `${rawFolder}/${fileId}.${ext}`;
      break;
    default:
      return { ok: false, error: "Unsupported media folder." };
  }

  const r2Key = `tenants/${tenantId}/${relativePath}`;
  if (!assertTenantOwnedR2Key(tenantId, r2Key) || isPrivateAgencyDocumentKey(r2Key)) {
    return { ok: false, error: "Invalid generated R2 object key." };
  }
  return { ok: true, r2Key, logicalFolder };
}

export function isSupportedMediaMime(mime: string): mime is SupportedMediaMimeType {
  return Object.prototype.hasOwnProperty.call(ALLOWED_MEDIA_MIME_TO_EXT, mime);
}

export function inspectSupportedFileBytes(
  bytes: Uint8Array,
  declaredMime: SupportedMediaMimeType
): boolean {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_MEDIA_UPLOAD_BYTES) return false;
  if (isAllowedMimeType(declaredMime)) {
    return inspectImageMagicBytes(bytes, declaredMime as AllowedImageMimeType);
  }
  if (declaredMime === "application/pdf") {
    return (
      bytes.byteLength >= 5 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d
    );
  }
  if (declaredMime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
    // Must be a ZIP archive (PK\x03\x04) and must not contain VBA macro project marker
    if (
      bytes.byteLength < 30 ||
      bytes[0] !== 0x50 ||
      bytes[1] !== 0x4b ||
      bytes[2] !== 0x03 ||
      bytes[3] !== 0x04
    ) {
      return false;
    }
    const asciiScan = new TextDecoder("latin1").decode(bytes);
    if (asciiScan.includes("vbaProject.bin")) {
      return false;
    }
    return true;
  }
  if (declaredMime === "text/csv" || declaredMime === "application/csv") {
    // Reject binary / executable / HTML / SVG payloads disguised as CSV
    if (bytes.byteLength >= 2 && bytes[0] === 0x4d && bytes[1] === 0x5a) return false; // MZ/PE
    if (bytes.byteLength >= 4 && bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) return false; // ELF
    if (bytes.byteLength >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return false; // ZIP
    for (let i = 0; i < Math.min(bytes.byteLength, 4096); i++) {
      if (bytes[i] === 0x00) return false;
    }
    const head = new TextDecoder("utf-8").decode(bytes.slice(0, 512)).trim().toLowerCase();
    if (head.startsWith("<!doctype") || head.startsWith("<html") || head.startsWith("<script") || head.startsWith("<svg")) {
      return false;
    }
    return true;
  }
  return false;
}

interface CentralizedUploadGrantPayload {
  ledgerId: string;
  tenantId: string;
  bucketId: MediaBucketId;
  r2Key: string;
  contentType: SupportedMediaMimeType;
  reservedBytes: number;
  maxBytes: number;
  exp: number;
}

function toMediaFileRecord(
  row: typeof tenantMediaObjects.$inferSelect,
  tenantSlug: string | null,
  referenceCount: number
): MediaFileRecord {
  const logicalFolder = normalizeLogicalFolder(row.folder);
  const publicUrl =
    row.visibility === "public" && row.bucketId === "public"
      ? `/api/public/media?key=${encodeURIComponent(row.r2Key)}${
          tenantSlug ? `&tenant=${encodeURIComponent(tenantSlug)}` : ""
        }`
      : null;

  return {
    id: row.id,
    tenantId: row.tenantId,
    bucketId: (row.bucketId === "private" ? "private" : "public") as MediaBucketId,
    r2Key: row.r2Key,
    folder: row.folder,
    logicalFolder,
    originalFilename: row.originalFilename || row.r2Key.split("/").pop() || row.id,
    displayName: row.displayName || row.originalFilename || row.r2Key.split("/").pop() || row.id,
    contentType: row.contentType,
    fileExtension: row.fileExtension || (row.r2Key.split(".").pop() ?? ""),
    actualBytes: row.actualBytes,
    visibility: (row.visibility === "private" ? "private" : "public") as MediaVisibility,
    ownerType: (row.ownerType || "tenant") as MediaOwnerType,
    ownerId: row.ownerId ?? null,
    uploaderActorType: (row.uploaderActorType || "staff") as MediaUploaderActorType,
    uploaderId: row.uploaderId ?? null,
    status: row.status as MediaLifecycleStatus,
    retentionPolicy: (row.retentionPolicy === "temporary" ? "temporary" : "persistent") as MediaRetentionPolicy,
    checksumSha256: row.checksumSha256 ?? null,
    publicUrl,
    downloadUrl: `/api/store-admin/media/files/${encodeURIComponent(row.id)}/download`,
    referenceCount,
    expiresAt: row.expiresAt ?? null,
    uploadedAt: row.uploadedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function resolveUploadSigningSecret(explicit?: string): string {
  return resolveManagedSecret(
    explicit,
    "AUTH_MEDIA_SIGNING_KEY",
    "dev_only_media_upload_hmac_signing_key!"
  );
}

export async function issueCentralizedUploadGrant(
  guardInput: AuthGuardInput,
  params: {
    folder: string;
    subFolder?: string;
    contentType: string;
    sizeBytes: number;
    originalFilename?: string;
    displayName?: string;
    visibility?: MediaVisibility;
    ownerType?: MediaOwnerType;
    ownerId?: string;
    extensionId?: string;
    colorId?: string;
    retentionPolicy?: MediaRetentionPolicy;
    buckets: StorageBuckets;
    signingSecret?: string;
    nowMs?: number;
  }
) {
  const rawFolder = (params.folder ?? "").trim().toLowerCase();
  const logicalFolder = normalizeLogicalFolder(rawFolder);
  const folderDef = FOLDER_DEF_BY_KEY.get(logicalFolder);
  if (!folderDef || (rawFolder !== "hero" && !FOLDER_DEF_BY_KEY.has(rawFolder as CanonicalMediaFolder))) {
    return { status: 400, body: { error: "Invalid media folder.", code: "INVALID_FOLDER" } };
  }

  const member = await requireStoreMember(guardInput, folderDef.requiredWritePermission as never);
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  if (logicalFolder === "extensions") {
    const extId = sanitizeIdSegment(params.extensionId ?? params.ownerId);
    if (!extId) {
      return { status: 400, body: { error: "Extension identifier is required.", code: "EXTENSION_REQUIRED" } };
    }
    const extAvailability = await resolveExtensionAvailability(
      guardInput.db,
      {
        tenantId: member.tenant.id,
        tenantStatus: member.tenant.status,
        packageId: member.tenant.packageId,
        userPermissions: member.permissions,
      },
      extId
    );
    if (!extAvailability || !extAvailability.effectiveEnabled) {
      return {
        status: 403,
        body: {
          error: "Extension is not assigned or enabled for this store.",
          code: extAvailability?.reasonCode ?? "EXTENSION_NOT_AVAILABLE",
        },
      };
    }
  }

  const contentType = (params.contentType ?? "").trim().toLowerCase();
  if (!isSupportedMediaMime(contentType)) {
    return {
      status: 400,
      body: { error: "Unsupported file format. Allowed: JPEG, PNG, WebP, AVIF, ICO, PDF, CSV, XLSX." },
    };
  }

  const mimeCategory = MEDIA_CATEGORY_BY_MIME[contentType];
  if (!folderDef.allowedCategories.includes(mimeCategory)) {
    return {
      status: 400,
      body: {
        error: `Files of type '${mimeCategory}' are not permitted in folder '${folderDef.label}'.`,
        code: "FOLDER_FILE_TYPE_MISMATCH",
      },
    };
  }

  const sizeBytes = Number(params.sizeBytes);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_MEDIA_UPLOAD_BYTES) {
    return {
      status: 400,
      body: { error: `File size must be between 1 byte and ${MAX_MEDIA_UPLOAD_BYTES} bytes.` },
    };
  }
  const cleanSizeBytes = Math.round(sizeBytes);

  const ext = ALLOWED_MEDIA_MIME_TO_EXT[contentType];
  const { bucketId, visibility } = resolveBucketForFolder(logicalFolder, params.visibility);
  const keyResult = buildCanonicalObjectKey({
    tenantId: member.tenant.id,
    folder: rawFolder,
    subFolder: params.subFolder,
    ownerId: params.ownerId,
    extensionId: params.extensionId,
    colorId: params.colorId,
    fileExtension: ext,
    nowMs: params.nowMs,
  });
  if (!keyResult.ok) {
    return { status: 400, body: { error: keyResult.error, code: "INVALID_OBJECT_KEY" } };
  }

  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(nowMs + 10 * 60 * 1000).toISOString();

  await expireStaleMediaReservations(guardInput.db, member.tenant.id, nowIso);

  const usage = await getTenantResourceUsage({
    db: guardInput.db,
    tenantId: member.tenant.id,
    bucket: params.buckets.publicBucket,
    privateBucket: params.buckets.privateBucket,
    nowIso,
  });
  if (usage.storage.effectiveUsedBytes + cleanSizeBytes > usage.storage.limitBytes) {
    return {
      status: 403,
      body: {
        error: `Storage limit reached for your ${usage.packageName} plan (${formatStorageBytesForMessage(
          usage.storage.effectiveUsedBytes
        )} of ${formatStorageBytesForMessage(usage.storage.limitBytes)} used).`,
        code: "QUOTA_STORAGE_EXCEEDED",
        usage,
      },
    };
  }

  const ledgerId = `med_${generateSecureToken(12)}`;
  const rawTokenNonce = generateSecureToken(16);
  const grantPayload: CentralizedUploadGrantPayload = {
    ledgerId,
    tenantId: member.tenant.id,
    bucketId,
    r2Key: keyResult.r2Key,
    contentType,
    reservedBytes: cleanSizeBytes,
    maxBytes: MAX_MEDIA_UPLOAD_BYTES,
    exp: Math.floor((nowMs + 10 * 60 * 1000) / 1000),
  };

  const secret = resolveUploadSigningSecret(params.signingSecret);
  const uploadToken = await signHmacToken(JSON.stringify({ ...grantPayload, nonce: rawTokenNonce }), secret);
  const grantTokenHash = await sha256Base64Url(uploadToken);

  const safeOrig = sanitizeDisplayFilename(params.originalFilename, `${ledgerId}.${ext}`);
  const safeDisplay = sanitizeDisplayFilename(params.displayName ?? params.originalFilename, safeOrig);
  const retentionPolicy: MediaRetentionPolicy =
    params.retentionPolicy === "temporary" ||
    logicalFolder === "temporary" ||
    logicalFolder === "imports" ||
    logicalFolder === "exports"
      ? "temporary"
      : "persistent";

  const inserted = await executeAtomicD1Run(
    guardInput.db,
    `INSERT INTO tenant_media_objects (
      id, tenant_id, r2_key, folder, bucket_id, original_filename, display_name,
      content_type, file_extension, reserved_bytes, actual_bytes, visibility,
      owner_type, owner_id, uploader_actor_type, uploader_id, retention_policy,
      status, grant_token_hash, expires_at, created_at, updated_at
    )
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'staff', ?, ?, 'pending_upload', ?, ?, ?, ?
    WHERE (
      COALESCE((SELECT SUM(actual_bytes) FROM tenant_media_objects WHERE tenant_id = ? AND status IN ('active', 'deleting', 'finalizing')), 0)
      + COALESCE((SELECT SUM(reserved_bytes) FROM tenant_media_objects WHERE tenant_id = ? AND ((status = 'pending_upload' AND expires_at > ?) OR (status = 'finalizing' AND actual_bytes = 0))), 0)
      + ?
    ) <= (
      SELECT p.storage_limit_mb * 1024 * 1024
      FROM tenants t
      INNER JOIN packages p ON p.id = t.package_id
      WHERE t.id = ?
    )`,
    [
      ledgerId,
      member.tenant.id,
      keyResult.r2Key,
      logicalFolder,
      bucketId,
      safeOrig,
      safeDisplay,
      contentType,
      ext,
      cleanSizeBytes,
      visibility,
      params.ownerType ?? "tenant",
      sanitizeIdSegment(params.ownerId) ?? null,
      member.user.id,
      retentionPolicy,
      grantTokenHash,
      expiresAtIso,
      nowIso,
      nowIso,
      member.tenant.id,
      member.tenant.id,
      nowIso,
      cleanSizeBytes,
      member.tenant.id,
    ]
  );

  if (inserted === 0) {
    return {
      status: 403,
      body: {
        error: "Storage quota reached while reserving upload bytes.",
        code: "QUOTA_STORAGE_EXCEEDED",
      },
    };
  }

  return {
    status: 200,
    body: {
      ok: true,
      ledgerId,
      r2Key: keyResult.r2Key,
      bucketId,
      visibility,
      uploadToken,
      uploadUrl: `/api/store-admin/media/upload?token=${encodeURIComponent(uploadToken)}`,
      publicUrl:
        visibility === "public"
          ? `/api/public/media?key=${encodeURIComponent(keyResult.r2Key)}`
          : null,
      expiresInSeconds: 600,
      maxBytes: MAX_MEDIA_UPLOAD_BYTES,
    },
  };
}

export async function finalizeCentralizedUpload(
  guardInput: AuthGuardInput,
  params: {
    uploadToken: string | null;
    declaredContentType: string | null;
    bytes: Uint8Array;
    buckets: StorageBuckets;
    signingSecret?: string;
    nowMs?: number;
  }
) {
  const token = params.uploadToken?.trim() ?? "";
  if (!token) {
    return { status: 400, body: { error: "Missing upload token." } };
  }

  const secret = resolveUploadSigningSecret(params.signingSecret);
  const verifiedRaw = await verifyHmacToken(token, secret);
  if (!verifiedRaw) {
    return { status: 403, body: { error: "Invalid or expired upload grant." } };
  }
  let grant: CentralizedUploadGrantPayload;
  try {
    grant = JSON.parse(verifiedRaw) as CentralizedUploadGrantPayload;
  } catch {
    return { status: 403, body: { error: "Invalid upload grant payload." } };
  }
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  if (grant.exp * 1000 < nowMs) {
    return { status: 403, body: { error: "Upload grant has expired." } };
  }

  const member = await requireStoreMember(guardInput, "store:products:read");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  if (member.tenant.id !== grant.tenantId) {
    return { status: 403, body: { error: "Cross-tenant upload grant rejected." } };
  }

  if (params.bytes.byteLength === 0 || params.bytes.byteLength > MAX_MEDIA_UPLOAD_BYTES) {
    return { status: 400, body: { error: "Uploaded file size is out of allowed bounds." } };
  }

  const declared = (params.declaredContentType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (declared && declared !== grant.contentType) {
    return { status: 400, body: { error: "Uploaded Content-Type does not match signed upload grant." } };
  }

  if (!inspectSupportedFileBytes(params.bytes, grant.contentType)) {
    return {
      status: 400,
      body: { error: "File content failed server-side signature validation." },
    };
  }

  const targetBucket = selectR2Bucket(params.buckets, grant.bucketId);
  if (!targetBucket) {
    return { status: 503, body: { error: "Target R2 bucket binding is not configured." } };
  }

  const tokenHash = await sha256Base64Url(token);
  const claimed = await executeAtomicD1Run(
    guardInput.db,
    `UPDATE tenant_media_objects
     SET status = 'finalizing', updated_at = ?
     WHERE id = ? AND tenant_id = ? AND grant_token_hash = ? AND status = 'pending_upload' AND expires_at > ?`,
    [nowIso, grant.ledgerId, grant.tenantId, tokenHash, nowIso]
  );

  if (claimed === 0) {
    return { status: 409, body: { error: "Upload grant already used, expired, or invalid." } };
  }

  const actualBytes = params.bytes.byteLength;
  const maxAllowedActual = Math.min(MAX_MEDIA_UPLOAD_BYTES, grant.reservedBytes);
  if (actualBytes > maxAllowedActual) {
    await executeAtomicD1Run(
      guardInput.db,
      `UPDATE tenant_media_objects SET status = 'failed', updated_at = ? WHERE id = ? AND tenant_id = ?`,
      [nowIso, grant.ledgerId, grant.tenantId]
    );
    return {
      status: 403,
      body: {
        error: "Uploaded file exceeds reserved quota bytes.",
        code: "QUOTA_STORAGE_EXCEEDED",
      },
    };
  }

  const checksum = await computeSha256Hex(params.bytes);
  try {
    await targetBucket.put(grant.r2Key, params.bytes, {
      httpMetadata: { contentType: grant.contentType },
      customMetadata: {
        tenantId: grant.tenantId,
        bucketId: grant.bucketId,
        sha256: checksum,
      },
    });
  } catch {
    await executeAtomicD1Run(
      guardInput.db,
      `UPDATE tenant_media_objects SET status = 'failed', updated_at = ? WHERE id = ? AND tenant_id = ?`,
      [nowIso, grant.ledgerId, grant.tenantId]
    );
    return { status: 500, body: { error: "Failed to persist uploaded file to R2 storage." } };
  }

  await executeAtomicD1Run(
    guardInput.db,
    `UPDATE tenant_media_objects
     SET status = 'active', actual_bytes = ?, checksum_sha256 = ?, uploaded_at = ?, updated_at = ?
     WHERE id = ? AND tenant_id = ?`,
    [actualBytes, checksum, nowIso, nowIso, grant.ledgerId, grant.tenantId]
  );

  const [row] = await guardInput.db
    .select()
    .from(tenantMediaObjects)
    .where(and(eq(tenantMediaObjects.id, grant.ledgerId), eq(tenantMediaObjects.tenantId, grant.tenantId)))
    .limit(1);

  const usage = await getTenantResourceUsage({
    db: guardInput.db,
    tenantId: grant.tenantId,
    bucket: params.buckets.publicBucket,
    privateBucket: params.buckets.privateBucket,
  });

  return {
    status: 200,
    body: {
      ok: true,
      file: row ? toMediaFileRecord(row, member.tenant.slug, 0) : null,
      r2Key: grant.r2Key,
      bucketId: grant.bucketId,
      actualBytes,
      checksumSha256: checksum,
      publicUrl:
        row?.visibility === "public"
          ? `/api/public/media?key=${encodeURIComponent(grant.r2Key)}`
          : null,
      usage,
    },
  };
}

export async function listStoreAdminMediaFolders(
  guardInput: AuthGuardInput,
  buckets: StorageBuckets
) {
  const member = await requireStoreMember(guardInput, "store:products:read");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const [statsRows, usage, enabledFeatures] = await Promise.all([
    guardInput.db
      .select({
        folder: tenantMediaObjects.folder,
        fileCount: sql<number>`count(*)`,
        totalBytes: sql<number>`COALESCE(SUM(${tenantMediaObjects.actualBytes}), 0)`,
      })
      .from(tenantMediaObjects)
      .where(
        and(
          eq(tenantMediaObjects.tenantId, member.tenant.id),
          eq(tenantMediaObjects.status, "active"),
          sql`${tenantMediaObjects.r2Key} NOT LIKE 'tenants/%/agency-docs/%'`
        )
      )
      .groupBy(tenantMediaObjects.folder),
    getTenantResourceUsage({
      db: guardInput.db,
      tenantId: member.tenant.id,
      bucket: buckets.publicBucket,
      privateBucket: buckets.privateBucket,
    }),
    getPackageEntitlements(guardInput.db, member.tenant.packageId as PackageType),
  ]);

  const byFolder = new Map<string, { fileCount: number; totalBytes: number }>();
  for (const row of statsRows) {
    const norm = normalizeLogicalFolder(row.folder);
    const prev = byFolder.get(norm) ?? { fileCount: 0, totalBytes: 0 };
    byFolder.set(norm, {
      fileCount: prev.fileCount + Number(row.fileCount ?? 0),
      totalBytes: prev.totalBytes + Number(row.totalBytes ?? 0),
    });
  }

  const folders = MEDIA_FOLDERS.filter((def) => {
    const canRead = member.permissions.has(def.requiredReadPermission);
    if (!canRead) return false;
    if (def.requiresFeature && !enabledFeatures.has(def.requiresFeature as never)) {
      return false;
    }
    return true;
  }).map((def) => {
    const stat = byFolder.get(def.key) ?? { fileCount: 0, totalBytes: 0 };
    return {
      ...def,
      fileCount: stat.fileCount,
      totalBytes: stat.totalBytes,
      canRead: member.permissions.has(def.requiredReadPermission),
      canWrite: member.permissions.has(def.requiredWritePermission),
    };
  });

  const payload: MediaFoldersResponse = { folders, storage: usage.storage };
  return { status: 200, body: payload };
}

export async function listStoreAdminMediaFiles(
  guardInput: AuthGuardInput,
  params: {
    folder?: string;
    q?: string;
    fileType?: string;
    visibility?: string;
    sort?: string;
    page?: number;
    pageSize?: number;
    buckets: StorageBuckets;
  }
) {
  const member = await requireStoreMember(guardInput, "store:products:read");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const permittedFolders = MEDIA_FOLDERS.filter((f) =>
    member.permissions.has(f.requiredReadPermission)
  ).map((f) => f.key);

  if (permittedFolders.length === 0) {
    return { status: 403, body: { error: "Forbidden: no media read permissions." } };
  }

  const conditions = [
    eq(tenantMediaObjects.tenantId, member.tenant.id),
    eq(tenantMediaObjects.status, "active"),
    sql`${tenantMediaObjects.r2Key} NOT LIKE 'tenants/%/agency-docs/%'`,
  ];

  const cleanFolder = params.folder?.trim().toLowerCase();
  if (cleanFolder && cleanFolder !== "all") {
    const normFolder = normalizeLogicalFolder(cleanFolder);
    const def = FOLDER_DEF_BY_KEY.get(normFolder);
    if (!def || !member.permissions.has(def.requiredReadPermission)) {
      return { status: 403, body: { error: "Forbidden: insufficient permission for requested folder." } };
    }
    if (normFolder === "website") {
      conditions.push(inArray(tenantMediaObjects.folder, ["website", "hero"]));
    } else {
      conditions.push(eq(tenantMediaObjects.folder, normFolder));
    }
  } else {
    const allowedWithLegacy = permittedFolders.includes("website")
      ? [...permittedFolders, "hero"]
      : permittedFolders;
    conditions.push(inArray(tenantMediaObjects.folder, allowedWithLegacy));
  }

  if (params.visibility === "public" || params.visibility === "private") {
    conditions.push(eq(tenantMediaObjects.visibility, params.visibility));
  }

  if (params.fileType === "image") {
    conditions.push(like(tenantMediaObjects.contentType, "image/%"));
  } else if (params.fileType === "document") {
    conditions.push(eq(tenantMediaObjects.contentType, "application/pdf"));
  } else if (params.fileType === "spreadsheet") {
    conditions.push(
      or(
        eq(tenantMediaObjects.contentType, "text/csv"),
        eq(tenantMediaObjects.contentType, "application/csv"),
        like(tenantMediaObjects.contentType, "%spreadsheetml%")
      )!
    );
  }

  const q = params.q?.trim();
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(
      or(
        like(tenantMediaObjects.displayName, pattern),
        like(tenantMediaObjects.originalFilename, pattern),
        like(tenantMediaObjects.r2Key, pattern)
      )!
    );
  }

  const page = Math.max(1, Math.round(params.page ?? 1));
  const pageSize = Math.min(60, Math.max(1, Math.round(params.pageSize ?? 24)));
  const offset = (page - 1) * pageSize;

  const whereClause = and(...conditions);
  const [totalRow, rows, usage] = await Promise.all([
    guardInput.db
      .select({ total: sql<number>`count(*)` })
      .from(tenantMediaObjects)
      .where(whereClause),
    guardInput.db
      .select()
      .from(tenantMediaObjects)
      .where(whereClause)
      .orderBy(
        params.sort === "size_desc"
          ? desc(tenantMediaObjects.actualBytes)
          : params.sort === "name_asc"
            ? tenantMediaObjects.displayName
            : desc(tenantMediaObjects.createdAt)
      )
      .limit(pageSize)
      .offset(offset),
    getTenantResourceUsage({
      db: guardInput.db,
      tenantId: member.tenant.id,
      bucket: params.buckets.publicBucket,
      privateBucket: params.buckets.privateBucket,
    }),
  ]);

  const mediaIds = rows.map((r) => r.id);
  const refCounts = new Map<string, number>();
  if (mediaIds.length > 0) {
    const refRows = await guardInput.db
      .select({
        mediaId: mediaEntityReferences.mediaId,
        c: sql<number>`count(*)`,
      })
      .from(mediaEntityReferences)
      .where(
        and(
          eq(mediaEntityReferences.tenantId, member.tenant.id),
          inArray(mediaEntityReferences.mediaId, mediaIds)
        )
      )
      .groupBy(mediaEntityReferences.mediaId);
    for (const r of refRows) {
      refCounts.set(r.mediaId, Number(r.c ?? 0));
    }
  }

  const total = Number(totalRow[0]?.total ?? 0);
  const items = rows.map((r) =>
    toMediaFileRecord(r, member.tenant.slug, refCounts.get(r.id) ?? 0)
  );

  const response: MediaFilesListResponse = {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    storage: usage.storage,
  };
  return { status: 200, body: response };
}

export async function findMediaEntityDependencies(
  db: AppDatabase,
  tenantId: string,
  mediaRow: typeof tenantMediaObjects.$inferSelect
): Promise<MediaEntityReferenceRecord[]> {
  const targetKey = mediaRow.r2Key;
  const refs: MediaEntityReferenceRecord[] = [];
  const seen = new Set<string>();
  const addRef = (id: string, entityType: string, entityId: string, context: string, createdAt: string) => {
    const dedup = `${entityType}:${entityId}:${context}`;
    if (seen.has(dedup)) return;
    seen.add(dedup);
    refs.push({ id, entityType, entityId, context, createdAt });
  };

  const [explicitRefs, prodImgs, cats, settingsRows, cfValRows] = await Promise.all([
    db
      .select()
      .from(mediaEntityReferences)
      .where(
        and(
          eq(mediaEntityReferences.tenantId, tenantId),
          eq(mediaEntityReferences.mediaId, mediaRow.id)
        )
      ),
    db
      .select({ id: productImages.id, productId: productImages.productId, url: productImages.url })
      .from(productImages)
      .where(and(eq(productImages.tenantId, tenantId), eq(productImages.r2Key, targetKey))),
    db
      .select({ id: categories.id, title: categories.title, imageUrl: categories.imageUrl, createdAt: categories.createdAt })
      .from(categories)
      .where(eq(categories.tenantId, tenantId)),
    db
      .select({
        brandJson: tenantSettings.brandJson,
        homepageJson: tenantSettings.homepageJson,
        seoJson: tenantSettings.seoJson,
        updatedAt: tenantSettings.updatedAt,
      })
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, tenantId))
      .limit(1),
    db
      .select({ id: customFieldValues.id, entityId: customFieldValues.entityId, textValue: customFieldValues.textValue, updatedAt: customFieldValues.updatedAt })
      .from(customFieldValues)
      .where(and(eq(customFieldValues.tenantId, tenantId), like(customFieldValues.textValue, `%${targetKey}%`))),
  ]);

  for (const er of explicitRefs) {
    addRef(er.id, er.entityType, er.entityId, er.context || er.entityType, er.createdAt);
  }
  for (const pi of prodImgs) {
    addRef(pi.id, "product", pi.productId, "Product Gallery Image", "");
  }
  for (const cat of cats) {
    if (cat.imageUrl.includes(targetKey)) {
      addRef(`catref_${cat.id}`, "category", cat.id, `Category: ${cat.title}`, cat.createdAt);
    }
  }
  const s = settingsRows[0];
  if (s) {
    if (s.brandJson.includes(targetKey)) {
      addRef("set_brand", "branding", tenantId, "Brand Identity (Logo / Favicon)", s.updatedAt);
    }
    if (s.homepageJson.includes(targetKey)) {
      addRef("set_home", "website", tenantId, "Homepage Banner / Content", s.updatedAt);
    }
    if (s.seoJson.includes(targetKey)) {
      addRef("set_seo", "seo", tenantId, "SEO OpenGraph Image", s.updatedAt);
    }
  }
  for (const cf of cfValRows) {
    addRef(cf.id, "custom_field", cf.entityId, "Custom Product Field", cf.updatedAt);
  }

  return refs;
}

export async function getStoreAdminMediaFileDetail(
  guardInput: AuthGuardInput,
  fileId: string
) {
  const member = await requireStoreMember(guardInput, "store:products:read");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const [row] = await guardInput.db
    .select()
    .from(tenantMediaObjects)
    .where(and(eq(tenantMediaObjects.id, fileId), eq(tenantMediaObjects.tenantId, member.tenant.id)))
    .limit(1);

  if (!row || isPrivateAgencyDocumentKey(row.r2Key)) {
    return { status: 404, body: { error: "Media file not found." } };
  }

  const def = FOLDER_DEF_BY_KEY.get(normalizeLogicalFolder(row.folder));
  if (def && !member.permissions.has(def.requiredReadPermission)) {
    return { status: 403, body: { error: "Forbidden: insufficient permission for this file." } };
  }

  const references = await findMediaEntityDependencies(guardInput.db, member.tenant.id, row);
  const payload: MediaFileDetailResponse = {
    item: toMediaFileRecord(row, member.tenant.slug, references.length),
    references,
  };
  return { status: 200, body: payload };
}

export async function updateStoreAdminMediaFile(
  guardInput: AuthGuardInput,
  fileId: string,
  patch: { displayName?: unknown; logicalFolder?: unknown }
) {
  const member = await requireStoreMember(guardInput, "store:products:read");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const [row] = await guardInput.db
    .select()
    .from(tenantMediaObjects)
    .where(and(eq(tenantMediaObjects.id, fileId), eq(tenantMediaObjects.tenantId, member.tenant.id)))
    .limit(1);

  if (!row || isPrivateAgencyDocumentKey(row.r2Key)) {
    return { status: 404, body: { error: "Media file not found." } };
  }

  const currentDef = FOLDER_DEF_BY_KEY.get(normalizeLogicalFolder(row.folder));
  if (currentDef && !member.permissions.has(currentDef.requiredWritePermission)) {
    return { status: 403, body: { error: "Forbidden: insufficient write permission." } };
  }

  const nextDisplayName =
    typeof patch.displayName === "string"
      ? sanitizeDisplayFilename(patch.displayName, row.displayName || row.originalFilename)
      : row.displayName;

  let nextFolder = row.folder;
  if (typeof patch.logicalFolder === "string" && patch.logicalFolder.trim()) {
    const requested = patch.logicalFolder.trim().toLowerCase() as CanonicalMediaFolder;
    const targetDef = FOLDER_DEF_BY_KEY.get(requested);
    if (!targetDef) {
      return { status: 400, body: { error: "Invalid logical folder." } };
    }
    if (targetDef.bucketId !== row.bucketId) {
      return {
        status: 400,
        body: { error: "Cannot reassign file across public and private storage boundaries." },
      };
    }
    if (!member.permissions.has(targetDef.requiredWritePermission)) {
      return { status: 403, body: { error: "Forbidden: insufficient permission for target folder." } };
    }
    nextFolder = requested;
  }

  const nowIso = new Date().toISOString();
  await guardInput.db
    .update(tenantMediaObjects)
    .set({
      displayName: nextDisplayName,
      folder: nextFolder,
      updatedAt: nowIso,
    })
    .where(and(eq(tenantMediaObjects.id, fileId), eq(tenantMediaObjects.tenantId, member.tenant.id)));

  const [updated] = await guardInput.db
    .select()
    .from(tenantMediaObjects)
    .where(and(eq(tenantMediaObjects.id, fileId), eq(tenantMediaObjects.tenantId, member.tenant.id)))
    .limit(1);

  return {
    status: 200,
    body: {
      ok: true,
      item: updated ? toMediaFileRecord(updated, member.tenant.slug, 0) : null,
    },
  };
}

export async function deleteMediaFileById(
  guardInput: AuthGuardInput,
  fileId: string,
  buckets: StorageBuckets
) {
  const member = await requireStoreMember(guardInput, "store:products:read");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const [row] = await guardInput.db
    .select()
    .from(tenantMediaObjects)
    .where(and(eq(tenantMediaObjects.id, fileId), eq(tenantMediaObjects.tenantId, member.tenant.id)))
    .limit(1);

  if (!row || isPrivateAgencyDocumentKey(row.r2Key)) {
    return { status: 404, body: { error: "Media file not found." } };
  }

  const def = FOLDER_DEF_BY_KEY.get(normalizeLogicalFolder(row.folder));
  if (def && !member.permissions.has(def.requiredWritePermission)) {
    return { status: 403, body: { error: "Forbidden: insufficient delete permission." } };
  }

  const references = await findMediaEntityDependencies(guardInput.db, member.tenant.id, row);
  if (references.length > 0) {
    return {
      status: 409,
      body: {
        error: `Cannot delete '${row.displayName || row.r2Key}' because it is referenced by ${references.length} record(s).`,
        code: "MEDIA_REFERENCED",
        references,
      },
    };
  }

  const targetBucket = selectR2Bucket(buckets, row.bucketId === "private" ? "private" : "public");
  if (!targetBucket) {
    return { status: 503, body: { error: "R2 storage bucket is not configured." } };
  }

  const nowIso = new Date().toISOString();
  const claimed = await executeAtomicD1Run(
    guardInput.db,
    `UPDATE tenant_media_objects SET status = 'deleting', updated_at = ?
     WHERE id = ? AND tenant_id = ? AND status = 'active'`,
    [nowIso, row.id, member.tenant.id]
  );

  if (claimed === 0) {
    return { status: 409, body: { error: "File is already being deleted or not active." } };
  }

  try {
    await targetBucket.delete(row.r2Key);
  } catch {
    await executeAtomicD1Run(
      guardInput.db,
      `UPDATE tenant_media_objects SET status = 'active', updated_at = ? WHERE id = ? AND tenant_id = ?`,
      [nowIso, row.id, member.tenant.id]
    );
    return { status: 500, body: { error: "Failed to delete file from R2 storage." } };
  }

  await guardInput.db
    .delete(tenantMediaObjects)
    .where(and(eq(tenantMediaObjects.id, row.id), eq(tenantMediaObjects.tenantId, member.tenant.id)));

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "media.file_deleted",
    targetType: "media_object",
    targetId: row.id,
    host: member.trustedHostname,
    metadata: { r2Key: row.r2Key, bucketId: row.bucketId },
  });

  const usage = await getTenantResourceUsage({
    db: guardInput.db,
    tenantId: member.tenant.id,
    bucket: buckets.publicBucket,
    privateBucket: buckets.privateBucket,
  });

  return { status: 200, body: { ok: true, deletedId: row.id, usage } };
}

export async function downloadTenantMediaFileById(
  guardInput: AuthGuardInput,
  fileId: string,
  buckets: StorageBuckets,
  inlineRequested: boolean
) {
  const member = await requireStoreMember(guardInput, "store:products:read");
  if (!member.ok) {
    return { status: member.status, error: member.message, object: null };
  }

  const [row] = await guardInput.db
    .select()
    .from(tenantMediaObjects)
    .where(and(eq(tenantMediaObjects.id, fileId), eq(tenantMediaObjects.tenantId, member.tenant.id)))
    .limit(1);

  if (!row || row.status !== "active" || isPrivateAgencyDocumentKey(row.r2Key)) {
    return { status: 404 as const, error: "File not found.", object: null };
  }

  const def = FOLDER_DEF_BY_KEY.get(normalizeLogicalFolder(row.folder));
  if (def && !member.permissions.has(def.requiredReadPermission)) {
    return { status: 403 as const, error: "Forbidden.", object: null };
  }

  const targetBucket = selectR2Bucket(buckets, row.bucketId === "private" ? "private" : "public");
  if (!targetBucket) {
    return { status: 503 as const, error: "Storage bucket not configured.", object: null };
  }

  const obj = await targetBucket.get(row.r2Key);
  if (!obj) {
    return { status: 404 as const, error: "File object not found in storage.", object: null };
  }

  const isSafeInlineImage =
    inlineRequested && row.contentType.startsWith("image/") && row.visibility === "public";
  const safeFilename = sanitizeDisplayFilename(row.originalFilename || row.displayName, `${row.id}.${row.fileExtension || "bin"}`);
  const disposition = isSafeInlineImage
    ? `inline; filename="${safeFilename}"`
    : `attachment; filename="${safeFilename}"`;

  return {
    status: 200 as const,
    error: null,
    object: obj,
    contentType: row.contentType,
    contentDisposition: disposition,
  };
}

export async function cleanupTemporaryMediaFiles(
  guardInput: AuthGuardInput,
  params: { dryRun?: boolean; olderThanHours?: number; buckets: StorageBuckets }
) {
  const member = await requireStoreMember(guardInput, "store:products:write");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const dryRun = params.dryRun !== false;
  const olderThanHours = Math.max(1, Math.min(720, Math.round(params.olderThanHours ?? 24)));
  const cutoffIso = new Date(Date.now() - olderThanHours * 3600 * 1000).toISOString();

  const expiredReservationsCleaned = dryRun
    ? 0
    : await expireStaleMediaReservations(guardInput.db, member.tenant.id);

  const candidates = await guardInput.db
    .select()
    .from(tenantMediaObjects)
    .where(
      and(
        eq(tenantMediaObjects.tenantId, member.tenant.id),
        eq(tenantMediaObjects.status, "active"),
        eq(tenantMediaObjects.retentionPolicy, "temporary"),
        inArray(tenantMediaObjects.folder, ["temporary", "imports", "exports"]),
        sql`${tenantMediaObjects.createdAt} < ${cutoffIso}`
      )
    )
    .limit(100);

  let deletedCount = 0;
  let reclaimedBytes = 0;
  const candidateKeys: string[] = [];

  for (const row of candidates) {
    const refs = await findMediaEntityDependencies(guardInput.db, member.tenant.id, row);
    if (refs.length > 0) continue;
    candidateKeys.push(row.r2Key);
    if (!dryRun) {
      const bucket = selectR2Bucket(params.buckets, row.bucketId === "private" ? "private" : "public");
      if (bucket) {
        await bucket.delete(row.r2Key);
        await guardInput.db
          .delete(tenantMediaObjects)
          .where(and(eq(tenantMediaObjects.id, row.id), eq(tenantMediaObjects.tenantId, member.tenant.id)));
        deletedCount += 1;
        reclaimedBytes += row.actualBytes;
      }
    } else {
      reclaimedBytes += row.actualBytes;
    }
  }

  const payload: MediaCleanupResponse = {
    dryRun,
    expiredReservationsCleaned,
    temporaryFilesFound: candidateKeys.length,
    temporaryFilesDeleted: deletedCount,
    reclaimedBytes,
    candidateKeys,
  };
  return { status: 200, body: payload };
}

export async function listSuperAdminStorageOverview(
  guardInput: AuthGuardInput,
  params: { q?: string; page?: number; pageSize?: number; buckets: StorageBuckets }
) {
  const sa = await requirePlatformSuperAdmin(guardInput);
  if (!sa.ok) {
    return { status: sa.status, body: { error: sa.message, code: sa.code } };
  }

  const nowIso = new Date().toISOString();
  const q = params.q?.trim().toLowerCase() ?? "";
  const page = Math.max(1, Math.round(params.page ?? 1));
  const pageSize = Math.min(50, Math.max(1, Math.round(params.pageSize ?? 20)));

  const tenantRows = await guardInput.db
    .select({
      id: tenants.id,
      slug: tenants.slug,
      businessName: tenants.businessName,
      packageId: tenants.packageId,
      packageName: packages.name,
      storageLimitMb: packages.storageLimitMb,
      status: tenants.status,
    })
    .from(tenants)
    .innerJoin(packages, eq(tenants.packageId, packages.id));

  const filteredTenants = q
    ? tenantRows.filter(
        (t) =>
          t.slug.toLowerCase().includes(q) ||
          t.businessName.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q)
      )
    : tenantRows;

  const mediaAgg = await guardInput.db
    .select({
      tenantId: tenantMediaObjects.tenantId,
      fileCount: sql<number>`COALESCE(SUM(CASE WHEN ${tenantMediaObjects.status} = 'active' THEN 1 ELSE 0 END), 0)`,
      publicBytes: sql<number>`COALESCE(SUM(CASE WHEN ${tenantMediaObjects.status} IN ('active', 'deleting', 'finalizing') AND ${tenantMediaObjects.bucketId} = 'public' THEN ${tenantMediaObjects.actualBytes} ELSE 0 END), 0)`,
      privateBytes: sql<number>`COALESCE(SUM(CASE WHEN ${tenantMediaObjects.status} IN ('active', 'deleting', 'finalizing') AND ${tenantMediaObjects.bucketId} = 'private' THEN ${tenantMediaObjects.actualBytes} ELSE 0 END), 0)`,
      usedBytes: sql<number>`COALESCE(SUM(CASE WHEN ${tenantMediaObjects.status} IN ('active', 'deleting', 'finalizing') THEN ${tenantMediaObjects.actualBytes} ELSE 0 END), 0)`,
      reservedBytes: sql<number>`COALESCE(SUM(CASE WHEN (${tenantMediaObjects.status} = 'pending_upload' AND ${tenantMediaObjects.expiresAt} > ${nowIso}) OR (${tenantMediaObjects.status} = 'finalizing' AND ${tenantMediaObjects.actualBytes} = 0) THEN ${tenantMediaObjects.reservedBytes} ELSE 0 END), 0)`,
      pendingUploads: sql<number>`COALESCE(SUM(CASE WHEN ${tenantMediaObjects.status} IN ('pending_upload', 'finalizing') THEN 1 ELSE 0 END), 0)`,
    })
    .from(tenantMediaObjects)
    .groupBy(tenantMediaObjects.tenantId);

  const aggMap = new Map(mediaAgg.map((r) => [r.tenantId, r]));

  const summaries: SuperAdminTenantStorageSummary[] = filteredTenants.map((t) => {
    const m = aggMap.get(t.id);
    const usedBytes = Number(m?.usedBytes ?? 0);
    const reservedBytes = Number(m?.reservedBytes ?? 0);
    const limitMb = Number(t.storageLimitMb ?? 500);
    const limitBytes = limitMb * 1024 * 1024;
    const effective = usedBytes + reservedBytes;
    const pct = limitBytes > 0 ? Math.min(999, Math.round((effective / limitBytes) * 100)) : 0;
    const overQuota = effective > limitBytes;
    const limitReached = effective >= limitBytes;
    const nearLimit = !limitReached && limitBytes > 0 && effective / limitBytes >= 0.8;

    return {
      tenantId: t.id,
      slug: t.slug,
      businessName: t.businessName,
      packageId: t.packageId,
      packageName: t.packageName,
      status: t.status,
      fileCount: Number(m?.fileCount ?? 0),
      publicBytes: Number(m?.publicBytes ?? 0),
      privateBytes: Number(m?.privateBytes ?? 0),
      usedBytes,
      reservedBytes,
      limitBytes,
      limitMb,
      availableBytes: Math.max(0, limitBytes - effective),
      percentage: pct,
      nearLimit,
      limitReached,
      overQuota,
      pendingUploads: Number(m?.pendingUploads ?? 0),
      orphanObjectCount: 0,
      reconciliationStatus: "complete",
    };
  });

  const totals = summaries.reduce(
    (acc, s) => {
      acc.totalTenants += 1;
      acc.totalFiles += s.fileCount;
      acc.totalUsedBytes += s.usedBytes;
      acc.totalPublicBytes += s.publicBytes;
      acc.totalPrivateBytes += s.privateBytes;
      acc.totalReservedBytes += s.reservedBytes;
      if (s.nearLimit) acc.tenantsNearLimit += 1;
      if (s.overQuota) acc.tenantsOverQuota += 1;
      acc.totalPendingUploads += s.pendingUploads;
      return acc;
    },
    {
      totalTenants: 0,
      totalFiles: 0,
      totalUsedBytes: 0,
      totalPublicBytes: 0,
      totalPrivateBytes: 0,
      totalReservedBytes: 0,
      tenantsNearLimit: 0,
      tenantsOverQuota: 0,
      totalPendingUploads: 0,
    }
  );

  const paged = summaries.slice((page - 1) * pageSize, page * pageSize);
  const response: SuperAdminStorageListResponse = {
    totals,
    items: paged,
    total: summaries.length,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(summaries.length / pageSize)),
  };
  return { status: 200, body: response };
}

export async function listCustomerOwnFiles(params: {
  db: AppDatabase;
  tenantId: string;
  tenantSlug: string;
  customerId: string;
  uploadEnabled: boolean;
  enabledPurpose: string | null;
}) {
  const customerOrderRows = await params.db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.tenantId, params.tenantId), eq(orders.customerId, params.customerId)));
  const orderIds = customerOrderRows.map((o) => o.id);

  const ownerFilter =
    orderIds.length > 0
      ? or(
          and(eq(tenantMediaObjects.ownerType, "customer"), eq(tenantMediaObjects.ownerId, params.customerId)),
          and(eq(tenantMediaObjects.ownerType, "order"), inArray(tenantMediaObjects.ownerId, orderIds))
        )
      : and(eq(tenantMediaObjects.ownerType, "customer"), eq(tenantMediaObjects.ownerId, params.customerId));

  const rows = await params.db
    .select()
    .from(tenantMediaObjects)
    .where(
      and(
        eq(tenantMediaObjects.tenantId, params.tenantId),
        eq(tenantMediaObjects.status, "active"),
        eq(tenantMediaObjects.bucketId, "private"),
        ownerFilter
      )
    )
    .orderBy(desc(tenantMediaObjects.createdAt))
    .limit(50);

  return {
    items: rows.map((r) => ({
      ...toMediaFileRecord(r, params.tenantSlug, 1),
      downloadUrl: `/api/v1/storefront/${encodeURIComponent(params.tenantSlug)}/account/files/${encodeURIComponent(
        r.id
      )}/download`,
    })),
    uploadEnabled: params.uploadEnabled,
    enabledPurpose: params.enabledPurpose,
  };
}

export async function downloadCustomerOwnFile(params: {
  db: AppDatabase;
  tenantId: string;
  customerId: string;
  fileId: string;
  buckets: StorageBuckets;
}) {
  const [row] = await params.db
    .select()
    .from(tenantMediaObjects)
    .where(
      and(
        eq(tenantMediaObjects.id, params.fileId),
        eq(tenantMediaObjects.tenantId, params.tenantId),
        eq(tenantMediaObjects.status, "active")
      )
    )
    .limit(1);

  if (!row || isPrivateAgencyDocumentKey(row.r2Key)) {
    return { status: 404 as const, error: "File not found.", object: null };
  }

  let authorized = row.ownerType === "customer" && row.ownerId === params.customerId;
  if (!authorized && row.ownerType === "order" && row.ownerId) {
    const [orderRow] = await params.db
      .select({ id: orders.id })
      .from(orders)
      .where(
        and(
          eq(orders.id, row.ownerId),
          eq(orders.tenantId, params.tenantId),
          eq(orders.customerId, params.customerId)
        )
      )
      .limit(1);
    authorized = Boolean(orderRow);
  }

  if (!authorized) {
    return { status: 403 as const, error: "Forbidden: you do not own this file.", object: null };
  }

  const bucket = selectR2Bucket(params.buckets, row.bucketId === "private" ? "private" : "public");
  if (!bucket) {
    return { status: 503 as const, error: "Storage bucket not configured.", object: null };
  }

  const obj = await bucket.get(row.r2Key);
  if (!obj) {
    return { status: 404 as const, error: "File object not found in storage.", object: null };
  }

  const safeFilename = sanitizeDisplayFilename(row.originalFilename || row.displayName, `${row.id}.${row.fileExtension || "bin"}`);
  return {
    status: 200 as const,
    error: null,
    object: obj,
    contentType: row.contentType,
    contentDisposition: `attachment; filename="${safeFilename}"`,
  };
}
