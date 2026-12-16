import type { FeatureKey, PackageDefinition, PackageType } from "@/types/platform";
import { hasFeature } from "@/config/features.config";

export const PACKAGE_EXCLUSION_NOTE =
  "Domain registration, paid infrastructure, payment gateway transaction fees and custom bespoke development are billed separately.";

export const PACKAGES_CONFIG: Record<PackageType, PackageDefinition> = {
  basic: {
    id: "basic",
    name: "Basic",
    badge: "Essential Storefront",
    tagline: "Fast, elegant boutique showcase with direct WhatsApp product enquiries.",
    targetBusiness: "Boutiques, home-run studios & local retail stores starting online",
    pricing: {
      oneTimePrice: 5000,
      oneTimeLabel: "₹5,000",
      monthlyMaintenance: 500,
      monthlyLabel: "₹500/month",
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
    ctaPreviewLabel: "Preview Basic",
  },
  premium: {
    id: "premium",
    name: "Premium",
    badge: "Most Popular",
    tagline: "Cinematic luxury campaign experience with GSAP motion, cart & search.",
    targetBusiness: "Growing fashion brands, couture labels & Instagram-first boutiques",
    pricing: {
      oneTimePrice: 10000,
      oneTimeLabel: "₹10,000",
      monthlyMaintenance: 750,
      monthlyLabel: "₹750/month",
    },
    highlights: [
      "All Basic package features",
      "Cinematic GSAP hero & scroll animations",
      "Mega menu, instant search & collection sorting",
      "Quick View modal, Wishlist & Shopping Bag",
      "WhatsApp bag ordering & Reseller lead modal",
      "Shop-the-Look Instagram gallery & Occasions",
      "Enhanced SEO & luxury microinteractions",
    ],
    excludedNote: PACKAGE_EXCLUSION_NOTE,
    ctaPreviewLabel: "Preview Premium",
  },
  advanced: {
    id: "advanced",
    name: "Advanced",
    badge: "Full Commerce Suite",
    tagline: "Complete admin dashboard, database, online checkout, inventory & analytics.",
    targetBusiness: "Established retail brands scaling multi-channel & online payments",
    pricing: {
      oneTimePrice: 25000,
      oneTimeLabel: "Starting from ₹25,000",
      monthlyMaintenance: 1500,
      monthlyLabel: "₹1,500/month",
      isStartingFrom: true,
    },
    highlights: [
      "All Premium package features",
      "Secure admin dashboard & role-based access",
      "Database integration & customer login/tracking",
      "Product, category & live inventory management",
      "Order lifecycle management & sales analytics",
      "Online payment gateway & coupon engine",
      "Dynamic homepage & banner content management",
    ],
    excludedNote: PACKAGE_EXCLUSION_NOTE,
    ctaPreviewLabel: "Preview Advanced",
  },
};

export const PACKAGE_ORDER: PackageType[] = ["basic", "premium", "advanced"];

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
  if (pkg === "basic" && row.basicText) return row.basicText;
  if (pkg === "premium" && row.premiumText) return row.premiumText;
  if (pkg === "advanced" && row.advancedText) return row.advancedText;
  if (row.feature) return hasFeature(pkg, row.feature);
  return false;
}
