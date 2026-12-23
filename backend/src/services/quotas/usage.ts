import { and, eq, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  categories,
  memberships,
  packages,
  productImages,
  products,
  roles,
  tenantMediaObjects,
  tenants,
  tenantSettings,
} from "@/db/schema";
import { generateSecureToken } from "@/lib/auth/crypto";
import type {
  CountResourceUsageContract,
  StorageResourceUsageContract,
  TenantResourceUsageContract,
} from "@shared/contracts/api";
import type { PackageType } from "@/types/platform";

const ALLOWED_MEDIA_FOLDERS = new Set(["products", "categories", "branding", "hero"]);
const STALE_FINALIZING_TIMEOUT_MS = 10 * 60 * 1000;

export function resolveFinalizingTimeoutCutoffIso(nowIso: string): string {
  const nowMs = Date.parse(nowIso);
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  return new Date(safeMs - STALE_FINALIZING_TIMEOUT_MS).toISOString();
}

export function getRawD1Client(db: AppDatabase): D1Database {
  const client = (db as unknown as { $client?: D1Database }).$client;
  if (!client || typeof client.prepare !== "function") {
    throw new Error("Underlying D1Database client is unavailable for atomic operations.");
  }
  return client;
}

export async function executeAtomicD1Run(
  db: AppDatabase,
  query: string,
  params: unknown[]
): Promise<number> {
  const client = getRawD1Client(db);
  const res = await client
    .prepare(query)
    .bind(...params)
    .run();
  return Number((res as { meta?: { changes?: number } })?.meta?.changes ?? 0);
}

export function extractTenantOwnedR2KeyFromValue(
  candidate: unknown,
  tenantId: string
): string | null {
  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  if (!trimmed) return null;

  let extracted = "";
  if (trimmed.startsWith(`tenants/${tenantId}/`)) {
    extracted = trimmed;
  } else {
    try {
      const parsed = new URL(trimmed, "https://placeholder.local");
      const keyParam = parsed.searchParams.get("key") ?? parsed.searchParams.get("r2Key") ?? "";
      if (keyParam.startsWith(`tenants/${tenantId}/`)) {
        extracted = keyParam;
      }
    } catch {
      return null;
    }
  }

  if (!extracted) return null;
  const parts = extracted.split("/");
  if (parts.length < 4) return null;
  if (parts[0] !== "tenants" || parts[1] !== tenantId) return null;
  if (parts[2] === "agency-docs") return null;
  if (parts.some((seg) => !seg || seg === "." || seg === "..")) return null;
  return extracted;
}

function collectNestedMediaKeys(
  value: unknown,
  tenantId: string,
  out: Set<string>,
  depth = 0
): void {
  if (depth > 6 || value === null || value === undefined) return;
  if (typeof value === "string") {
    const key = extractTenantOwnedR2KeyFromValue(value, tenantId);
    if (key) out.add(key);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectNestedMediaKeys(item, tenantId, out, depth + 1);
    }
    return;
  }
  if (typeof value === "object") {
    for (const nested of Object.values(value as Record<string, unknown>)) {
      collectNestedMediaKeys(nested, tenantId, out, depth + 1);
    }
  }
}

export async function getTenantReferencedMediaKeys(
  db: AppDatabase,
  tenantId: string
): Promise<Set<string>> {
  const [imgRows, catRows, settingsRows] = await Promise.all([
    db
      .select({ r2Key: productImages.r2Key, url: productImages.url })
      .from(productImages)
      .where(eq(productImages.tenantId, tenantId)),
    db
      .select({ imageUrl: categories.imageUrl })
      .from(categories)
      .where(eq(categories.tenantId, tenantId)),
    db
      .select({
        brandJson: tenantSettings.brandJson,
        homepageJson: tenantSettings.homepageJson,
        seoJson: tenantSettings.seoJson,
      })
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, tenantId))
      .limit(1),
  ]);

  const keys = new Set<string>();
  for (const row of imgRows) {
    const k1 = extractTenantOwnedR2KeyFromValue(row.r2Key, tenantId);
    if (k1) keys.add(k1);
    const k2 = extractTenantOwnedR2KeyFromValue(row.url, tenantId);
    if (k2) keys.add(k2);
  }
  for (const row of catRows) {
    const k = extractTenantOwnedR2KeyFromValue(row.imageUrl, tenantId);
    if (k) keys.add(k);
  }
  const s = settingsRows[0];
  if (s) {
    for (const rawJson of [s.brandJson, s.homepageJson, s.seoJson]) {
      try {
        const parsed = JSON.parse(rawJson) as unknown;
        collectNestedMediaKeys(parsed, tenantId, keys);
      } catch {
        // Ignore malformed legacy settings JSON
      }
    }
  }
  return keys;
}

