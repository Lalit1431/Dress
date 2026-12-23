export * from "./platform";

import type { PublicCustomFieldValue } from "../extensions/types";

export type CategorySlug = string;

export type OccasionSlug = string;

export interface ProductColorSwatch {
  name: string;
  hex: string;
}

export interface Product {
  id: string;
  slug: string;
  code: string;
  name: string;
  nameMr?: string;
  category: string;
  categoryMr?: string;
  categorySlug: CategorySlug;
  occasion: OccasionSlug[];
  price: number;
  originalPrice?: number;
  hidePrice?: boolean;
  isDemoPrice: boolean;
  isDemoAsset?: boolean;
  isNewArrival?: boolean;
  isBestSeller?: boolean;
  isTrending?: boolean;
  jewelleryLine?: "luxury" | "fashion";
  metalPurity?: string;
  shortDescription: string;
  shortDescriptionMr?: string;
  craftDetails: string[];
  fabric: string;
  deliveryNote: string;
  videoUrl?: string;
  images: [string, ...string[]];
  colors: ProductColorSwatch[];
  sizes: string[];
  publicCustomFields?: PublicCustomFieldValue[];
}

export interface CategoryItem {
  slug: CategorySlug;
  title: string;
  titleMr?: string;
  subtitle: string;
  subtitleMr?: string;
  image: string;
  gridSpan: "tall" | "wide" | "standard";
}

export interface OccasionItem {
  slug: OccasionSlug;
  title: string;
  eyebrow: string;
  description: string;
  image: string;
  href: string;
}

export interface HeroSlide {
  id: string;
  eyebrow: string;
  headlineLine1: string;
  headlineLine2: string;
  description: string;
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  mainImage: string;
  mainImageAlt: string;
  accentImage: string;
  accentImageAlt: string;
  accentCaption: string;
}

export interface InstagramPost {
  id: string;
  image: string;
  alt: string;
  caption: string;
  isReel: boolean;
  durationLabel?: string;
  linkedProductId: string;
  lookLabel: string;
}

export interface CartItem {
  key: string; // `${productId}__${size}__${colorName}`
  productId: string;
  slug: string;
  code: string;
  name: string;
  category: string;
  image: string;
  price: number;
  size: string;
  color: ProductColorSwatch;
  quantity: number;
}

export interface ResellerEnquiryPayload {
  fullName: string;
  businessName: string;
  mobileNumber: string;
  email: string;
  city: string;
  country: string;
  businessType: string;
  expectedQuantity: string;
  message: string;
}
