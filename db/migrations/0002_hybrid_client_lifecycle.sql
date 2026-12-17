-- Backward-compatible Phase H3 migration: template metadata + Client Requirements, Change Requests, Deployments & Private R2 Docs

ALTER TABLE tenants ADD COLUMN template_id TEXT;
ALTER TABLE tenants ADD COLUMN template_version TEXT;
ALTER TABLE tenants ADD COLUMN theme_id TEXT;
ALTER TABLE tenants ADD COLUMN business_mode TEXT;
ALTER TABLE tenants ADD COLUMN default_locale TEXT NOT NULL DEFAULT 'en';
ALTER TABLE tenants ADD COLUMN supported_locales_json TEXT NOT NULL DEFAULT '["en"]';
ALTER TABLE tenants ADD COLUMN dev_status TEXT NOT NULL DEFAULT 'live';

ALTER TABLE tenant_settings ADD COLUMN override_bindings_json TEXT NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS client_requirement_revisions (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL,
  is_original INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  requirements_summary TEXT NOT NULL,
  design_brief_json TEXT NOT NULL DEFAULT '{}',
  approval_status TEXT NOT NULL DEFAULT 'draft',
  approval_ref TEXT,
  approved_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  approved_at TEXT,
  internal_notes TEXT NOT NULL DEFAULT '',
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_client_req_tenant_rev ON client_requirement_revisions(tenant_id, revision_number);
CREATE INDEX IF NOT EXISTS idx_client_req_tenant_status ON client_requirement_revisions(tenant_id, approval_status);

CREATE TABLE IF NOT EXISTS change_requests (
  id TEXT PRIMARY KEY NOT NULL,
  cr_code TEXT NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  requirement_revision_id TEXT REFERENCES client_requirement_revisions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'admin',
  priority TEXT NOT NULL DEFAULT 'medium',
  classification TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested',
  affected_template_id TEXT,
  affected_template_version TEXT,
  affected_paths_json TEXT NOT NULL DEFAULT '[]',
  config_diff_json TEXT NOT NULL DEFAULT '{}',
  estimated_minutes INTEGER NOT NULL DEFAULT 0,
  estimated_cost_minor INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  client_approval_status TEXT NOT NULL DEFAULT 'pending',
  assigned_developer_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  requested_by_name TEXT NOT NULL DEFAULT '',
  completed_at TEXT,
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_change_requests_tenant_code ON change_requests(tenant_id, cr_code);
CREATE INDEX IF NOT EXISTS idx_change_requests_tenant_status ON change_requests(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_change_requests_status_priority ON change_requests(status, priority);

CREATE TABLE IF NOT EXISTS change_request_history (
  id TEXT PRIMARY KEY NOT NULL,
  change_request_id TEXT NOT NULL REFERENCES change_requests(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  body TEXT NOT NULL,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  is_internal INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_cr_history_cr_created ON change_request_history(change_request_id, created_at);
CREATE INDEX IF NOT EXISTS idx_cr_history_tenant ON change_request_history(tenant_id, created_at);

CREATE TABLE IF NOT EXISTS change_request_commits (
  id TEXT PRIMARY KEY NOT NULL,
  change_request_id TEXT NOT NULL REFERENCES change_requests(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  commit_sha TEXT NOT NULL,
  commit_message TEXT NOT NULL,
  branch_name TEXT NOT NULL DEFAULT 'feature/multi-tenant-saas',
  recorded_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_cr_commit_pair ON change_request_commits(change_request_id, commit_sha);
CREATE INDEX IF NOT EXISTS idx_cr_commits_tenant ON change_request_commits(tenant_id);

CREATE TABLE IF NOT EXISTS deployment_batches (
  id TEXT PRIMARY KEY NOT NULL,
  environment TEXT NOT NULL DEFAULT 'staging',
  deployment_ref TEXT NOT NULL,
  git_commit_sha TEXT NOT NULL,
  release_notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'verified',
  deployed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  deployed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_deploy_batches_env_time ON deployment_batches(environment, deployed_at);

CREATE TABLE IF NOT EXISTS deployment_batch_items (
  id TEXT PRIMARY KEY NOT NULL,
  deployment_batch_id TEXT NOT NULL REFERENCES deployment_batches(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  change_request_id TEXT NOT NULL REFERENCES change_requests(id) ON DELETE CASCADE,
  template_id TEXT,
  template_version TEXT,
  verified_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_deploy_item_pair ON deployment_batch_items(deployment_batch_id, change_request_id);
CREATE INDEX IF NOT EXISTS idx_deploy_items_tenant ON deployment_batch_items(tenant_id, verified_at);
CREATE INDEX IF NOT EXISTS idx_deploy_items_cr ON deployment_batch_items(change_request_id);

CREATE TABLE IF NOT EXISTS tenant_private_documents (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  requirement_revision_id TEXT REFERENCES client_requirement_revisions(id) ON DELETE SET NULL,
  change_request_id TEXT REFERENCES change_requests(id) ON DELETE SET NULL,
  doc_kind TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256_hex TEXT NOT NULL,
  uploaded_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_private_docs_r2_key ON tenant_private_documents(r2_key);
CREATE INDEX IF NOT EXISTS idx_private_docs_tenant ON tenant_private_documents(tenant_id, created_at);