export interface BucketTenantListingResult {
  objects: Array<{ key: string; size: number; contentType?: string }>;
  truncated: boolean;
}

export async function listBucketObjectsForTenant(
  bucket: R2Bucket | undefined,
  tenantId: string
): Promise<BucketTenantListingResult> {
  const maybeList = (
    bucket as unknown as {
      list?: (opts: {
        prefix?: string;
        cursor?: string;
        limit?: number;
      }) => Promise<{
        objects?: Array<{ key: string; size: number; httpMetadata?: { contentType?: string } }>;
        truncated?: boolean;
        cursor?: string;
      }>;
    }
  )?.list;
  if (typeof maybeList !== "function") {
    return { objects: [], truncated: false };
  }

  const prefix = `tenants/${tenantId}/`;
  const results: Array<{ key: string; size: number; contentType?: string }> = [];
  let cursor: string | undefined;
  let truncated = false;

  for (let page = 0; page < 100; page += 1) {
    const listing = await maybeList.call(bucket, { prefix, cursor, limit: 500 });
    for (const obj of listing.objects ?? []) {
      const folder = obj.key.split("/")[2] ?? "";
      if (folder === "agency-docs") continue;
      results.push({
        key: obj.key,
        size: Number(obj.size ?? 0),
        contentType: obj.httpMetadata?.contentType,
      });
    }
    if (!listing.truncated || !listing.cursor) {
      truncated = Boolean(listing.truncated);
      break;
    }
    cursor = listing.cursor;
    if (page === 99) {
      truncated = true;
    }
  }

  return { objects: results, truncated };
}

export function bucketSupportsListing(bucket: R2Bucket | undefined): boolean {
  return typeof (bucket as unknown as { list?: unknown })?.list === "function";
}

export async function expireStaleMediaReservations(
  db: AppDatabase,
  tenantId: string,
  nowIso: string = new Date().toISOString(),
  bucket?: R2Bucket
): Promise<number> {
  // Never expire untouched recent 'finalizing' or 'active' rows; expire past-due pending_upload first.
  let changes = await executeAtomicD1Run(
    db,
    `UPDATE tenant_media_objects
     SET status = 'expired', reserved_bytes = 0, updated_at = ?
     WHERE tenant_id = ? AND status = 'pending_upload' AND expires_at IS NOT NULL AND expires_at <= ?`,
    [nowIso, tenantId, nowIso]
  );

  // Recover abandoned 'finalizing' uploads older than 10 minutes using authoritative R2 head check
  const maybeHead = (
    bucket as unknown as {
      head?: (key: string) => Promise<{ size?: number } | null>;
    }
  )?.head;
  if (typeof maybeHead === "function") {
    const staleCutoffIso = resolveFinalizingTimeoutCutoffIso(nowIso);
    const client = getRawD1Client(db);
    const staleRows = await client
      .prepare(
        `SELECT id, r2_key AS r2Key, reserved_bytes AS reservedBytes, updated_at AS updatedAt
         FROM tenant_media_objects
         WHERE tenant_id = ? AND status = 'finalizing' AND updated_at <= ?`
      )
      .bind(tenantId, staleCutoffIso)
      .all<{ id: string; r2Key: string; reservedBytes: number; updatedAt: string }>();

    for (const row of staleRows.results ?? []) {
      let headObj: { size?: number } | null = null;
      try {
        headObj = await maybeHead.call(bucket, row.r2Key);
      } catch {
        continue;
      }

      if (headObj) {
        changes += await executeAtomicD1Run(
          db,
          `UPDATE tenant_media_objects
           SET status = 'active', actual_bytes = ?, reserved_bytes = 0, uploaded_at = COALESCE(uploaded_at, ?), updated_at = ?
           WHERE id = ? AND tenant_id = ? AND status = 'finalizing' AND updated_at = ?`,
          [
            Number(headObj.size ?? row.reservedBytes ?? 0),
            nowIso,
            nowIso,
            row.id,
            tenantId,
            row.updatedAt,
          ]
        );
      } else {
        changes += await executeAtomicD1Run(
          db,
          `UPDATE tenant_media_objects
           SET status = 'expired', reserved_bytes = 0, updated_at = ?
           WHERE id = ? AND tenant_id = ? AND status = 'finalizing' AND updated_at = ?`,
          [nowIso, row.id, tenantId, row.updatedAt]
        );
      }
    }
  }

  return changes;
}

