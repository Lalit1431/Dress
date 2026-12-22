-- Migration 0011: Tenant-isolated Razorpay Payment Gateway & Order Management System
-- Strictly backward-compatible with migrations 0000-0010 (including Customer Authentication).
-- All monetary columns use integer paise (INR * 100).
-- Merchant Key Secrets and Webhook Secrets are stored exclusively encrypted (AES-256-GCM).

-- 1. Tenant-specific Razorpay merchant gateway configuration
CREATE TABLE IF NOT EXISTS tenant_payment_configs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'razorpay',
  mode TEXT NOT NULL DEFAULT 'test',
  is_enabled INTEGER NOT NULL DEFAULT 0,
  key_id TEXT NOT NULL DEFAULT '',
  key_secret_encrypted TEXT,
  key_secret_masked TEXT NOT NULL DEFAULT '',
  webhook_secret_encrypted TEXT,
  webhook_secret_masked TEXT NOT NULL DEFAULT '',
  webhook_endpoint_id TEXT NOT NULL,
  connection_status TEXT NOT NULL DEFAULT 'not_configured',
  last_verified_at TEXT,
  last_error TEXT,
  updated_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_payment_configs_tenant
  ON tenant_payment_configs (tenant_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_payment_configs_webhook_id
  ON tenant_payment_configs (webhook_endpoint_id);

-- 2. Extend existing `orders` table with paise accounting, split payment/fulfillment status,
--    Razorpay references, idempotency, guest access token hash, and customer snapshots
ALTER TABLE orders ADD COLUMN currency TEXT NOT NULL DEFAULT 'INR';
ALTER TABLE orders ADD COLUMN subtotal_paise INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN discount_paise INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN shipping_paise INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN tax_paise INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN total_paise INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE orders ADD COLUMN fulfillment_status TEXT NOT NULL DEFAULT 'pending_confirmation';
ALTER TABLE orders ADD COLUMN razorpay_order_id TEXT;
ALTER TABLE orders ADD COLUMN razorpay_payment_id TEXT;
ALTER TABLE orders ADD COLUMN idempotency_key TEXT;
ALTER TABLE orders ADD COLUMN guest_access_token_hash TEXT;
ALTER TABLE orders ADD COLUMN guest_access_expires_at TEXT;
ALTER TABLE orders ADD COLUMN is_guest INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN customer_name_snapshot TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN customer_email_snapshot TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN customer_mobile_snapshot TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN reservation_expires_at TEXT;
ALTER TABLE orders ADD COLUMN paid_at TEXT;
ALTER TABLE orders ADD COLUMN cancelled_at TEXT;
ALTER TABLE orders ADD COLUMN updated_at TEXT;

UPDATE orders
SET subtotal_paise = subtotal_inr * 100,
    discount_paise = discount_inr * 100,
    total_paise = total_inr * 100,
    updated_at = created_at
WHERE updated_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_tenant_idempotency
  ON orders (tenant_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_razorpay_order_id
  ON orders (razorpay_order_id)
  WHERE razorpay_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_tenant_payment_status
  ON orders (tenant_id, payment_status, created_at);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_fulfillment_status
  ON orders (tenant_id, fulfillment_status, created_at);

-- 3. Extend existing `order_items` table with immutable variant & pricing snapshots
ALTER TABLE order_items ADD COLUMN product_sku_snapshot TEXT NOT NULL DEFAULT '';
ALTER TABLE order_items ADD COLUMN variant_id TEXT;
ALTER TABLE order_items ADD COLUMN variant_sku_snapshot TEXT NOT NULL DEFAULT '';
ALTER TABLE order_items ADD COLUMN image_url_snapshot TEXT NOT NULL DEFAULT '';
ALTER TABLE order_items ADD COLUMN unit_price_paise INTEGER NOT NULL DEFAULT 0;
ALTER TABLE order_items ADD COLUMN original_price_paise INTEGER;
ALTER TABLE order_items ADD COLUMN line_total_paise INTEGER NOT NULL DEFAULT 0;

UPDATE order_items
SET unit_price_paise = unit_price_inr * 100,
    line_total_paise = unit_price_inr * quantity * 100
WHERE line_total_paise = 0;

-- 4. Extend existing `payments` ledger with paise & Razorpay fields
ALTER TABLE payments ADD COLUMN amount_paise INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN refunded_paise INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN razorpay_order_id TEXT;
ALTER TABLE payments ADD COLUMN razorpay_payment_id TEXT;
ALTER TABLE payments ADD COLUMN razorpay_signature_verified INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN method TEXT;
ALTER TABLE payments ADD COLUMN failure_code TEXT;
ALTER TABLE payments ADD COLUMN failure_description TEXT;
ALTER TABLE payments ADD COLUMN idempotency_key TEXT;
ALTER TABLE payments ADD COLUMN captured_at TEXT;
ALTER TABLE payments ADD COLUMN updated_at TEXT;

UPDATE payments
SET amount_paise = amount_inr * 100,
    updated_at = created_at
WHERE updated_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_razorpay_payment_id
  ON payments (razorpay_payment_id)
  WHERE razorpay_payment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_tenant_order
  ON payments (tenant_id, order_id);

-- 5. Payment attempts (tracks retries & ambiguous timeouts safely)
CREATE TABLE IF NOT EXISTS payment_attempts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL,
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  amount_paise INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'created',
  error_code TEXT,
  error_description TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_payment_attempts_tenant_order
  ON payment_attempts (tenant_id, order_id, attempt_number);

-- 6. Durable webhook event deduplication & replay log
CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  razorpay_refund_id TEXT,
  payload_sha256 TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'received',
  processing_note TEXT,
  received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  processed_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_webhook_events_tenant_event_id
  ON payment_webhook_events (tenant_id, event_id);

CREATE INDEX IF NOT EXISTS idx_webhook_events_tenant_received
  ON payment_webhook_events (tenant_id, received_at);

-- 7. Refund records ledger
CREATE TABLE IF NOT EXISTS refunds (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  payment_id TEXT NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  razorpay_payment_id TEXT,
  razorpay_refund_id TEXT,
  amount_paise INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'created',
  reason TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT NOT NULL,
  initiated_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  processed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_refunds_tenant_idempotency
  ON refunds (tenant_id, idempotency_key);

CREATE UNIQUE INDEX IF NOT EXISTS uq_refunds_razorpay_refund_id
  ON refunds (razorpay_refund_id)
  WHERE razorpay_refund_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_refunds_tenant_order
  ON refunds (tenant_id, order_id);

-- 8. Exact variant-level inventory reservations
CREATE TABLE IF NOT EXISTS inventory_reservations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  inventory_id TEXT NOT NULL REFERENCES inventory(id) ON DELETE RESTRICT,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  variant_sku TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  expires_at TEXT NOT NULL,
  released_at TEXT,
  captured_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_inv_res_order_variant
  ON inventory_reservations (order_id, inventory_id);

CREATE INDEX IF NOT EXISTS idx_inv_res_tenant_status_exp
  ON inventory_reservations (tenant_id, status, expires_at);

-- 9. Immutable order status history
CREATE TABLE IF NOT EXISTS order_status_history (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  change_type TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  actor_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_tenant_order
  ON order_status_history (tenant_id, order_id, created_at);
