import { APP_CONFIG } from "@/config/app.config";
import { TEMPLATE_METADATA_REGISTRY } from "@/lib/templates/metadata";
import type { PackageType } from "@/types/platform";

export type PlatformIndustryFilter =
  | "all"
  | "fashion"
  | "jewellery"
  | "restaurant"
  | "real-estate"
  | "salon-spa"
  | "healthcare"
  | "education"
  | "professional-services";

export interface PlatformTemplateShowcaseItem {
  id: string;
  registryTemplateId?: string;
  name: string;
  nameMr: string;
  category: Exclude<PlatformIndustryFilter, "all">;
  categoryLabel: string;
  categoryLabelMr: string;
  status: "available" | "coming_soon";
  demoPath?: string;
  demoTemplateParam?: "fashion" | "jewellery";
  defaultThemePresetId?: string;
  desktopImage: string;
  mobileImage: string;
  shortDescription: string;
  shortDescriptionMr: string;
  features: string[];
  featuresMr: string[];
  supportedPackages: PackageType[];
  languages: readonly string[];
}

export interface PlatformUpcomingCategory {
  id: Exclude<PlatformIndustryFilter, "all" | "fashion" | "jewellery">;
  name: string;
  nameMr: string;
  description: string;
  descriptionMr: string;
  iconName: "utensils" | "building" | "scissors" | "stethoscope" | "graduation-cap" | "briefcase";
}

export const PLATFORM_BRAND = {
  name: "WebBharari",
  shortMark: "WB",
  domain: "webbharari.in",
  email: "webbharari@gmail.com",
  instagramUrl: "https://www.instagram.com/webbharari/",
  instagramHandle: "@webbharari",
  colors: {
    primary: "#102544",
    accent: "#FF7900",
    accentHover: "#E06A00",
    lightBg: "#FFFFFF",
    darkBg: "#0B1220",
  },
  assets: {
    logoSvg: "/branding/logo.svg",
    logoHorizontalSvg: "/branding/logo-horizontal.svg",
    logoHorizontalPng: "/branding/logo-horizontal.png",
    logoDarkSvg: "/branding/logo-dark.svg",
    logoDarkPng: "/branding/logo-dark.png",
    logoWhiteSvg: "/branding/logo-white.svg",
    appIconSvg: "/branding/app-icon.svg",
    appIconPng: "/branding/app-icon.png",
    faviconIco: "/branding/favicon.ico",
    favicon16: "/branding/favicon-16.png",
    favicon32: "/branding/favicon-32.png",
    favicon48: "/branding/favicon-48.png",
    favicon180: "/branding/favicon-180.png",
    favicon192: "/branding/favicon-192.png",
    favicon512: "/branding/favicon-512.png",
    ogImage: "/branding/logo-dark.png",
  },
} as const;

function resolvePlatformBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "development") {
    return "http://localhost:3000";
  }
  return `https://${PLATFORM_BRAND.domain}`;
}

export const PLATFORM_AGENCY_CONFIG = {
  brandName: process.env.NEXT_PUBLIC_AGENCY_NAME?.trim() || APP_CONFIG.salesEnquiry.agencyName,
  shortMark: PLATFORM_BRAND.shortMark,
  domain: PLATFORM_BRAND.domain,
  whatsappNumber: APP_CONFIG.salesEnquiry.whatsappNumber,
  whatsappDigits: APP_CONFIG.salesEnquiry.whatsappDigits,
  email: APP_CONFIG.salesEnquiry.email,
  phone: process.env.NEXT_PUBLIC_AGENCY_PHONE?.trim() || APP_CONFIG.salesEnquiry.whatsappNumber,
  cityLabel: process.env.NEXT_PUBLIC_AGENCY_CITY?.trim() || "Pune, Maharashtra, India",
  enquiryEndpoint: process.env.NEXT_PUBLIC_ENQUIRY_ENDPOINT?.trim() || "",
  seo: {
    title: `${process.env.NEXT_PUBLIC_AGENCY_NAME?.trim() || APP_CONFIG.salesEnquiry.agencyName} — Multi-Business Website Builder & Agency Platform`,
    description:
      "Launch a fast, mobile-first business website tailored to your brand. Preview live industry templates, compare Basic, Premium & Advanced packages, and launch on Cloudflare infrastructure.",
    baseUrl: resolvePlatformBaseUrl(),
  },
  social: {
    instagramUrl: PLATFORM_BRAND.instagramUrl,
    instagramHandle: PLATFORM_BRAND.instagramHandle,
  },
} as const;