export async function checkTenantStorageAccountingCompleteness(params: {
  db: AppDatabase;
  tenantId: string;
  bucket?: R2Bucket;
  privateBucket?: R2Bucket;
}): Promise<{
  complete: boolean;
  unaccountedKeys: string[];
  truncated: boolean;
}> {
  const [ledgerRows, referencedKeys] = await Promise.all([
    params.db
      .select({
        r2Key: tenantMediaObjects.r2Key,
        status: tenantMediaObjects.status,
      })
      .from(tenantMediaObjects)
      .where(eq(tenantMediaObjects.tenantId, params.tenantId)),
    getTenantReferencedMediaKeys(params.db, params.tenantId),
  ]);

  const accountedKeys = new Set<string>();
  const pendingOrActiveKeys = new Set<string>();
  for (const row of ledgerRows) {
    if (row.status === "active" || row.status === "finalizing" || row.status === "deleting") {
      accountedKeys.add(row.r2Key);
      pendingOrActiveKeys.add(row.r2Key);
    } else if (row.status === "pending_upload") {
      pendingOrActiveKeys.add(row.r2Key);
    }
  }

  const unaccounted = new Set<string>();
  for (const refKey of referencedKeys) {
    if (!accountedKeys.has(refKey)) {
      unaccounted.add(refKey);
    }
  }

  let truncated = false;
  for (const b of [params.bucket, params.privateBucket]) {
    if (b && bucketSupportsListing(b)) {
      const listing = await listBucketObjectsForTenant(b, params.tenantId);
      if (listing.truncated) truncated = true;
      for (const obj of listing.objects) {
        if (!pendingOrActiveKeys.has(obj.key)) {
          unaccounted.add(obj.key);
        }
      }
    }
  }

  return {
    complete: !truncated && unaccounted.size === 0,
    unaccountedKeys: Array.from(unaccounted),
    truncated,
  };
}

export function computeCountMetric(used: number, limit: number | null): CountResourceUsageContract {
  const cleanUsed = Math.max(0, Math.round(used));
  const cleanLimit = limit === null || limit === undefined ? null : Math.max(0, Math.round(limit));
  const remaining = cleanLimit === null ? null : Math.max(0, cleanLimit - cleanUsed);
  const percentage =
    cleanLimit === null || cleanLimit <= 0
      ? 0
      : Math.min(999, Math.round((cleanUsed / cleanLimit) * 100));
  const overQuota = cleanLimit !== null && cleanUsed > cleanLimit;
  const limitReached = cleanLimit !== null && cleanUsed >= cleanLimit;
  const nearLimit = cleanLimit !== null && !limitReached && cleanUsed / cleanLimit >= 0.8;

  return {
    used: cleanUsed,
    limit: cleanLimit,
    remaining,
    percentage,
    nearLimit,
    limitReached,
    overQuota,
  };
}

