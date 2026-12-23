import type { FeatureKey, PackageType } from "@/types/platform";

export const FEATURE_LABELS: Record<FeatureKey, string> = {
  standardHomepage: "Standard Responsive Homepage",
  premiumHomepage: "Luxury Editorial Homepage",
  heroAnimations: "Cinematic Hero Animation",
  gsapAnimations: "GSAP Motion Timeline & Microinteractions",
  productCatalogue: "Product Catalogue & Collection Pages",
  productDetails: "Detailed Product Pages",
  categoryNavigation: "Category Navigation",
  megaMenu: "Desktop Collections Mega Menu",
  productSearch: "Instant Product Search Overlay",
  productFilters: "Collection Sorting & Filters",
  productQuickView: "Product Quick View Modal",
  wishlist: "Saved Wishlist (Browser Persistence)",
  shoppingCart: "Shopping Bag Drawer",
  whatsappEnquiry: "WhatsApp Product Enquiry",
  whatsappOrdering: "WhatsApp Bag Order Checkout",
  resellerEnquiries: "Wholesale & Reseller Lead Capture",
  instagramGallery: "Shop-the-Look Instagram Gallery",
  editorialBanner: "Editorial Campaign Parallax Banner",
  occasionSection: "Shop by Occasion Showcase",
  aboutPage: "Dedicated About Us Page",
  contactPage: "Dedicated Contact Page",
  basicSeo: "Basic SEO Metadata & Sitemap",
  advancedSeo: "Enhanced OpenGraph, Twitter & Rich Metadata",
  customerAuth: "Customer Registration & Login",
  adminDashboard: "Secure Admin Dashboard",
  productManagement: "Product Management (CRUD)",
  categoryManagement: "Category Management",
  inventoryManagement: "Inventory & Stock Management",
  paymentGateway: "Online Payment Gateway Integration",
  orderManagement: "Order Lifecycle Management",
  orderTracking: "Customer Order Tracking",
  salesAnalytics: "Sales & Revenue Analytics",
  couponManagement: "Coupon & Discount Management",
  websiteManagement: "Homepage & Brand CMS Controls",
};

const BASIC_FEATURES: FeatureKey[] = [
  "standardHomepage",
  "productCatalogue",
  "productDetails",
  "categoryNavigation",
  "whatsappEnquiry",
  "aboutPage",
  "contactPage",
  "basicSeo",
];

const PREMIUM_FEATURES: FeatureKey[] = [
  ...BASIC_FEATURES,
  "premiumHomepage",
  "heroAnimations",
  "gsapAnimations",
  "megaMenu",
  "productSearch",
  "productFilters",
  "productQuickView",
  "wishlist",
  "shoppingCart",
  "whatsappOrdering",
  "resellerEnquiries",
  "instagramGallery",
  "editorialBanner",
  "occasionSection",
  "advancedSeo",
];

const ADVANCED_FEATURES: FeatureKey[] = [
  ...PREMIUM_FEATURES,
  "customerAuth",
  "adminDashboard",
  "productManagement",
  "categoryManagement",
  "inventoryManagement",
  "paymentGateway",
  "orderManagement",
  "orderTracking",
  "salesAnalytics",
  "couponManagement",
  "websiteManagement",
];

export const PACKAGE_FEATURE_SETS: Record<PackageType, ReadonlySet<FeatureKey>> = {
  starter: new Set(BASIC_FEATURES),
  business: new Set(PREMIUM_FEATURES),
  premium: new Set(ADVANCED_FEATURES),
};

export function hasFeature(packageType: PackageType, feature: FeatureKey): boolean {
  return PACKAGE_FEATURE_SETS[packageType]?.has(feature) ?? false;
}

export function getPackageFeatures(packageType: PackageType): FeatureKey[] {
  return Array.from(PACKAGE_FEATURE_SETS[packageType] ?? []);
}
