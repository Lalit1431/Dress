export const PLATFORM_BRAND = {
  name: "WebBharari",
  shortName: "WebBharari",
  tagline: "Launch Your Business Website — In Minutes.",
  supportEmail: "hello@webbharari.in",
  whatsappNumber: "+91 7620223932",
  whatsappDigits: "917620223932",
  locationLabel: "Pune, Maharashtra, India",
  assets: {
    appIconSvg: "/branding/app-icon.svg",
    logoHorizontalSvg: "/branding/logo-horizontal.svg",
    logoDarkSvg: "/branding/logo-dark.svg",
    logoWhiteSvg: "/branding/logo-white.svg",
  },
} as const;

export const PLATFORM_AGENCY_CONFIG = {
  agencyName: "WebBharari",
  supportEmail: "hello@webbharari.in",
} as const;

export const APP_CONFIG = {
  mode: process.env.NEXT_PUBLIC_APP_MODE === "production" ? "production" : "demo",
  salesEnquiry: {
    agencyName: "WebBharari",
    whatsappNumber: "+91 7620223932",
    whatsappDigits: "917620223932",
    supportEmail: "hello@webbharari.in",
  },
} as const;

export function isProductionMode(): boolean {
  return APP_CONFIG.mode === "production";
}
