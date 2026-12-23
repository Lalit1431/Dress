export interface ApiErrorResponse {
  error: string;
  code?: string;
}

export interface PackageSummaryContract {
  id: "starter" | "business" | "premium";
  name: string;
  badge: string;
  oneTimePriceInr: number;
  monthlyPriceInr: number;
  maxProducts: number | null;
  maxStaffUsers: number;
  storageLimitMb: number;
  freeHostingMonths: number;
  enabledFeatures?: string[];
}

export interface CountResourceUsageContract {
  used: number;
  limit: number | null;
  remaining: number | null;
  percentage: number;
  nearLimit: boolean;
  limitReached: boolean;
  overQuota: boolean;
}

export interface StorageResourceUsageContract {
  usedBytes: number;
  reservedBytes: number;
  effectiveUsedBytes: number;
  limitMb: number;
  limitBytes: number;
  remainingBytes: number;
  percentage: number;
  nearLimit: boolean;
  limitReached: boolean;
  overQuota: boolean;
  accountingComplete: boolean;
  unaccountedKeysCount: number;
  publicBytes?: number;
  privateBytes?: number;
  fileCount?: number;
}

export interface TenantResourceUsageContract {
  packageId: "starter" | "business" | "premium";
  packageName: string;
  products: CountResourceUsageContract;
  staff: CountResourceUsageContract;
  storage: StorageResourceUsageContract;
  anyOverQuota: boolean;
  anyLimitReached: boolean;
  anyNearLimit: boolean;
}

export interface OnboardClientRequestContract {
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  mobile?: string;
  whatsapp?: string;
  address?: string;
  description?: string;
  industryType: string;
  packageId: string;
  /** Optional legacy/custom reference — clients can be onboarded without an assigned template */
  templateId?: string | null;
  templateVersion?: string | null;
  themeId?: string | null;
  logoUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  backgroundColor?: string;
  defaultLocale?: "en" | "mr";
  enableMarathi?: boolean;
  instagramUrl?: string;
  slug?: string;
  domainType?: "platform_subdomain" | "custom_domain";
  hostname?: string;
  accountMode?: "create" | "invite";
  ownerPassword?: string;
}
