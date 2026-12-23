export type MediaBucketId = "public" | "private";

export type MediaVisibility = "public" | "private";

export type MediaOwnerType =
  | "tenant"
  | "product"
  | "category"
  | "customer"
  | "order"
  | "extension"
  | "system";

export type MediaUploaderActorType = "staff" | "customer" | "super_admin" | "system";

export type MediaLifecycleStatus =
  | "pending_upload"
  | "finalizing"
  | "active"
  | "deleting"
  | "expired"
  | "failed";

export type MediaRetentionPolicy = "persistent" | "temporary";

export type CanonicalMediaFolder =
  | "branding"
  | "website"
  | "categories"
  | "products"
  | "library"
  | "business-documents"
  | "customers"
  | "orders"
  | "extensions"
  | "imports"
  | "exports"
  | "temporary";

export type LegacyMediaFolder = "hero";

export type AnyMediaFolder = CanonicalMediaFolder | LegacyMediaFolder;

export interface MediaFolderDefinition {
  key: CanonicalMediaFolder;
  label: string;
  labelMr: string;
  bucketId: MediaBucketId;
  defaultVisibility: MediaVisibility;
  requiredReadPermission: string;
  requiredWritePermission: string;
  allowedCategories: readonly ("image" | "document" | "spreadsheet")[];
  requiresFeature?: string;
}

export const MEDIA_FOLDERS: readonly MediaFolderDefinition[] = [
  {
    key: "branding",
    label: "Branding",
    labelMr: "ब्रँडिंग",
    bucketId: "public",
    defaultVisibility: "public",
    requiredReadPermission: "store:settings:read",
    requiredWritePermission: "store:settings:write",
    allowedCategories: ["image"],
  },
  {
    key: "website",
    label: "Website",
    labelMr: "वेबसाइट",
    bucketId: "public",
    defaultVisibility: "public",
    requiredReadPermission: "store:settings:read",
    requiredWritePermission: "store:settings:write",
    allowedCategories: ["image"],
  },
  {
    key: "categories",
    label: "Categories",
    labelMr: "कॅटेगरीज",
    bucketId: "public",
    defaultVisibility: "public",
    requiredReadPermission: "store:categories:read",
    requiredWritePermission: "store:categories:write",
    allowedCategories: ["image"],
  },
  {
    key: "products",
    label: "Products",
    labelMr: "प्रॉडक्ट्स",
    bucketId: "public",
    defaultVisibility: "public",
    requiredReadPermission: "store:products:read",
    requiredWritePermission: "store:products:write",
    allowedCategories: ["image", "document"],
  },
  {
    key: "library",
    label: "Media Library",
    labelMr: "मीडिया लायब्ररी",
    bucketId: "public",
    defaultVisibility: "public",
    requiredReadPermission: "store:products:read",
    requiredWritePermission: "store:products:write",
    allowedCategories: ["image", "document"],
  },
  {
    key: "business-documents",
    label: "Business Documents",
    labelMr: "व्यवसाय दस्तऐवज",
    bucketId: "private",
    defaultVisibility: "private",
    requiredReadPermission: "store:settings:read",
    requiredWritePermission: "store:settings:write",
    allowedCategories: ["image", "document", "spreadsheet"],
  },
  {
    key: "customers",
    label: "Customers",
    labelMr: "ग्राहक फाइल्स",
    bucketId: "private",
    defaultVisibility: "private",
    requiredReadPermission: "store:customers:read",
    requiredWritePermission: "store:customers:write",
    allowedCategories: ["image", "document"],
  },
  {
    key: "orders",
    label: "Orders",
    labelMr: "ऑर्डर फाइल्स",
    bucketId: "private",
    defaultVisibility: "private",
    requiredReadPermission: "store:orders:read",
    requiredWritePermission: "store:orders:write",
    allowedCategories: ["image", "document"],
    requiresFeature: "orderManagement",
  },
  {
    key: "extensions",
    label: "Extensions",
    labelMr: "एक्सटेंशन्स",
    bucketId: "private",
    defaultVisibility: "private",
    requiredReadPermission: "store:products:read",
    requiredWritePermission: "store:products:write",
    allowedCategories: ["image", "document", "spreadsheet"],
  },
  {
    key: "imports",
    label: "Imports",
    labelMr: "इम्पोर्ट फाइल्स",
    bucketId: "private",
    defaultVisibility: "private",
    requiredReadPermission: "store:products:read",
    requiredWritePermission: "store:products:write",
    allowedCategories: ["spreadsheet"],
  },
  {
    key: "exports",
    label: "Exports",
    labelMr: "एक्सपोर्ट फाइल्स",
    bucketId: "private",
    defaultVisibility: "private",
    requiredReadPermission: "store:products:read",
    requiredWritePermission: "store:products:write",
    allowedCategories: ["spreadsheet"],
  },
  {
    key: "temporary",
    label: "Temporary",
    labelMr: "तात्पुरत्या फाइल्स",
    bucketId: "private",
    defaultVisibility: "private",
    requiredReadPermission: "store:products:read",
    requiredWritePermission: "store:products:write",
    allowedCategories: ["image", "document", "spreadsheet"],
  },
] as const;

export const ALLOWED_MEDIA_MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
  "application/pdf": "pdf",
  "text/csv": "csv",
  "application/csv": "csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
} as const;

export type SupportedMediaMimeType = keyof typeof ALLOWED_MEDIA_MIME_TO_EXT;

export const MEDIA_CATEGORY_BY_MIME: Record<SupportedMediaMimeType, "image" | "document" | "spreadsheet"> = {
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
  "image/avif": "image",
  "image/x-icon": "image",
  "image/vnd.microsoft.icon": "image",
  "application/pdf": "document",
  "text/csv": "spreadsheet",
  "application/csv": "spreadsheet",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "spreadsheet",
};

export interface MediaFileRecord {
  id: string;
  tenantId: string;
  bucketId: MediaBucketId;
  r2Key: string;
  folder: string;
  logicalFolder: CanonicalMediaFolder;
  originalFilename: string;
  displayName: string;
  contentType: string;
  fileExtension: string;
  actualBytes: number;
  visibility: MediaVisibility;
  ownerType: MediaOwnerType;
  ownerId: string | null;
  uploaderActorType: MediaUploaderActorType;
  uploaderId: string | null;
  status: MediaLifecycleStatus;
  retentionPolicy: MediaRetentionPolicy;
  checksumSha256: string | null;
  publicUrl: string | null;
  downloadUrl: string;
  referenceCount: number;
  expiresAt: string | null;
  uploadedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MediaEntityReferenceRecord {
  id: string;
  entityType: string;
  entityId: string;
  context: string;
  createdAt: string;
}
