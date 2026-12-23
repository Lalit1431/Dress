-- Migration 0014: Centralized Multi-Tenant Media & Document Management System
-- Additive-only extension of tenant_media_objects + media_entity_references.
-- Preserves all existing object keys, URLs, product_images, categories, and ledger rows.

ALTER TABLE tenant_media_objects ADD COLUMN bucket_id TEXT NOT NULL DEFAULT 'public';
ALTER TABLE tenant_media_objects ADD COLUMN original_filename TEXT NOT NULL DEFAULT '';
ALTER TABLE tenant_media_objects ADD COLUMN display_name TEXT NOT NULL DEFAULT '';
ALTER TABLE tenant_media_objects ADD COLUMN file_extension TEXT NOT NULL DEFAULT '';
ALTER TABLE tenant_media_objects ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public';
ALTER TABLE tenant_media_objects ADD COLUMN owner_type TEXT NOT NULL DEFAULT 'tenant';
ALTER TABLE tenant_media_objects ADD COLUMN owner_id TEXT;
ALTER TABLE tenant_media_objects ADD COLUMN uploader_actor_type TEXT NOT NULL DEFAULT 'staff';
ALTER TABLE tenant_media_objects ADD COLUMN uploader_id TEXT;
ALTER TABLE tenant_media_objects ADD COLUMN checksum_sha256 TEXT;
ALTER TABLE tenant_media_objects ADD COLUMN retention_policy TEXT NOT NULL DEFAULT 'persistent';

-- Safe conservative backfill of metadata for existing ledger rows without moving any R2 keys
UPDATE tenant_media_objects
SET
  bucket_id = CASE
    WHEN r2_key LIKE 'tenants/%/agency-docs/%'
      OR r2_key LIKE 'tenants/%/business-documents/%'
      OR r2_key LIKE 'tenants/%/customers/%'
      OR r2_key LIKE 'tenants/%/orders/%'
      OR r2_key LIKE 'tenants/%/extensions/%'
      OR r2_key LIKE 'tenants/%/imports/%'
      OR r2_key LIKE 'tenants/%/exports/%'
      OR r2_key LIKE 'tenants/%/temporary/%'
    THEN 'private'
    ELSE 'public'
  END,
  visibility = CASE
    WHEN r2_key LIKE 'tenants/%/agency-docs/%'
      OR r2_key LIKE 'tenants/%/business-documents/%'
      OR r2_key LIKE 'tenants/%/customers/%'
      OR r2_key LIKE 'tenants/%/orders/%'
      OR r2_key LIKE 'tenants/%/extensions/%'
      OR r2_key LIKE 'tenants/%/imports/%'
      OR r2_key LIKE 'tenants/%/exports/%'
      OR r2_key LIKE 'tenants/%/temporary/%'
    THEN 'private'
    ELSE 'public'
  END,
  file_extension = CASE
    WHEN instr(r2_key, '.') > 0 THEN lower(substr(r2_key, length(r2_key) - instr(replace(r2_key, '.', char(10)), char(10)) + 2))
    ELSE ''
  END
WHERE bucket_id = 'public';

CREATE INDEX IF NOT EXISTS idx_tenant_media_visibility_status
  ON tenant_media_objects(tenant_id, visibility, status);

CREATE INDEX IF NOT EXISTS idx_tenant_media_owner
  ON tenant_media_objects(tenant_id, owner_type, owner_id);

CREATE INDEX IF NOT EXISTS idx_tenant_media_bucket_status
  ON tenant_media_objects(tenant_id, bucket_id, status);

CREATE TABLE IF NOT EXISTS media_entity_references (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES tenant_media_objects(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  context TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_media_entity_ref
  ON media_entity_references(tenant_id, media_id, entity_type, entity_id);

CREATE INDEX IF NOT EXISTS idx_media_entity_ref_lookup
  ON media_entity_references(tenant_id, entity_type, entity_id);
