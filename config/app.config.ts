import type { AppMode, PackageType } from "@/types/platform";

function resolveAppMode(): AppMode {
  const raw = process.env.NEXT_PUBLIC_APP_MODE?.trim().toLowerCase();
  return raw === "production" ? "production" : "demo";
}

function resolveDefaultPackage(fallback: PackageType = "premium"): PackageType {
  const raw = process.env.NEXT_PUBLIC_DEFAULT_PACKAGE?.trim().toLowerCase();
  if (raw === "basic" || raw === "premium" || raw === "advanced") {
    return raw;
  }
  return fallback;
}

export const APP_CONFIG = {
  mode: resolveAppMode(),
  defaultPackage: resolveDefaultPackage("premium"),
  activeClientId: process.env.NEXT_PUBLIC_CLIENT_ID?.trim() || "designer-dresses",
  /**
   * Agency / platform sales WhatsApp contact for package purchase enquiries.
   * Intentionally separated from the demonstration fashion boutique's customer support number.
   */
  salesEnquiry: {
    agencyName: "Atelier Commerce Studio",
    whatsappNumber: process.env.NEXT_PUBLIC_SALES_WHATSAPP_NUMBER?.trim() || "+91 9000000000",
    whatsappDigits: process.env.NEXT_PUBLIC_SALES_WHATSAPP_DIGITS?.trim() || "919000000000",
    email: process.env.NEXT_PUBLIC_SALES_EMAIL?.trim() || "sales@ateliercommerce.example",
  },
} as const;

export function isDemoMode(): boolean {
  return APP_CONFIG.mode === "demo";
}

export function isProductionMode(): boolean {
  return APP_CONFIG.mode === "production";
}
