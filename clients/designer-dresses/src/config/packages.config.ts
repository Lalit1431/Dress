import type { FeatureKey, PackageDefinition, PackageType } from "@/types/platform";
import type { CanonicalPackageMeta } from "@shared/contracts/packages";
import { hasFeature } from "@/config/features.config";

const PACKAGE_META: Record<PackageType, CanonicalPackageMeta> = {
  starter: { id: "starter", name: "Starter", badge: "Small Businesses" },
  business: { id: "business", name: "Business", badge: "Recommended" },
  premium: { id: "premium", name: "Premium", badge: "Full Commerce Suite" },
};

export const PACKAGE_EXCLUSION_NOTE =
  "Domain registration, paid infrastructure, payment gateway transaction fees and custom bespoke development are billed separately.";

export const PACKAGES_CONFIG: Record<PackageType, PackageDefinition> = {
  starter: {
    id: PACKAGE_META.starter.id,
    name: PACKAGE_META.starter.name,
    badge: PACKAGE_META.starter.badge,
    tagline: "Fast, elegant boutique showcase with direct WhatsApp product enquiries.",
    targetBusiness: "Boutiques, home-run studios & local retail stores starting online",
    pricing: {
      oneTimePrice: 2999,
      oneTimeLabel: "₹2,999",
      monthlyMaintenance: 200,
      monthlyLabel: "₹200/month · 3 months free",
    },
    highlights: [
      "Professional mobile-responsive design",
      "Standard homepage & category navigation",
      "Product catalogue & detailed product pages",
      "Direct WhatsApp product enquiry",
      "About Us & Contact Us pages",
      "Social media integration & Basic SEO",
      "Free static hosting & SSL compatible",
    ],
    excludedNote: PACKAGE_EXCLUSION_NOTE,
    ctaPreviewLabel: "Preview Starter",
  },
  business: {
    id: PACKAGE_META.business.id,
    name: PACKAGE_META.business.name,
    badge: PACKAGE_META.business.badge,
    tagline: "Cinematic luxury campaign experience with GSAP motion, cart & search.",
    targetBusiness: "Growing fashion brands, couture labels & Instagram-first boutiques",
    pricing: {
      oneTimePrice: 5999,
      oneTimeLabel: "₹5,999",
      monthlyMaintenance: 400,
      monthlyLabel: "₹400/month · 3 months free",
    },
    highlights: [
      "All Starter package features",
      "Cinematic GSAP hero & scroll animations",
      "Mega menu, instant search & collection sorting",
      "Quick View modal, Wishlist & Shopping Bag",
      "WhatsApp bag ordering & Reseller lead modal",
      "Shop-the-Look Instagram gallery & Occasions",
      "Enhanced SEO & luxury microinteractions",
    ],
    excludedNote: PACKAGE_EXCLUSION_NOTE,
    ctaPreviewLabel: "Preview Business",
  },
  premium: {
    id: PACKAGE_META.premium.id,
    name: PACKAGE_META.premium.name,
    badge: PACKAGE_META.premium.badge,
    tagline: "Complete admin dashboard, database, online checkout, inventory & analytics.",
    targetBusiness: "Established retail brands scaling multi-channel & online payments",
    pricing: {
      oneTimePrice: 9999,
      oneTimeLabel: "₹9,999",
      monthlyMaintenance: 600,
      monthlyLabel: "₹600/month · 3 months free",
    },
    highlights: [
      "All Business package features",
      "Secure admin dashboard & role-based access",
      "Database integration & customer login/tracking",
      "Product, category & live inventory management",
      "Order lifecycle management & sales analytics",
      "Online payment gateway & coupon engine",
      "Dynamic homepage & banner content management",
    ],
    excludedNote: PACKAGE_EXCLUSION_NOTE,
    ctaPreviewLabel: "Preview Premium",
  },
};

export const PACKAGE_ORDER: PackageType[] = ["starter", "business", "premium"];

export interface ComparisonMatrixRow {
  label: string;
  feature?: FeatureKey;
  category: "Storefront & UX" | "Shopping & Conversion" | "Commerce & Operations" | "Platform & Hosting";
  basicText?: string;
  premiumText?: string;
  advancedText?: string;
}

export const PACKAGE_COMPARISON_ROWS: ComparisonMatrixRow[] = [
  {
    label: "Mobile Responsive Storefront",
    feature: "standardHomepage",
    category: "Storefront & UX",
  },
  {
    label: "Luxury Editorial Homepage & Occasions",
    feature: "premiumHomepage",
    category: "Storefront & UX",
  },
  {
    label: "Cinematic GSAP Hero & Microinteractions",
    feature: "gsapAnimations",
    category: "Storefront & UX",
  },
  {
    label: "Collections Mega Menu & Instagram Gallery",
    feature: "instagramGallery",
    category: "Storefront & UX",
  },
  {
    label: "Product Catalogue & Detail Pages",
    feature: "productCatalogue",
    category: "Shopping & Conversion",
  },
  {
    label: "WhatsApp Product Enquiry",
    feature: "whatsappEnquiry",
    category: "Shopping & Conversion",
  },
  {
    label: "Instant Search & Collection Sorting",
    feature: "productSearch",
    category: "Shopping & Conversion",
  },
  {
    label: "Quick View, Wishlist & Shopping Bag",
    feature: "shoppingCart",
    category: "Shopping & Conversion",
  },
  {
    label: "WhatsApp Bag Ordering & Wholesale Lead Modal",
    feature: "resellerEnquiries",
    category: "Shopping & Conversion",
  },
  {
    label: "Customer Accounts & Order Tracking",
    feature: "customerAuth",
    category: "Commerce & Operations",
    advancedText: "Included (Demo Preview in Demo Mode)",
  },
  {
    label: "Admin Dashboard (Products, Categories, Inventory)",
    feature: "adminDashboard",
    category: "Commerce & Operations",
    advancedText: "Included (Interactive Demo Preview)",
  },
  {
    label: "Order Management, Coupons & Sales Analytics",
    feature: "salesAnalytics",
    category: "Commerce & Operations",
    advancedText: "Included (Interactive Demo Preview)",
  },
  {
    label: "Online Payment Gateway Integration",
    feature: "paymentGateway",
    category: "Commerce & Operations",
    advancedText: "Production Add-on (Gateway fees separate)",
  },
  {
    label: "SEO & Sitemap",
    category: "Platform & Hosting",
    basicText: "Basic SEO",
    premiumText: "Enhanced SEO",
    advancedText: "Enhanced SEO + Dynamic Metadata",
  },
  {
    label: "Hosting Compatibility",
    category: "Platform & Hosting",
    basicText: "Free Static / Cloudflare Pages",
    premiumText: "Cloudflare Pages / Vercel",
    advancedText: "Cloudflare Workers / VPS + Database",
  },
];

export function formatPackageINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getRowAvailability(row: ComparisonMatrixRow, pkg: PackageType): string | boolean {
  if (pkg === "starter" && row.basicText) return row.basicText;
  if (pkg === "business" && row.premiumText) return row.premiumText;
  if (pkg === "premium" && row.advancedText) return row.advancedText;
  if (row.feature) return hasFeature(pkg, row.feature);
  return false;
}
