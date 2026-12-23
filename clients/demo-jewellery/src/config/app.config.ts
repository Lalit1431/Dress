import type { AppMode, PackageType } from "@/types/platform";

function resolveAppMode(): AppMode {
  const raw = process.env.NEXT_PUBLIC_APP_MODE?.trim().toLowerCase();
  return raw === "production" ? "production" : "demo";
}

function resolveDefaultPackage(fallback: PackageType = "business"): PackageType {
  const raw = process.env.NEXT_PUBLIC_DEFAULT_PACKAGE?.trim().toLowerCase();
  if (raw === "starter" || raw === "business" || raw === "premium") {
    return raw;
  }
  return fallback;
}

export const APP_CONFIG = {
  mode: resolveAppMode(),
  defaultPackage: resolveDefaultPackage("business"),
  tenantSlug: process.env.NEXT_PUBLIC_TENANT_SLUG?.trim() || "",
  activeClientId: process.env.NEXT_PUBLIC_CLIENT_ID?.trim() || "designer-dresses",
  /**
   * Agency / platform sales WhatsApp contact for package purchase enquiries.
   * Intentionally separated from the demonstration fashion boutique's customer support number.
   */
  salesEnquiry: {
    agencyName: "WebBharari",
    whatsappNumber: process.env.NEXT_PUBLIC_SALES_WHATSAPP_NUMBER?.trim() || "+91 76202 23932",
    whatsappDigits: process.env.NEXT_PUBLIC_SALES_WHATSAPP_DIGITS?.trim() || "917620223932",
    email: process.env.NEXT_PUBLIC_SALES_EMAIL?.trim() || "webbharari@gmail.com",
  },
} as const;

export function isDemoMode(): boolean {
  return APP_CONFIG.mode === "demo";
}

export function isProductionMode(): boolean {
  return APP_CONFIG.mode === "production";
}