export function computeStorageMetric(params: {
  usedBytes: number;
  reservedBytes: number;
  limitMb: number;
  accountingComplete: boolean;
  unaccountedKeysCount: number;
  publicBytes?: number;
  privateBytes?: number;
  fileCount?: number;
}): StorageResourceUsageContract {
  const usedBytes = Math.max(0, Math.round(params.usedBytes));
  const reservedBytes = Math.max(0, Math.round(params.reservedBytes));
  const effectiveUsedBytes = usedBytes + reservedBytes;
  const limitMb = Math.max(1, Math.round(params.limitMb));
  const limitBytes = limitMb * 1024 * 1024;
  const remainingBytes = Math.max(0, limitBytes - effectiveUsedBytes);
  const percentage =
    limitBytes > 0 ? Math.min(999, Math.round((effectiveUsedBytes / limitBytes) * 100)) : 0;
  const overQuota = effectiveUsedBytes > limitBytes;
  const limitReached = effectiveUsedBytes >= limitBytes;
  const nearLimit = !limitReached && limitBytes > 0 && effectiveUsedBytes / limitBytes >= 0.8;

  return {
    usedBytes,
    reservedBytes,
    effectiveUsedBytes,
    limitMb,
    limitBytes,
    remainingBytes,
    percentage,
    nearLimit,
    limitReached,
    overQuota,
    accountingComplete: params.accountingComplete,
    unaccountedKeysCount: params.unaccountedKeysCount,
    publicBytes: Math.max(0, Math.round(params.publicBytes ?? usedBytes)),
    privateBytes: Math.max(0, Math.round(params.privateBytes ?? 0)),
    fileCount: Math.max(0, Math.round(params.fileCount ?? 0)),
  };
}

export async function getTenantResourceUsage(params: {
  db: AppDatabase;
  tenantId: string;
  bucket?: R2Bucket;
  privateBucket?: R2Bucket;
  nowIso?: string;
}): Promise<TenantResourceUsageContract> {
  const nowIso = params.nowIso ?? new Date().toISOString();

  const [tenantPkgRows, prodCountRows, staffCountRows, mediaSumRows, completeness] =
    await Promise.all([
      params.db
        .select({
          packageId: tenants.packageId,
          packageName: packages.name,
          maxProducts: packages.maxProducts,
          maxStaffUsers: packages.maxStaffUsers,
          storageLimitMb: packages.storageLimitMb,
        })
        .from(tenants)
        .innerJoin(packages, eq(tenants.packageId, packages.id))
        .where(eq(tenants.id, params.tenantId))
        .limit(1),
      params.db
        .select({ total: sql<number>`count(*)` })
        .from(products)
        .where(eq(products.tenantId, params.tenantId)),
      params.db
        .select({ total: sql<number>`count(*)` })
        .from(memberships)
        .innerJoin(roles, eq(memberships.roleId, roles.id))
        .where(and(eq(memberships.tenantId, params.tenantId), eq(roles.scope, "tenant"))),
      params.db
        .select({
          usedBytes: sql<number>`COALESCE(SUM(CASE WHEN ${tenantMediaObjects.status} IN ('active', 'deleting', 'finalizing') THEN ${tenantMediaObjects.actualBytes} ELSE 0 END), 0)`,
          reservedBytes: sql<number>`COALESCE(SUM(CASE WHEN (${tenantMediaObjects.status} = 'pending_upload' AND ${tenantMediaObjects.expiresAt} > ${nowIso}) OR (${tenantMediaObjects.status} = 'finalizing' AND ${tenantMediaObjects.actualBytes} = 0) THEN ${tenantMediaObjects.reservedBytes} ELSE 0 END), 0)`,
          publicBytes: sql<number>`COALESCE(SUM(CASE WHEN ${tenantMediaObjects.status} IN ('active', 'deleting', 'finalizing') AND ${tenantMediaObjects.bucketId} = 'public' THEN ${tenantMediaObjects.actualBytes} ELSE 0 END), 0)`,
          privateBytes: sql<number>`COALESCE(SUM(CASE WHEN ${tenantMediaObjects.status} IN ('active', 'deleting', 'finalizing') AND ${tenantMediaObjects.bucketId} = 'private' THEN ${tenantMediaObjects.actualBytes} ELSE 0 END), 0)`,
          fileCount: sql<number>`COALESCE(SUM(CASE WHEN ${tenantMediaObjects.status} = 'active' THEN 1 ELSE 0 END), 0)`,
        })
        .from(tenantMediaObjects)
        .where(eq(tenantMediaObjects.tenantId, params.tenantId)),
      checkTenantStorageAccountingCompleteness({
        db: params.db,
        tenantId: params.tenantId,
        bucket: params.bucket,
        privateBucket: params.privateBucket,
      }),
    ]);

  const tp = tenantPkgRows[0];
  if (!tp) {
    throw new Error(`Tenant '${params.tenantId}' or its package record could not be loaded.`);
  }

  const productsMetric = computeCountMetric(Number(prodCountRows[0]?.total ?? 0), tp.maxProducts);
  const staffMetric = computeCountMetric(Number(staffCountRows[0]?.total ?? 0), tp.maxStaffUsers);
  const storageMetric = computeStorageMetric({
    usedBytes: Number(mediaSumRows[0]?.usedBytes ?? 0),
    reservedBytes: Number(mediaSumRows[0]?.reservedBytes ?? 0),
    limitMb: Number(tp.storageLimitMb ?? 500),
    accountingComplete: completeness.complete,
    unaccountedKeysCount: completeness.unaccountedKeys.length,
    publicBytes: Number(mediaSumRows[0]?.publicBytes ?? 0),
    privateBytes: Number(mediaSumRows[0]?.privateBytes ?? 0),
    fileCount: Number(mediaSumRows[0]?.fileCount ?? 0),
  });

  const anyOverQuota = productsMetric.overQuota || staffMetric.overQuota || storageMetric.overQuota;
  const anyLimitReached =
    productsMetric.limitReached || staffMetric.limitReached || storageMetric.limitReached;
  const anyNearLimit = productsMetric.nearLimit || staffMetric.nearLimit || storageMetric.nearLimit;

  return {
    packageId: tp.packageId as PackageType,
    packageName: tp.packageName,
    products: productsMetric,
    staff: staffMetric,
    storage: storageMetric,
    anyOverQuota,
    anyLimitReached,
    anyNearLimit,
  };
}

