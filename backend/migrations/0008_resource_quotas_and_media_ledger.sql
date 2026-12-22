-- Migration 0008: Durable R2 media storage ledger & upload reservation lifecycle
-- Preserves all historical migrations, packages, pricing, tenants, and entitlements.

CREATE TABLE IF NOT EXISTS tenant_media_objects (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL,
  folder TEXT NOT NULL,
  content_type TEXT NOT NULL,
  reserved_bytes INTEGER NOT NULL DEFAULT 0,
  actual_bytes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending_upload',
  grant_token_hash TEXT,
  expires_at TEXT,
  uploaded_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_media_r2_key ON tenant_media_objects(r2_key);
CREATE INDEX IF NOT EXISTS idx_tenant_media_tenant_status ON tenant_media_objects(tenant_id, status, expires_at);
CREATE INDEX IF NOT EXISTS idx_tenant_media_tenant_folder ON tenant_media_objects(tenant_id, folder);
