export interface ApiErrorResponse {
  error: string;
  code?: string;
}

export interface PackageSummaryContract {
  id: "basic" | "premium" | "advanced";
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
