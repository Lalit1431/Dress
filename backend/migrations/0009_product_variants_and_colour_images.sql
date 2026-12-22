-- Backward-compatible Product Variant & Colour-wise Media Schema Extension
-- Adds colour/variant association columns to product_images and
-- variant pricing/status/colour columns to inventory.
-- Does NOT drop or alter existing columns or break legacy products.

ALTER TABLE product_images ADD COLUMN color_id TEXT;
ALTER TABLE product_images ADD COLUMN color_name TEXT;
ALTER TABLE product_images ADD COLUMN variant_sku TEXT;
ALTER TABLE product_images ADD COLUMN is_primary INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_product_images_tenant_prod_color
  ON product_images (tenant_id, product_id, color_id, sort_order);

ALTER TABLE inventory ADD COLUMN color_id TEXT;
ALTER TABLE inventory ADD COLUMN color_hex TEXT;
ALTER TABLE inventory ADD COLUMN price_override_inr INTEGER;
ALTER TABLE inventory ADD COLUMN original_price_override_inr INTEGER;
ALTER TABLE inventory ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_inventory_tenant_prod_combo
  ON inventory (tenant_id, product_id, color_id, size);