/**
 * Available templates mapped directly from `TEMPLATE_METADATA_REGISTRY` without
 * creating a disconnected shadow registry. Unbuilt custom templates remain explicitly
 * flagged as `coming_soon` with zero broken demo links.
 */
export const PLATFORM_TEMPLATE_SHOWCASE: PlatformTemplateShowcaseItem[] = [
  {
    id: "designer-dresses",
    registryTemplateId: "fashion-couture",
    name: "Designer Dresses",
    nameMr: "डिझायनर ड्रेसेस (फॅशन)",
    category: "fashion",
    categoryLabel: "Fashion & Boutique",
    categoryLabelMr: "फॅशन आणि बुटीक",
    status: "available",
    demoPath: "/demo/designer-dresses",
    demoTemplateParam: "fashion",
    defaultThemePresetId: "burgundy-gold",
    desktopImage: "/images/platform/designer-dresses-desktop.png",
    mobileImage: "/images/platform/designer-dresses-mobile.png",
    shortDescription:
      "Ivory, burgundy and champagne gold editorial couture storefront with GSAP hero motion, collection filtering, wishlist, shopping bag and WhatsApp ordering.",
    shortDescriptionMr:
      "आयव्हरी, बरगंडी आणि शॅम्पेन गोल्ड रंगातील लक्झरी फॅशन वेबसाइट — सिनेमॅटिक GSAP अ‍ॅनिमेशन, कॅटलॉग फिल्टर्स, विशलिस्ट, कार्ट आणि WhatsApp ऑर्डरिंगसह.",
    features: ["GSAP Editorial Hero", "Product Catalogue", "Cart & WhatsApp Order"],
    featuresMr: ["GSAP सिनेमॅटिक हिरो", "उत्पादन कॅटलॉग", "कार्ट आणि WhatsApp ऑर्डर"],
    supportedPackages: ["basic", "premium", "advanced"],
    languages: TEMPLATE_METADATA_REGISTRY["fashion-couture"].supportedLocales,
  },
  {
    id: "jewellery-maison",
    registryTemplateId: "jewellery-maison",
    name: "Jewellery Maison",
    nameMr: "ज्वेलरी मेझॉन (सुवर्ण व फॅशन)",
    category: "jewellery",
    categoryLabel: "Jewellery (Luxury & Fashion)",
    categoryLabelMr: "ज्वेलरी (सोने, हिरे आणि इमिटेशन)",
    status: "available",
    demoPath: "/demo/jewellery-maison",
    demoTemplateParam: "jewellery",
    defaultThemePresetId: "jewellery-ivory-emerald-gold",
    desktopImage: "/images/platform/jewellery-maison-desktop.png",
    mobileImage: "/images/platform/jewellery-maison-mobile.png",
    shortDescription:
      "Dual-line luxury (Gold, Diamond, Bridal) and fashion (Artificial, Oxidised, Western) showroom featuring emerald-ivory-gold aesthetics and EN/मराठी support.",
    shortDescriptionMr:
      "सोने, हिरे व वधू दागिने आणि ऑक्सिडाइज्ड-वेस्टर्न ज्वेलरीसाठी स्वतंत्र लक्झरी शोरूम डिझाइन — इंग्रजी आणि मराठी सपोर्टसह.",
    features: ["Luxury & Fashion Modes", "EN / मराठी Ready", "WhatsApp Enquiry"],
    featuresMr: ["लक्झरी व फॅशन मोड", "EN / मराठी सपोर्ट", "WhatsApp चौकशी"],
    supportedPackages: ["basic", "premium", "advanced"],
    languages: TEMPLATE_METADATA_REGISTRY["jewellery-maison"].supportedLocales,
  },
  {
    id: "basic-essential",
    registryTemplateId: "basic-essential",
    name: "Essential Storefront",
    nameMr: "इसेन्शियल स्टोअरफ्रंट (बेसिक)",
    category: "fashion",
    categoryLabel: "Retail & Boutique Showcase",
    categoryLabelMr: "रिटेल आणि बुटीक शोकेस",
    status: "available",
    demoPath: "/demo/basic-essential",
    demoTemplateParam: "fashion",
    defaultThemePresetId: "modern-monochrome",
    desktopImage: "/images/platform/basic-essential-desktop.png",
    mobileImage: "/images/platform/basic-essential-mobile.png",
    shortDescription:
      "Clean, lightweight static-friendly catalogue storefront engineered for fast loading, clear categories and instant WhatsApp product enquiries.",
    shortDescriptionMr:
      "जलद लोडिंग आणि स्वच्छ मांडणीसह छोटे व्यवसाय व स्थानिक दुकानदारांसाठी तयार केलेली कॅटलॉग वेबसाइट — थेट WhatsApp चौकशी सुविधेसह.",
    features: ["Fast Static Load", "Clean Catalogue Grid", "Direct WhatsApp CTA"],
    featuresMr: ["वेगवान लोडिंग", "स्वच्छ कॅटलॉग मांडणी", "थेट WhatsApp बटण"],
    supportedPackages: ["basic", "premium", "advanced"],
    languages: TEMPLATE_METADATA_REGISTRY["basic-essential"].supportedLocales,
  },
  {
    id: "shine-bridal-jewellery",
    name: "Shine Bridal Jewellery",
    nameMr: "शाइन ब्रायडल ज्वेलरी (कस्टम)",
    category: "jewellery",
    categoryLabel: "Maharashtrian Bridal Jewellery",
    categoryLabelMr: "मराठमोळे वधू दागिने",
    status: "coming_soon",
    desktopImage: "/images/jewellery/hero-luxury-bridal.jpg",
    mobileImage: "/images/jewellery/cat-bridal-jewellery.jpg",
    shortDescription:
      "Bespoke maroon and royal gold Maharashtrian bridal custom template scheduled for Phase H5 onboarding.",
    shortDescriptionMr:
      "पारंपारिक महाराष्ट्रीयन वधू दागिन्यांसाठी मरून आणि राजेशाही सोनेरी थीमचे खास कस्टम डिझाइन (आगामी फेज H5).",
    features: ["Custom Bridal Layout", "EN / मराठी Built-In", "Catalogue + WhatsApp"],
    featuresMr: ["कस्टम वधू मांडणी", "EN / मराठी भाषा", "कॅटलॉग + WhatsApp"],
    supportedPackages: ["basic", "premium", "advanced"],
    languages: ["en", "mr"],
  },
];

