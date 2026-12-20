-- Phase S1: Tenant-aware composite indexes for D1 / SQLite scalability & cursor pagination
CREATE INDEX IF NOT EXISTS idx_tenants_status_updated ON tenants (status, updated_at);
CREATE INDEX IF NOT EXISTS idx_tenants_industry_status ON tenants (industry_type, status);
CREATE INDEX IF NOT EXISTS idx_products_tenant_active_created ON products (tenant_id, is_active, created_at, id);
CREATE INDEX IF NOT EXISTS idx_product_images_tenant_prod_sort ON product_images (tenant_id, product_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_inventory_tenant_qty_thresh ON inventory (tenant_id, quantity, low_stock_threshold);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_created_id ON orders (tenant_id, created_at, id);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_customer_created ON orders (tenant_id, customer_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_id ON audit_logs (created_at, id);
CREATE INDEX IF NOT EXISTS idx_payments_tenant_status_created ON payments (tenant_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_change_requests_tenant_prio_created ON change_requests (tenant_id, priority, created_at);
