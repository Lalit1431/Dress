import type {
  CanonicalMediaFolder,
  MediaBucketId,
  MediaEntityReferenceRecord,
  MediaFileRecord,
  MediaFolderDefinition,
  MediaOwnerType,
  MediaRetentionPolicy,
  MediaVisibility,
} from "./types";
import type { StorageResourceUsageContract } from "../contracts/api";

export interface MediaFoldersResponse {
  folders: Array<
    MediaFolderDefinition & {
      fileCount: number;
      totalBytes: number;
      canRead: boolean;
      canWrite: boolean;
    }
  >;
  storage: StorageResourceUsageContract;
}

export interface MediaFilesListResponse {
  items: MediaFileRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  storage: StorageResourceUsageContract;
}

export interface MediaFileDetailResponse {
  item: MediaFileRecord;
  references: MediaEntityReferenceRecord[];
}

export interface CreateMediaUploadGrantRequest {
  folder: string;
  subFolder?: string;
  contentType: string;
  sizeBytes: number;
  originalFilename?: string;
  displayName?: string;
  visibility?: MediaVisibility;
  ownerType?: MediaOwnerType;
  ownerId?: string;
  extensionId?: string;
  colorId?: string;
  retentionPolicy?: MediaRetentionPolicy;
}

export interface UpdateMediaFileRequest {
  displayName?: string;
  logicalFolder?: CanonicalMediaFolder;
}

export interface MediaCleanupRequest {
  dryRun?: boolean;
  olderThanHours?: number;
}

export interface MediaCleanupResponse {
  dryRun: boolean;
  expiredReservationsCleaned: number;
  temporaryFilesFound: number;
  temporaryFilesDeleted: number;
  reclaimedBytes: number;
  candidateKeys: string[];
}

export interface SuperAdminTenantStorageSummary {
  tenantId: string;
  slug: string;
  businessName: string;
  packageId: string;
  packageName: string;
  status: string;
  fileCount: number;
  publicBytes: number;
  privateBytes: number;
  usedBytes: number;
  reservedBytes: number;
  limitBytes: number;
  limitMb: number;
  availableBytes: number;
  percentage: number;
  nearLimit: boolean;
  limitReached: boolean;
  overQuota: boolean;
  pendingUploads: number;
  orphanObjectCount: number;
  reconciliationStatus: "complete" | "unreconciled";
}

export interface SuperAdminStorageListResponse {
  totals: {
    totalTenants: number;
    totalFiles: number;
    totalUsedBytes: number;
    totalPublicBytes: number;
    totalPrivateBytes: number;
    totalReservedBytes: number;
    tenantsNearLimit: number;
    tenantsOverQuota: number;
    totalPendingUploads: number;
  };
  items: SuperAdminTenantStorageSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CustomerFileListResponse {
  items: MediaFileRecord[];
  uploadEnabled: boolean;
  enabledPurpose: string | null;
}