export const PLATFORM_UPCOMING_CATEGORIES: PlatformUpcomingCategory[] = [
  {
    id: "restaurant",
    name: "Restaurant & Cafe",
    nameMr: "रेस्टॉरंट आणि कॅफे",
    description: "Digital menu & table enquiry",
    descriptionMr: "डिजिटल मेनू आणि टेबल चौकशी",
    iconName: "utensils",
  },
  {
    id: "real-estate",
    name: "Real Estate",
    nameMr: "रिअल इस्टेट",
    description: "Property listings & site visit leads",
    descriptionMr: "प्रॉपर्टी यादी आणि साइट व्हिजिट लीड्स",
    iconName: "building",
  },
  {
    id: "salon-spa",
    name: "Salon & Spa",
    nameMr: "सलून आणि स्पा",
    description: "Service rate card & WhatsApp booking",
    descriptionMr: "सेवा दरपत्रक आणि WhatsApp बुकिंग",
    iconName: "scissors",
  },
  {
    id: "healthcare",
    name: "Healthcare & Clinics",
    nameMr: "आरोग्य आणि क्लिनिक्स",
    description: "Doctor profiles & patient enquiries",
    descriptionMr: "डॉक्टर माहिती आणि अपॉइंटमेंट चौकशी",
    iconName: "stethoscope",
  },
  {
    id: "education",
    name: "Education & Coaching",
    nameMr: "शिक्षण आणि क्लासेस",
    description: "Courses, batches & admission enquiries",
    descriptionMr: "कोर्सेस, बॅचेस आणि प्रवेश चौकशी",
    iconName: "graduation-cap",
  },
  {
    id: "professional-services",
    name: "Professional Services",
    nameMr: "व्यावसायिक सेवा",
    description: "Consultancies, CA firms & studios",
    descriptionMr: "सल्लागार, सीए आणि सेवा फर्म",
    iconName: "briefcase",
  },
];

export function buildPlatformEnquiryWhatsAppUrl(params: {
  fullName: string;
  businessName: string;
  category: string;
  phone: string;
  email: string;
  templateName: string;
  planName: string;
  message: string;
}): string {
  const lines = [
    `Hello ${PLATFORM_AGENCY_CONFIG.brandName}, I want to enquire about building a business website:`,
    `- Name: ${params.fullName}`,
    `- Business: ${params.businessName} (${params.category})`,
    `- Phone/WhatsApp: ${params.phone}`,
    `- Email: ${params.email}`,
    `- Template: ${params.templateName}`,
    `- Preferred Plan: ${params.planName}`,
    params.message ? `- Requirements: ${params.message}` : undefined,
  ].filter(Boolean);

  return `https://wa.me/${PLATFORM_AGENCY_CONFIG.whatsappDigits}?text=${encodeURIComponent(
    lines.join("\n")
  )}`;
}
