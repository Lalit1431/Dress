-- Phase 1: Additive & idempotent WebBharari branding, storage quota, free hosting, and pricing synchronization.
-- Preserves existing package IDs (basic, premium, advanced), foreign keys, tenant
-- relationships, existing subscription agreements, and historical invoices.

ALTER TABLE packages ADD COLUMN storage_limit_mb INTEGER NOT NULL DEFAULT 500;
ALTER TABLE packages ADD COLUMN free_hosting_months INTEGER NOT NULL DEFAULT 3;

ALTER TABLE subscriptions ADD COLUMN hosting_started_at TEXT;
ALTER TABLE subscriptions ADD COLUMN free_hosting_ends_at TEXT;

INSERT INTO packages (
  id, name, badge, one_time_price_inr, monthly_price_inr, max_products, max_staff_users, storage_limit_mb, free_hosting_months, is_active
) VALUES
  ('basic',    'Starter',  'Small Businesses',   2999, 200,   50,  1,  500, 3, 1),
  ('premium',  'Business', 'Recommended',        5999, 400,  250,  2, 2048, 3, 1),
  ('advanced', 'Premium',  'Established Brands', 9999, 600, 1000, 10, 5120, 3, 1)
ON CONFLICT(id) DO UPDATE SET
  name                = excluded.name,
  badge               = excluded.badge,
  one_time_price_inr  = excluded.one_time_price_inr,
  monthly_price_inr   = excluded.monthly_price_inr,
  max_products        = excluded.max_products,
  max_staff_users     = excluded.max_staff_users,
  storage_limit_mb    = excluded.storage_limit_mb,
  free_hosting_months = excluded.free_hosting_months,
  is_active           = 1,
  updated_at          = (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

-- Update default platform branding & support contact when unset or still using legacy values
UPDATE platform_settings
SET
  brand_name       = 'WebBharari',
  support_email    = CASE
    WHEN support_email IS NULL OR TRIM(support_email) = '' THEN 'webbharari@gmail.com'
    ELSE support_email
  END,
  support_whatsapp = CASE
    WHEN support_whatsapp IS NULL OR TRIM(support_whatsapp) = '' OR support_whatsapp = '+91 9000000000'
      THEN '+91 76202 23932'
    ELSE support_whatsapp
  END,
  updated_at       = (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
WHERE id = 'default'
  AND (
    brand_name IS NULL
    OR TRIM(brand_name) = ''
    OR LOWER(brand_name) LIKE '%atelier commerce%'
    OR support_whatsapp = '+91 9000000000'
  );
