import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import * as schema from "./schema";
import { resolveTenantShardBucket } from "./adapter";

export type AppDatabase = DrizzleD1Database<typeof schema>;

export function createDb(d1: D1Database): AppDatabase {
  return drizzle(d1, { schema });
}

/**
 * Resolves the Cloudflare D1 binding for either primary control-plane traffic
 * or an optional future tenant-sharded D1 binding (`DB_SHARD_<n>`), seamlessly
 * falling back to `DB` until multi-database sharding is explicitly activated.
 */
export async function getCloudflareDb(tenantShardHint?: string): Promise<AppDatabase> {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const { env } = await getCloudflareContext({ async: true });
  const bindings = env as unknown as Record<string, unknown> & { DB?: D1Database };

  if (tenantShardHint) {
    const bucket = resolveTenantShardBucket(tenantShardHint, 4);
    const shardBinding = bindings[`DB_SHARD_${bucket}`] as D1Database | undefined;
    if (shardBinding) {
      return createDb(shardBinding);
    }
  }

  if (!bindings.DB) {
    throw new Error("Cloudflare D1 binding 'DB' is not configured in wrangler.jsonc.");
  }
  return createDb(bindings.DB);
}

/**
 * Resolves the dedicated private R2 bucket for Super Admin agency documents,
 * throwing explicitly if neither `PRIVATE_DOCS_BUCKET` nor fallback `MEDIA_BUCKET` exists.
 */
export async function getCloudflarePrivateDocsBucket(): Promise<R2Bucket> {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const { env } = await getCloudflareContext({ async: true });
  const bindings = env as unknown as {
    PRIVATE_DOCS_BUCKET?: R2Bucket;
    MEDIA_BUCKET?: R2Bucket;
  };
  const bucket = bindings.PRIVATE_DOCS_BUCKET ?? bindings.MEDIA_BUCKET;
  if (!bucket) {
    throw new Error("Private documents R2 binding ('PRIVATE_DOCS_BUCKET') is not configured.");
  }
  return bucket;
}

export { schema };