function inferContentTypeFromKey(key: string, explicitType?: string): string {
  if (explicitType && explicitType.trim()) return explicitType.trim().toLowerCase();
  const ext = key.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "avif") return "image/avif";
  if (ext === "ico") return "image/x-icon";
  return "application/octet-stream";
}

function inferFolderFromKey(key: string): string {
  const seg = key.split("/")[2] ?? "products";
  return ALLOWED_MEDIA_FOLDERS.has(seg) ? seg : "products";
}

export interface StorageReconciliationReport {
  tenantId: string;
  dryRun: boolean;
  truncated?: boolean;
  preserveExistingR2?: boolean;
  r2ObjectCount: number;
  backfilledKeys: string[];
  updatedSizeKeys: string[];
  expiredReservationsCleaned: string[];
  deletedOrphanedR2Keys: string[];
  clearedStaleLedgerKeys: string[];
  missingR2KeysForDbRefs: string[];
  beforeUsage: TenantResourceUsageContract;
  afterUsage: TenantResourceUsageContract;
}

/**
 * Safely reconciles and backfills existing tenant R2 media objects into `tenant_media_objects`.
 * Strictly scoped to a single tenant, ignores `agency-docs/`, never deletes still-referenced R2 keys,
 * and supports `dryRun: true` with zero D1 or R2 writes.
 */
