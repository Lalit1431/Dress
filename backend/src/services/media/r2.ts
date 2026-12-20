import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { categories, productImages, products, tenants } from "@/db/schema";
import { createTenantDb } from "@/db/tenant";
import { assertActiveStorefrontSubscription } from "@/lib/storefront/public";
import { generateSecureToken, signHmacToken, verifyHmacToken } from "@/lib/auth/crypto";
import { requireStoreMember, type AuthGuardInput } from "@/lib/auth/guards";
import { recordAuditLog } from "@/lib/auth/session";
import { resolveManagedSecret } from "@/lib/auth/service";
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
  tenantId: string;
  r2Key: string;
  contentType: AllowedImageMimeType;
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

  return false;
}

export async function issueSignedTenantUploadGrant(
  guardInput: AuthGuardInput,
  params: {
    folder: unknown;
    contentType: unknown;
    sizeBytes: unknown;
    signingSecret?: string;
    nowMs?: number;
  }
) {
  const folder = typeof params.folder === "string" ? params.folder.trim() : "";
  const requiredPerm =
    folder === "branding" || folder === "hero" ? "store:settings:write" : "store:products:write";

  const member = await requireStoreMember(guardInput, requiredPerm);
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  const contentType = typeof params.contentType === "string" ? params.contentType.trim().toLowerCase() : "";
  if (!isAllowedMimeType(contentType)) {
    return {
      status: 400,
      body: { error: "Unsupported image format. Allowed: JPEG, PNG, WebP, AVIF." },
    };
  }

  const sizeBytes = typeof params.sizeBytes === "number" ? params.sizeBytes : Number(params.sizeBytes);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_MEDIA_UPLOAD_BYTES) {
    return {
      status: 400,
      body: { error: `File size must be between 1 byte and ${MAX_MEDIA_UPLOAD_BYTES} bytes.` },
    };
  }

  const nowMs = params.nowMs ?? Date.now();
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

  const grantPayload: MediaUploadGrantPayload = {
    tenantId: member.tenant.id,
    r2Key: keyResult.r2Key,
    contentType,
    maxBytes: MAX_MEDIA_UPLOAD_BYTES,
    exp: nowMs + 5 * 60 * 1000, // 5 minute signed upload window
  };

  const token = await signHmacToken(JSON.stringify(grantPayload), signingSecret);

  return {
    status: 200,
    body: {
      ok: true,
      uploadUrl: `/api/media/upload?token=${encodeURIComponent(token)}`,
      uploadToken: token,
      r2Key: keyResult.r2Key,
      expiresAt: new Date(grantPayload.exp).toISOString(),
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
  if (grant.exp <= nowMs) {
    return { status: 403, body: { error: "Signed upload token has expired." } };
  }

  const folder = grant.r2Key.split("/")[2] ?? "";
  const requiredPerm =
    folder === "branding" || folder === "hero" ? "store:settings:write" : "store:products:write";

  const member = await requireStoreMember(guardInput, requiredPerm);
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }

  // Strict cross-tenant grant rejection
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

  if (
    params.declaredContentType &&
    params.declaredContentType.split(";")[0].trim().toLowerCase() !== grant.contentType
  ) {
    return { status: 400, body: { error: "Content-Type does not match signed upload grant." } };
  }

  if (params.bytes.byteLength === 0 || params.bytes.byteLength > grant.maxBytes) {
    return { status: 400, body: { error: "File exceeds maximum allowed size." } };
  }

  if (!inspectImageMagicBytes(params.bytes, grant.contentType)) {
    return { status: 400, body: { error: "Uploaded binary content does not match declared image format." } };
  }

  await params.bucket.put(grant.r2Key, params.bytes, {
    httpMetadata: { contentType: grant.contentType },
    customMetadata: { tenantId: member.tenant.id },
  });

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
  const member = await requireStoreMember(guardInput, "store:products:read");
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
  const requiredPerm =
    folder === "branding" || folder === "hero" ? "store:settings:write" : "store:products:write";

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

  if (typeof (params.bucket as { delete?: (key: string) => Promise<void> }).delete === "function") {
    await params.bucket.delete(params.r2Key);
  }
  await member.tenantDb.deleteProductImageByR2Key(params.r2Key);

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

  if (!assertTenantOwnedR2Key(targetTenantId, params.r2Key) || isPrivateAgencyDocumentKey(params.r2Key)) {
    return { status: 403 as const, error: "Private or cross-tenant public media access denied.", object: null };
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

  const matchesMediaReference = (candidate: unknown, targetKey: string): boolean => {
    if (typeof candidate !== "string" || !candidate) return false;
    if (candidate === targetKey) return true;
    try {
      const parsed = new URL(candidate, "https://placeholder.local");
      return parsed.searchParams.get("key") === targetKey;
    } catch {
      return false;
    }
  };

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
