import type { CategoryItem, HeroSlide, InstagramPost, OccasionItem, Product } from "@/types";

export type PackageType = "starter" | "business" | "premium";

export type AppMode = "demo" | "production";

export type IndustryType =
  | "clothing"
  | "fashion-boutique"
  | "jewellery"
  | "footwear"
  | "cosmetics"
  | "handbags"
  | "gifts"
  | "retail";

export type FeatureKey =
  | "standardHomepage"
  | "premiumHomepage"
  | "heroAnimations"
  | "gsapAnimations"
  | "productCatalogue"
  | "productDetails"
  | "categoryNavigation"
  | "megaMenu"
  | "productSearch"
  | "productFilters"
  | "productQuickView"
  | "wishlist"
  | "shoppingCart"
  | "whatsappEnquiry"
  | "whatsappOrdering"
  | "resellerEnquiries"
  | "instagramGallery"
  | "editorialBanner"
  | "occasionSection"
  | "aboutPage"
  | "contactPage"
  | "basicSeo"
  | "advancedSeo"
  | "customerAuth"
  | "adminDashboard"
  | "productManagement"
  | "categoryManagement"
  | "inventoryManagement"
  | "paymentGateway"
  | "orderManagement"
  | "orderTracking"
  | "salesAnalytics"
  | "couponManagement"
  | "websiteManagement";

export type StorefrontDesignVariant = "basic" | "premium" | "jewellery";

export type BusinessMode = "catalogue_only" | "catalogue_whatsapp" | "ecommerce";

export type JewelleryStyleMode = "both" | "luxury" | "fashion";

export interface JewelleryCraftPillar {
  badge: string;
  title: string;
  detail: string;
}

export interface JewelleryTemplateConfig {
  styleMode: JewelleryStyleMode;
  defaultActiveTab?: "luxury" | "fashion";
  showPrices?: boolean;
  isDemoCatalog?: boolean;
  heroEyebrow?: string;
  heroEyebrowMr?: string;
  luxuryHeroTitle?: string;
  luxuryHeroTitleMr?: string;
  luxuryHeroSubtitle?: string;
  luxuryHeroSubtitleMr?: string;
  luxuryHeroImage?: string;
  luxuryHeroAlt?: string;
  fashionHeroTitle?: string;
  fashionHeroTitleMr?: string;
  fashionHeroSubtitle?: string;
  fashionHeroSubtitleMr?: string;
  fashionHeroImage?: string;
  fashionHeroAlt?: string;
  atelierBannerEyebrow?: string;
  atelierBannerTitle?: string;
  atelierBannerSubtitle?: string;
  atelierBannerDescription?: string;
  atelierBannerDescriptionMr?: string;
  atelierBannerImage?: string;
  atelierBannerImageAlt?: string;
  craftsmanshipPillars?: JewelleryCraftPillar[];
}

export interface BrandColors {
  primary: string;
  primaryDeep: string;
  secondary: string;
  accent: string;
  accentLight: string;
  background: string;
  backgroundMuted: string;
  text: string;
  mutedText: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  colors: BrandColors;
}

export interface BrandConfig {
  businessName: string;
  businessNameMr?: string;
  shortName: string;
  logoTextTop: string;
  logoTextBottom: string;
  logoUrl?: string;
  faviconUrl: string;
  tagline: string;
  taglineMr?: string;
  description: string;
  descriptionMr?: string;
  industry: IndustryType;
  colors: BrandColors;
  typography: {
    displayFont: string;
    editorialFont: string;
    sansFont: string;
  };
  contact: {
    whatsappNumber: string;
    whatsappDigits: string;
    whatsappDefaultMessage: string;
    phoneNumber: string;
    email: string;
    address: string;
    locationLabel: string;
    businessHours: string;
  };
  social: {
    instagramHandle: string;
    instagramUrl: string;
    instagramNote: string;
    facebookUrl?: string;
    pinterestUrl?: string;
    youtubeUrl?: string;
  };
  currency: {
    code: string;
    symbol: string;
    locale: string;
  };
  homepage: {
    designVariant?: StorefrontDesignVariant;
    templateId?: string;
    templateVersion?: string;
    themeId?: string;
    businessMode?: BusinessMode;
    defaultLocale?: string;
    supportedLocales?: string[];
    overrideBindings?: Record<string, string>;
    jewelleryTemplate?: JewelleryTemplateConfig;
    announcements: string[];
    basicHero: {
      eyebrow: string;
      headline: string;
      subheadline: string;
      primaryCtaLabel: string;
      secondaryCtaLabel: string;
      heroImage: string;
      heroImageAlt: string;
    };
    premiumHero: {
      headlineLeft: string;
      headlineRight: string;
      supportingHeading: string;
      modelImage: string;
      modelImageAlt: string;
      promoBadgeLabel: string;
      promoHeadline: string;
      promoSubtext: string;
      promoThumbnailImage: string;
      promoThumbnailAlt: string;
      rotatingBadgeText: string;
      ctaLabel: string;
      ctaHref: string;
      description: string;
    };
    about: {
      eyebrow: string;
      heading: string;
      headingHighlight: string;
      paragraphs: string[];
      image: string;
      imageAlt: string;
    };
    editorialSlides: HeroSlide[];
    instagramPosts: InstagramPost[];
  };
  seo: {
    baseUrl: string;
    keywords: string[];
    ogImage: string;
  };
  policies: {
    shippingNote: string;
    returnNote: string;
    privacyNote: string;
    termsNote: string;
  };
  demoDisclaimer: string;
}

export interface ClientConfig {
  clientId: string;
  domain: string;
  purchasedPackage: PackageType;
  appMode: AppMode;
  brand: BrandConfig;
  categories: CategoryItem[];
  occasions: OccasionItem[];
  products: Product[];
}

export interface PackagePricing {
  oneTimePrice: number;
  oneTimeLabel: string;
  monthlyMaintenance: number;
  monthlyLabel: string;
  isStartingFrom?: boolean;
}

export interface PackageDefinition {
  id: PackageType;
  name: string;
  badge: string;
  tagline: string;
  targetBusiness: string;
  pricing: PackagePricing;
  highlights: string[];
  excludedNote: string;
  ctaPreviewLabel: string;
}

export interface BrandCustomizationOverride {
  businessName?: string;
  logoUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  backgroundColor?: string;
  tagline?: string;
  whatsappNumber?: string;
  instagramUrl?: string;
  presetId?: string;
}
