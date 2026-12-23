# WebBharari — Multi-Tenant Media & Storage Architecture

## 1. Dual-Bucket R2 Topology
WebBharari separates public storefront media from private tenant, customer, order, and operational documents using two private Cloudflare R2 bindings declared in `backend/wrangler.jsonc`:
- **`MEDIA_BUCKET` (`dress-saas-media`, `bucket_id = 'public'`)**: Stores product images, category images, branding assets (logos/favicons), website banners/gallery, and public library images.
- **`PRIVATE_DOCS_BUCKET` (`dress-saas-private-docs`, `bucket_id = 'private'`)**: Stores business documents, customer uploads/documents, order invoices/attachments, extension private files, imports, exports, temporary files, and agency-only documents (`agency-docs/`).

Both buckets remain **private at the infrastructure level** (no public `r2.dev` or unrestricted bucket exposure).

## 2. Access & Delivery Paths
- **Public Storefront Media (`/api/public/media?key=...&tenant=...`)**:
  - Served exclusively through `readPublicStorefrontMediaObject` in `backend/src/services/media/r2.ts`.
  - Verifies active tenant status & active subscription, confirms `tenantId` ownership, rejects all private folder prefixes and `bucket_id = 'private'` / `visibility = 'private'` rows with HTTP `403`, and confirms the object is linked to an active product, active category, or tenant settings.
- **Authenticated Store Admin Media (`/api/store-admin/media/*`)**:
  - Protected by `requireStoreMember` + folder-specific RBAC permissions (`store:settings:*`, `store:categories:*`, `store:products:*`, `store:customers:*`, `store:orders:*`).
  - Streams private files with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- **Authenticated Customer Files (`/api/v1/storefront/:tenant/account/files*`)**:
  - Derived strictly from verified `customer_sessions` (`resolveAuthenticatedCustomerSession`), never trusting client-supplied `customerId`.

## 3. Database Ledger & Reference Counting
- `tenant_media_objects` (extended in migration `0014_centralized_media_management.sql`) tracks `bucket_id`, `visibility`, `original_filename`, `display_name`, `file_extension`, `owner_type`, `owner_id`, `uploader_actor_type`, `uploader_id`, `checksum_sha256`, `retention_policy`, `reserved_bytes`, `actual_bytes`, and `status`.
- `media_entity_references` records multiple authorized entity links to a single physical object so storage is counted **once** per physical object.

## 4. Storage Quota Policy
- Preserves existing package storage limits (`starter`: 500 MB, `business`: 2 GB, `premium`: 5 GB).
- Quota sums `actual_bytes` across both `public` and `private` buckets (`active`, `deleting`, `finalizing`) plus unexpired `pending_upload` reservations.
- Atomic D1 `INSERT ... SELECT ... WHERE (used + reserved + sizeBytes) <= limitBytes` prevents concurrent upload quota bypass.
- 80% warning threshold (`nearLimit`), `limitReached`, and `overQuota` states surface in Store Admin and Super Admin.

## 5. Existing File Compatibility
- Existing object keys (`tenants/{tenantId}/products/...`, `categories/...`, `branding/...`, `hero/...`) and URLs were preserved in place without moving or deleting any R2 blobs.
- Migration `0014` backfilled `bucket_id`, `visibility`, and `file_extension` conservatively.
