# Public Storefront Backend API Test Cases (`tests/storefront/`)

**Execution Status:** Not yet executed (created per Phase restrictions).  
**Test Command:** `npm run test:storefront` (`tsx --tsconfig backend/tsconfig.json --test tests/storefront/*.test.ts`)  
**Test Harness:** `node:test` + `worker.fetch` (`backend/src/index.ts`), isolated in-memory SQLite D1 (`backend/migrations/*.sql`), in-memory KV, and in-memory R2 bucket.

---

## Automated Test Case Matrix (43 Unique Test Cases; 95 Overall API Tests)

**Strict Batch Parameter Validation (`?ids=`):**
- Repeated `ids` query parameters (`searchParams.getAll("ids").length > 1`) are rejected with HTTP `400` (`DUPLICATE_IDS_PARAM`).
- Incompatible parameters (`page`, `pageSize`, `category`, `q`, `newArrival`, `bestSeller`, `trending`, `sort`) are rejected based on key presence (`searchParams.has(key)`), even when empty or whitespace, with HTTP `400` (`INCOMPATIBLE_BATCH_PARAMS`).

| Test ID | Endpoint / Module | Scenario | Expected HTTP | Priority | File |
|---|---|---|---|---|---|
| `SF-BIZ-001` | `GET /api/v1/storefront/:tenant/business` | Active tenant business, branding, contact, homepage, SEO, policies | `200` | P0 | `tests/storefront/business.test.ts` |
| `SF-BIZ-002` | `GET /api/v1/storefront/:tenant/business` | Excludes `ownerName`, `tenantId`, subscription & billing fields | `200` | P0 | `tests/storefront/business.test.ts` |
| `SF-BIZ-003` | `GET /api/v1/storefront/:tenant/business` | Package & `businessMode` feature entitlement projection | `200` | P0 | `tests/storefront/business.test.ts` |
| `SF-BIZ-004` | `GET /api/v1/storefront/:tenant/business` | Active tenant with missing `tenant_settings` row | `200` | P1 | `tests/storefront/business.test.ts` |
| `SF-CAT-001` | `GET /api/v1/storefront/:tenant/categories` | Active categories sorted by `sortOrder` with active product counts & empty category | `200` | P0 | `tests/storefront/categories.test.ts` |
| `SF-CAT-002` | `GET /api/v1/storefront/:tenant/categories` | Excludes inactive categories even with active products | `200` | P0 | `tests/storefront/categories.test.ts` |
| `SF-PROD-001` | `GET /api/v1/storefront/:tenant/products` | Active products in active categories, ordered images, `quantity - reservedQuantity` stock | `200` | P0 | `tests/storefront/products.test.ts` |
| `SF-PROD-002` | `GET /api/v1/storefront/:tenant/products` | Category, search `q`, `newArrival`, `bestSeller`, `trending`, combined filters, empty results | `200` | P0 | `tests/storefront/products.test.ts` |
| `SF-PROD-003` | `GET /api/v1/storefront/:tenant/products` | Pagination (`default 24`, `max 100`), `price_desc` sort, invalid query param rejection | `200` / `400` | P1 | `tests/storefront/products.test.ts` |
| `SF-PROD-004` | `GET /api/v1/storefront/:tenant/products` | Hides `priceInr` / `originalPriceInr` in `catalogue_only` mode | `200` | P0 | `tests/storefront/products.test.ts` |
| `SF-BATCH-001` | `GET /api/v1/storefront/:tenant/products?ids=` | Single valid ID, ordered images, `Cache-Control: no-store` | `200` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-002` | `GET /api/v1/storefront/:tenant/products?ids=` | Multiple valid product IDs | `200` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-003` | `GET /api/v1/storefront/:tenant/products?ids=` | Duplicate IDs deduplicated | `200` | P1 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-004` | `GET /api/v1/storefront/:tenant/products?ids=` | Preserves deterministic requested-ID ordering | `200` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-005` | `GET /api/v1/storefront/:tenant/products?ids=` | Omits unknown IDs without disclosing exclusion reasons | `200` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-006` | `GET /api/v1/storefront/:tenant/products?ids=` | Excludes inactive and deleted products | `200` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-007` | `GET /api/v1/storefront/:tenant/products?ids=` | Excludes products in inactive categories | `200` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-008` | `GET /api/v1/storefront/:tenant/products?ids=` | Excludes cross-tenant product IDs | `200` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-009` | `GET /api/v1/storefront/:tenant/products?ids=` | Mixed valid and unavailable IDs | `200` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-010` | `GET /api/v1/storefront/:tenant/products?ids=` | Rejects empty and malformed IDs | `400` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-011` | `GET /api/v1/storefront/:tenant/products?ids=` | Maximum 50-ID boundary | `200` | P1 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-012` | `GET /api/v1/storefront/:tenant/products?ids=` | Rejects more than 50 supplied IDs | `400` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-013` | `GET /api/v1/storefront/:tenant/products?ids=` | Reflects updated price and stock availability | `200` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-014` | `GET /api/v1/storefront/:tenant/products?ids=` | Variant-level availability without `reservedQuantity` | `200` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-015` | `GET /api/v1/storefront/:tenant/products?ids=` | Hides prices in `catalogue_only` mode | `200` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-016` | `GET /api/v1/storefront/:tenant/products?ids=` | Rejects suspended tenant (`404`) and cancelled subscription (`403`) | `404` / `403` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-017` | `GET /api/v1/storefront/:tenant/products?ids=` | Rejects incompatible query parameters with `ids` | `400` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-018` | `GET /api/v1/storefront/:tenant/products` | Preserves paginated API backward compatibility without `ids` | `200` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-019` | `GET /api/v1/storefront/:tenant/products?ids=` | Rejects repeated `ids` query parameters (`DUPLICATE_IDS_PARAM`) | `400` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-BATCH-020` | `GET /api/v1/storefront/:tenant/products?ids=` | Rejects empty/whitespace incompatible query parameters (`INCOMPATIBLE_BATCH_PARAMS`) | `400` | P0 | `tests/storefront/products-batch.test.ts` |
| `SF-PDET-001` | `GET /api/v1/storefront/:tenant/products/:slug` | Active product detail, gallery order, variant availability without `reservedQuantity` | `200` | P0 | `tests/storefront/product-details.test.ts` |
| `SF-PDET-002` | `GET /api/v1/storefront/:tenant/products/:slug` | Rejects unknown, inactive product, and inactive-category product | `404` | P0 | `tests/storefront/product-details.test.ts` |
| `SF-PDET-003` | `GET /api/v1/storefront/:tenant/products/:slug` | Hidden prices in `catalogue_only` mode & identical slug isolation across tenants | `200` | P0 | `tests/storefront/product-details.test.ts` |
| `SF-MEDIA-001` | `GET /api/public/media` | Serves valid product image, category image, and logo via `?tenant=&key=` | `200` | P0 | `tests/storefront/public-media.test.ts` |
| `SF-MEDIA-002` | `GET /api/public/media` | Rejects unknown, unreferenced, cross-tenant, and private doc keys | `404` / `403` | P0 | `tests/storefront/public-media.test.ts` |
| `SF-MEDIA-003` | `GET /api/public/media` | Blocks public access to images belonging only to inactive/draft products | `404` | P0 | `tests/storefront/public-media.test.ts` |
| `SF-MEDIA-004` | `GET /api/public/media` | Preserves verified-host compatibility and rejects host vs `?tenant=` conflict | `200` / `403` | P0 | `tests/storefront/public-media.test.ts` |
| `SF-SEC-001` | Security | Unknown, suspended, invalid slug, and SQLi parameter rejection | `404` / `400` / `200` | P0 | `tests/storefront/storefront-security.test.ts` |
| `SF-SEC-002` | Security | CORS allowlist, `OPTIONS` preflight, `Cache-Control: no-store`, unauthenticated `GET` | `204` / `200` | P0 | `tests/storefront/storefront-security.test.ts` |
| `SF-SEC-003` | Security | Rejects storefront access when tenant subscription is `cancelled` | `403` | P0 | `tests/storefront/storefront-security.test.ts` |
| `SF-ISO-001` | Isolation | Cross-tenant isolation across categories, products, and verified host conflicts | `200` / `403` | P0 | `tests/storefront/tenant-isolation.test.ts` |
| `SF-INT-001` | Integration | Store Admin CRUD (category, product, price, customization, deactivate) -> public APIs & Tenant B isolation | `200` / `201` / `404` | P0 | `tests/storefront/storefront-integration.test.ts` |
| `SF-INT-002` | Integration | Business (`premium`) Store Admin CRUD reflects on public storefront APIs | `200` / `201` | P0 | `tests/storefront/storefront-integration.test.ts` |
