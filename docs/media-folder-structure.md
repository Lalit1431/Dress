# WebBharari — Canonical R2 Object Key & Folder Structure

## 1. Key Generation Rules
All new object keys are generated server-side by `buildCanonicalObjectKey` (`backend/src/services/media/storage.ts`) using immutable identifiers (`tenantId`, `entityId`, collision-resistant random `fileId`) and validated extensions:
- **Never** uses mutable tenant slugs, customer PII, or raw user-supplied filenames in R2 keys.
- **Rejects** path traversal (`..`), backslashes, null bytes, control characters, and `//`.
- R2 folders are virtual prefixes; empty placeholder objects are never created.

## 2. Canonical Hierarchy
```text
tenants/
  {tenantId}/
    branding/
      logos/{fileId}.{ext}          (public)
      favicons/{fileId}.{ext}       (public)
    website/
      banners/{fileId}.{ext}        (public)
      gallery/{fileId}.{ext}        (public)
      pages/{fileId}.{ext}          (public)
    categories/
      {categoryId}/{fileId}.{ext}   (public)
    products/
      {productId}/images/{fileId}.{ext}             (public)
      {productId}/variants/{colorId}/{fileId}.{ext} (public)
      {productId}/documents/{fileId}.{ext}          (public or private)
    library/
      images/{fileId}.{ext}         (public)
      documents/{fileId}.{ext}      (public or private)
    business-documents/{fileId}.{ext}               (private)
    customers/
      {customerId}/profile/{fileId}.{ext}           (private)
      {customerId}/uploads/{fileId}.{ext}           (private)
      {customerId}/documents/{fileId}.{ext}         (private)
    orders/
      {orderId}/invoices/{fileId}.{ext}             (private)
      {orderId}/attachments/{fileId}.{ext}          (private)
    extensions/
      {extensionId}/{fileId}.{ext}                  (private)
    imports/{fileId}.{ext}                          (private, temporary)
    exports/{fileId}.{ext}                          (private, temporary)
    temporary/{fileId}.{ext}                        (private, temporary)
```

## 3. Legacy Compatibility
- Existing keys under `tenants/{tenantId}/hero/...` map logically to `website` in Store Admin while keeping their original R2 key and `/api/public/media` URL intact.
- `tenants/{tenantId}/agency-docs/...` remain strictly Super Admin–only and are excluded from all Store Admin and storefront endpoints.