export async function reconcileTenantStorage(params: {
  db: AppDatabase;
  bucket: R2Bucket;
  tenantId: string;
  dryRun?: boolean;
  preserveExistingR2?: boolean;
  nowIso?: string;
}): Promise<StorageReconciliationReport> {
  const dryRun = Boolean(params.dryRun);
  const preserveExistingR2 = Boolean(params.preserveExistingR2);
  const nowIso = params.nowIso ?? new Date().toISOString();
  const staleFinalizingCutoffIso = resolveFinalizingTimeoutCutoffIso(nowIso);

  const [beforeUsage, bucketListing, ledgerRows, referencedKeys] = await Promise.all([
    getTenantResourceUsage({
      db: params.db,
      tenantId: params.tenantId,
      bucket: params.bucket,
      nowIso,
    }),
    listBucketObjectsForTenant(params.bucket, params.tenantId),
    params.db
      .select()
      .from(tenantMediaObjects)
      .where(eq(tenantMediaObjects.tenantId, params.tenantId)),
    getTenantReferencedMediaKeys(params.db, params.tenantId),
  ]);

  const bucketObjects = bucketListing.objects;
  const bucketByKey = new Map(bucketObjects.map((o) => [o.key, o]));
  const ledgerByKey = new Map(ledgerRows.map((r) => [r.r2Key, r]));

  const backfilledKeys: string[] = [];
  const updatedSizeKeys: string[] = [];
  const expiredReservationsCleaned: string[] = [];
  const deletedOrphanedR2Keys: string[] = [];
  const clearedStaleLedgerKeys: string[] = [];
  const missingR2KeysForDbRefs: string[] = [];

  if (!bucketListing.truncated) {
    for (const refKey of referencedKeys) {
      if (!bucketByKey.has(refKey)) {
        missingR2KeysForDbRefs.push(refKey);
      }
    }
  }

  for (const obj of bucketObjects) {
    const ledger = ledgerByKey.get(obj.key);
    if (!ledger) {
      backfilledKeys.push(obj.key);
      if (!dryRun) {
        await params.db
          .insert(tenantMediaObjects)
          .values({
            id: `med_${generateSecureToken(10)}`,
            tenantId: params.tenantId,
            r2Key: obj.key,
            folder: inferFolderFromKey(obj.key),
            contentType: inferContentTypeFromKey(obj.key, obj.contentType),
            reservedBytes: 0,
            actualBytes: obj.size,
            status: "active",
            uploadedAt: nowIso,
            updatedAt: nowIso,
          })
          .onConflictDoNothing();
      }
      continue;
    }

    if (ledger.status === "deleting") {
      if (referencedKeys.has(obj.key) || preserveExistingR2) {
        // Restore active when still referenced in DB or running in non-destructive backfill mode
        updatedSizeKeys.push(obj.key);
        if (!dryRun) {
          await params.db
            .update(tenantMediaObjects)
            .set({ status: "active", actualBytes: obj.size, reservedBytes: 0, updatedAt: nowIso })
            .where(
              and(
                eq(tenantMediaObjects.id, ledger.id),
                eq(tenantMediaObjects.status, ledger.status),
                eq(tenantMediaObjects.updatedAt, ledger.updatedAt)
              )
            );
        }
      } else {
        deletedOrphanedR2Keys.push(obj.key);
        if (!dryRun) {
          await params.bucket.delete(obj.key);
          await params.db
            .delete(tenantMediaObjects)
            .where(
              and(
                eq(tenantMediaObjects.id, ledger.id),
                eq(tenantMediaObjects.status, ledger.status),
                eq(tenantMediaObjects.updatedAt, ledger.updatedAt)
              )
            );
        }
      }
      continue;
    }

    const isStaleFinalizing =
      ledger.status === "finalizing" && ledger.updatedAt <= staleFinalizingCutoffIso;
    if (
      ledger.status === "expired" ||
      ledger.status === "failed" ||
      (ledger.status === "pending_upload" && ledger.expiresAt && ledger.expiresAt <= nowIso) ||
      isStaleFinalizing
    ) {
      // Object exists in R2 from interrupted finalization/upload -> promote safely to active ledger
      backfilledKeys.push(obj.key);
      if (!dryRun) {
        await params.db
          .update(tenantMediaObjects)
          .set({
            status: "active",
            actualBytes: obj.size,
            reservedBytes: 0,
            uploadedAt: ledger.uploadedAt ?? nowIso,
            updatedAt: nowIso,
          })
          .where(
            and(
              eq(tenantMediaObjects.id, ledger.id),
              eq(tenantMediaObjects.status, ledger.status),
              eq(tenantMediaObjects.updatedAt, ledger.updatedAt)
            )
          );
      }
      continue;
    }

    if (ledger.status === "active" && ledger.actualBytes !== obj.size) {
      updatedSizeKeys.push(obj.key);
      if (!dryRun) {
        await params.db
          .update(tenantMediaObjects)
          .set({ actualBytes: obj.size, reservedBytes: 0, updatedAt: nowIso })
          .where(
            and(
              eq(tenantMediaObjects.id, ledger.id),
              eq(tenantMediaObjects.status, "active"),
              eq(tenantMediaObjects.updatedAt, ledger.updatedAt)
            )
          );
      }
    }
  }

  for (const ledger of ledgerRows) {
    if (bucketByKey.has(ledger.r2Key)) continue;

    if (ledger.status === "pending_upload" && ledger.expiresAt && ledger.expiresAt <= nowIso) {
      expiredReservationsCleaned.push(ledger.r2Key);
      if (!dryRun) {
        await params.db
          .update(tenantMediaObjects)
          .set({ status: "expired", reservedBytes: 0, updatedAt: nowIso })
          .where(
            and(
              eq(tenantMediaObjects.id, ledger.id),
              eq(tenantMediaObjects.status, "pending_upload")
            )
          );
      }
    } else if (
      !bucketListing.truncated &&
      (ledger.status === "deleting" ||
        ledger.status === "active" ||
        (ledger.status === "finalizing" && ledger.updatedAt <= staleFinalizingCutoffIso))
    ) {
      clearedStaleLedgerKeys.push(ledger.r2Key);
      if (!dryRun) {
        await params.db
          .delete(tenantMediaObjects)
          .where(
            and(
              eq(tenantMediaObjects.id, ledger.id),
              eq(tenantMediaObjects.status, ledger.status),
              eq(tenantMediaObjects.updatedAt, ledger.updatedAt)
            )
          );
      }
    }
  }

  const afterUsage = dryRun
    ? beforeUsage
    : await getTenantResourceUsage({
        db: params.db,
        tenantId: params.tenantId,
        bucket: params.bucket,
        nowIso,
      });

  return {
    tenantId: params.tenantId,
    dryRun,
    truncated: bucketListing.truncated,
    preserveExistingR2,
    r2ObjectCount: bucketObjects.length,
    backfilledKeys,
    updatedSizeKeys,
    expiredReservationsCleaned,
    deletedOrphanedR2Keys,
    clearedStaleLedgerKeys,
    missingR2KeysForDbRefs,
    beforeUsage,
    afterUsage,
  };
}

