-- Migration 0013: Custom Extension Management Foundation
-- Adds trusted extension registry metadata, tenant extension assignments/settings,
-- and tenant-scoped custom product field definitions + typed values.

CREATE TABLE IF NOT EXISTS extension_registry (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  version TEXT NOT NULL DEFAULT '1.0.0',
  category TEXT NOT NULL DEFAULT 'catalogue',
  global_status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS tenant_extensions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  extension_key TEXT NOT NULL REFERENCES extension_registry(key) ON DELETE RESTRICT,
  is_enabled INTEGER NOT NULL DEFAULT 0,
  config_json TEXT NOT NULL DEFAULT '{}',
  config_version INTEGER NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  assigned_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  assigned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_extensions_tenant_key
  ON tenant_extensions(tenant_id, extension_key);
CREATE INDEX IF NOT EXISTS idx_tenant_extensions_key_enabled
  ON tenant_extensions(extension_key, is_enabled);

CREATE TABLE IF NOT EXISTS custom_field_definitions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL DEFAULT 'product',
  field_key TEXT NOT NULL,
  label TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  field_type TEXT NOT NULL,
  is_required INTEGER NOT NULL DEFAULT 0,
  default_value_json TEXT,
  options_json TEXT NOT NULL DEFAULT '[]',
  validation_rules_json TEXT NOT NULL DEFAULT '{}',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_public INTEGER NOT NULL DEFAULT 1,
  is_filterable INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_custom_field_defs_tenant_entity_key
  ON custom_field_definitions(tenant_id, entity_type, field_key);
CREATE INDEX IF NOT EXISTS idx_custom_field_defs_tenant_active_order
  ON custom_field_definitions(tenant_id, entity_type, is_active, display_order);

CREATE TABLE IF NOT EXISTS custom_field_values (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  field_definition_id TEXT NOT NULL REFERENCES custom_field_definitions(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL DEFAULT 'product',
  entity_id TEXT NOT NULL,
  text_value TEXT,
  number_value REAL,
  boolean_value INTEGER,
  json_value TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_custom_field_values_def_entity
  ON custom_field_values(tenant_id, field_definition_id, entity_id);
CREATE INDEX IF NOT EXISTS idx_custom_field_values_tenant_entity
  ON custom_field_values(tenant_id, entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_custom_field_values_filter_text
  ON custom_field_values(tenant_id, field_definition_id, text_value);
CREATE INDEX IF NOT EXISTS idx_custom_field_values_filter_bool
  ON custom_field_values(tenant_id, field_definition_id, boolean_value);

-- Seed the first trusted functional extension in the registry (never auto-assigned to any tenant)
INSERT OR IGNORE INTO extension_registry (
  key, name, description, version, category, global_status
) VALUES (
  'custom-product-fields',
  'Custom Product Fields',
  'Allows tenants to define and manage typed custom product attributes (e.g. fabric care, metal purity, certification) without schema changes.',
  '1.0.0',
  'catalogue',
  'active'
);
