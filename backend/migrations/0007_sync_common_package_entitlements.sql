-- Enable common Store Admin management entitlements across all three commercial packages
-- (basic = Starter, premium = Business, advanced = Premium) while preserving package IDs,
-- pricing, free hosting, subscriptions, tenants, and advanced-only e-commerce entitlements.

INSERT INTO package_features (id, package_id, feature_key, enabled) VALUES
  ('basic:adminDashboard',         'basic',    'adminDashboard',         1),
  ('basic:productManagement',      'basic',    'productManagement',      1),
  ('basic:categoryManagement',     'basic',    'categoryManagement',     1),
  ('basic:inventoryManagement',    'basic',    'inventoryManagement',    1),
  ('basic:websiteManagement',      'basic',    'websiteManagement',      1),
  ('premium:adminDashboard',       'premium',  'adminDashboard',         1),
  ('premium:productManagement',    'premium',  'productManagement',      1),
  ('premium:categoryManagement',   'premium',  'categoryManagement',     1),
  ('premium:inventoryManagement',  'premium',  'inventoryManagement',    1),
  ('premium:websiteManagement',    'premium',  'websiteManagement',      1),
  ('advanced:adminDashboard',      'advanced', 'adminDashboard',         1),
  ('advanced:productManagement',   'advanced', 'productManagement',      1),
  ('advanced:categoryManagement',  'advanced', 'categoryManagement',     1),
  ('advanced:inventoryManagement', 'advanced', 'inventoryManagement',    1),
  ('advanced:websiteManagement',   'advanced', 'websiteManagement',      1)
ON CONFLICT(package_id, feature_key) DO UPDATE SET enabled = 1;
