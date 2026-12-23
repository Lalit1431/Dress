# WebBharari — Media Security, Validation & Retention Policy

## 1. Upload Security & Validation
1. **Signed Upload Grants (`POST /api/store-admin/media/upload-url`):**
   - Requires authenticated Store Admin session + CSRF token + folder write permission (plus active extension check for `extensions/`).
   - Validates folder-level allowed file categories (`image`, `document`, `spreadsheet`) and MIME allowlist (`image/jpeg`, `image/png`, `image/webp`, `image/avif`, `image/x-icon`, `application/pdf`, `text/csv`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`).
   - Atomically reserves bytes in `tenant_media_objects` with a 10-minute expiry and issues an HMAC-SHA256 signed token.
2. **Server-Side Finalization (`PUT /api/store-admin/media/upload`):**
   - Verifies HMAC signature, grant expiry, single-use replay protection (`pending_upload` -> `finalizing` -> `active`), and actual byte length (`<= reservedBytes` and `<= 5 MB`).
   - Validates magic bytes / file structure (`inspectSupportedFileBytes`):
     - Images: JPEG, PNG, WebP, AVIF, ICO magic headers.
     - PDF: `%PDF-` header.
     - XLSX: `PK\x03\x04` ZIP header and rejects macro-enabled `vbaProject.bin` payloads.
     - CSV: UTF-8 text without NUL bytes, binary headers (`MZ`, `ELF`, `PK`), or HTML/script prefixes (`<!doctype`, `<html`, `<script`, `<svg`).
   - Computes SHA-256 checksum (`checksum_sha256`).
3. **Safe Delivery Headers:**
   - All downloads include `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`.
   - Private files and documents default to `Content-Disposition: attachment`.

## 2. Safe Deletion & Reference Protection
- `DELETE /api/store-admin/media/files/:id` checks `media_entity_references`, `product_images`, `categories`, `tenant_settings`, and `custom_field_values`.
- Referenced files return `409 Conflict` (`MEDIA_REFERENCED`) with dependency details.
- Unreferenced files transition atomically `active` -> `deleting`, delete from R2, remove the ledger row, and record an `audit_logs` entry.

## 3. Temporary Files & Retention Policy
- `imports`, `exports`, and `temporary` folders default to `retention_policy = 'temporary'`.
- `POST /api/store-admin/media/cleanup` defaults to `dryRun: true` and only targets expired upload reservations and unreferenced temporary files older than `olderThanHours` (default 24h).
- Customer documents, order attachments/invoices, and business documents are `persistent` and are never auto-deleted.

## 4. Client Cloning Behavior
- `scripts/lib/clone-client-core.ts` clones only public catalogue/branding media referenced by `product_images`, `categories`, and `tenant_settings`.
- Private prefixes (`customers`, `orders`, `business-documents`, `imports`, `exports`, `temporary`, `extensions`, `agency-docs`) are explicitly excluded by `assertSafeTenantR2Key`.

## 5. Known Limitations
- **Malware / Antivirus Scanning:** Automated AV/ClamAV scanning is **not** implemented in Cloudflare Workers; server-side protection relies on strict allowlists, magic-byte/structure verification, size caps, `nosniff`, and `attachment` downloads.
- **Video Streaming:** Video uploads are not enabled in this release.