/**
 * Safely deletes tenant-owned R2 media keys only when they are no longer referenced
 * by any product, category, or store setting, and releases D1 ledger quota ONLY
 * after R2 deletion succeeds.
 */
export async function cleanupUnreferencedTenantMediaKeys(params: {
  db: AppDatabase;
  bucket?: R2Bucket;
  tenantId: string;
  candidateKeys: Iterable<string>;
  nowIso?: string;
}): Promise<{ deletedKeys: string[]; skippedReferencedKeys: string[]; failedKeys: string[] }> {
  const deletedKeys: string[] = [];
  const skippedReferencedKeys: string[] = [];
  const failedKeys: string[] = [];
  if (!params.bucket) return { deletedKeys, skippedReferencedKeys, failedKeys };

  const uniqueKeys = Array.from(
    new Set(
      Array.from(params.candidateKeys)
        .map((k) => extractTenantOwnedR2KeyFromValue(k, params.tenantId))
        .filter((k): k is string => Boolean(k))
    )
  );
  if (uniqueKeys.length === 0) {
    return { deletedKeys, skippedReferencedKeys, failedKeys };
  }

  const referenced = await getTenantReferencedMediaKeys(params.db, params.tenantId);
  const nowIso = params.nowIso ?? new Date().toISOString();

  for (const r2Key of uniqueKeys) {
    if (referenced.has(r2Key)) {
      skippedReferencedKeys.push(r2Key);
      continue;
    }

    await params.db
      .update(tenantMediaObjects)
      .set({ status: "deleting", updatedAt: nowIso })
      .where(
        and(
          eq(tenantMediaObjects.tenantId, params.tenantId),
          eq(tenantMediaObjects.r2Key, r2Key)
        )
      );

    try {
      await params.bucket.delete(r2Key);
      await params.db
        .delete(tenantMediaObjects)
        .where(
          and(
            eq(tenantMediaObjects.tenantId, params.tenantId),
            eq(tenantMediaObjects.r2Key, r2Key)
          )
        );
      deletedKeys.push(r2Key);
    } catch {
      // Leave ledger row intact ('deleting') so quota stays safely conservative until reconciled
      failedKeys.push(r2Key);
    }
  }

  return { deletedKeys, skippedReferencedKeys, failedKeys };
}

export function formatStorageBytesForMessage(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${bytes} B`;
}
