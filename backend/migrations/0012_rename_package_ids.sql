-- Migration 0012: Align internal package IDs with display names
--   basic    -> starter  (Starter,  ₹2,999, ₹200/mo, 50 products,   1 staff,  500 MB)
--   premium  -> business (Business, ₹5,999, ₹400/mo, 250 products,  2 staff, 2048 MB)
--   advanced -> premium  (Premium,  ₹9,999, ₹600/mo, 1000 products, 10 staff, 5120 MB)
--
-- Collision-free sequence using temporary ID '__tmp_business' so existing foreign keys
-- remain valid throughout every statement (compatible with PRAGMA foreign_keys = ON).

-- Step 1: Move old 'premium' (Business) -> '__tmp_business'
INSERT OR IGNORE INTO packages (
  id, name, badge, one_time_price_inr, monthly_price_inr,
  max_products, max_staff_users, storage_limit_mb, free_hosting_months, is_active, updated_at
)
SELECT
  '__tmp_business', 'Business', badge, one_time_price_inr, monthly_price_inr,
  max_products, max_staff_users, storage_limit_mb, free_hosting_months, is_active,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM packages
WHERE id = 'premium'
  AND EXISTS (SELECT 1 FROM packages WHERE id = 'advanced');

UPDATE package_features
SET id = '__tmp_business:' || feature_key,
    package_id = '__tmp_business'
WHERE package_id = 'premium'
  AND EXISTS (SELECT 1 FROM packages WHERE id = '__tmp_business');

UPDATE tenants
SET package_id = '__tmp_business'
WHERE package_id = 'premium'
  AND EXISTS (SELECT 1 FROM packages WHERE id = '__tmp_business');

UPDATE subscriptions
SET package_id = '__tmp_business'
WHERE package_id = 'premium'
  AND EXISTS (SELECT 1 FROM packages WHERE id = '__tmp_business');

DELETE FROM packages
WHERE id = 'premium'
  AND EXISTS (SELECT 1 FROM packages WHERE id = '__tmp_business');

-- Step 2: Move old 'basic' (Starter) -> 'starter'
INSERT OR IGNORE INTO packages (
  id, name, badge, one_time_price_inr, monthly_price_inr,
  max_products, max_staff_users, storage_limit_mb, free_hosting_months, is_active, updated_at
)
SELECT
  'starter', 'Starter', badge, one_time_price_inr, monthly_price_inr,
  max_products, max_staff_users, storage_limit_mb, free_hosting_months, is_active,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM packages
WHERE id = 'basic';

UPDATE package_features
SET id = 'starter:' || feature_key,
    package_id = 'starter'
WHERE package_id = 'basic';

UPDATE tenants
SET package_id = 'starter'
WHERE package_id = 'basic';

UPDATE subscriptions
SET package_id = 'starter'
WHERE package_id = 'basic';

DELETE FROM packages
WHERE id = 'basic'
  AND EXISTS (SELECT 1 FROM packages WHERE id = 'starter');

-- Step 3: Move old 'advanced' (Premium) -> 'premium'
INSERT OR IGNORE INTO packages (
  id, name, badge, one_time_price_inr, monthly_price_inr,
  max_products, max_staff_users, storage_limit_mb, free_hosting_months, is_active, updated_at
)
SELECT
  'premium', 'Premium', badge, one_time_price_inr, monthly_price_inr,
  max_products, max_staff_users, storage_limit_mb, free_hosting_months, is_active,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM packages
WHERE id = 'advanced';

UPDATE package_features
SET id = 'premium:' || feature_key,
    package_id = 'premium'
WHERE package_id = 'advanced';

UPDATE tenants
SET package_id = 'premium'
WHERE package_id = 'advanced';

UPDATE subscriptions
SET package_id = 'premium'
WHERE package_id = 'advanced';

DELETE FROM packages
WHERE id = 'advanced'
  AND EXISTS (SELECT 1 FROM packages WHERE id = 'premium');

-- Step 4: Move '__tmp_business' (Business) -> 'business'
INSERT OR IGNORE INTO packages (
  id, name, badge, one_time_price_inr, monthly_price_inr,
  max_products, max_staff_users, storage_limit_mb, free_hosting_months, is_active, updated_at
)
SELECT
  'business', 'Business', badge, one_time_price_inr, monthly_price_inr,
  max_products, max_staff_users, storage_limit_mb, free_hosting_months, is_active,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM packages
WHERE id = '__tmp_business';

UPDATE package_features
SET id = 'business:' || feature_key,
    package_id = 'business'
WHERE package_id = '__tmp_business';

UPDATE tenants
SET package_id = 'business'
WHERE package_id = '__tmp_business';

UPDATE subscriptions
SET package_id = 'business'
WHERE package_id = '__tmp_business';

DELETE FROM packages
WHERE id = '__tmp_business'
  AND EXISTS (SELECT 1 FROM packages WHERE id = 'business');
