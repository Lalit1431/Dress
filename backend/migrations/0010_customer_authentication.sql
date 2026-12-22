-- Migration 0010: Tenant-isolated Customer Authentication boundary
-- Backward-compatible extension of `customers` plus dedicated
-- `customer_sessions` and `customer_password_reset_tokens` tables.
-- Never grants administrative roles, memberships, or admin sessions to customers.

ALTER TABLE customers ADD COLUMN password_hash TEXT;
ALTER TABLE customers ADD COLUMN account_status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE customers ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;
ALTER TABLE customers ADD COLUMN last_login_at TEXT;
ALTER TABLE customers ADD COLUMN updated_at TEXT;

UPDATE customers
SET updated_at = created_at
WHERE updated_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_tenant_email_lower
  ON customers (tenant_id, lower(email));

CREATE INDEX IF NOT EXISTS idx_customers_tenant_status_created
  ON customers (tenant_id, account_status, created_at);

CREATE TABLE IF NOT EXISTS customer_sessions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  csrf_token_hash TEXT NOT NULL,
  ip_hash TEXT,
  user_agent TEXT,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_sessions_token_hash
  ON customer_sessions (token_hash);

CREATE INDEX IF NOT EXISTS idx_customer_sessions_tenant_customer
  ON customer_sessions (tenant_id, customer_id, revoked_at, expires_at);

CREATE TABLE IF NOT EXISTS customer_password_reset_tokens (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_reset_token_hash
  ON customer_password_reset_tokens (token_hash);

CREATE INDEX IF NOT EXISTS idx_customer_reset_tenant_customer
  ON customer_password_reset_tokens (tenant_id, customer_id);
