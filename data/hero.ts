import { activeClientConfig } from "@/config/active-client";
import type { CategorySlug } from "@/types";

export interface HeroPromoConfig {
  badgeLabel: string;
  headline: string;
  subtext: string;
  thumbnailImage: string;
  thumbnailAlt: string;
  rotatingBadgeText: string;
}

export interface HeroCategoryStripItem {
  slug: CategorySlug;
  label: string;
  href: string;
  image: string;
  countLabel?: string;
}

const ph = activeClientConfig.brand.homepage.premiumHero;

export const heroConfig = {
  headlineLeft: ph.headlineLeft,
  headlineRight: ph.headlineRight,
  supportingHeading: ph.supportingHeading,
  modelImage: ph.modelImage,
  modelImageAlt: ph.modelImageAlt,
  promo: {
    badgeLabel: ph.promoBadgeLabel,
    headline: ph.promoHeadline,
    subtext: ph.promoSubtext,
    thumbnailImage: ph.promoThumbnailImage,
    thumbnailAlt: ph.promoThumbnailAlt,
    rotatingBadgeText: ph.rotatingBadgeText,
  } satisfies HeroPromoConfig,
  rightCta: {
    label: ph.ctaLabel,
    href: ph.ctaHref,
    description: ph.description,
  },
  bottomCategories: [
    {
      slug: "sarees",
      label: "SAREES",
      href: "/collections/sarees",
      image: "/images/categories/cat-sarees.jpg",
    },
    {
      slug: "lehengas",
      label: "LEHENGAS",
      href: "/collections/lehengas",
      image: "/images/categories/cat-lehengas.jpg",
    },
    {
      slug: "anarkali-suits",
      label: "ANARKALI SUITS",
      href: "/collections/anarkali-suits",
      image: "/images/categories/cat-anarkali.jpg",
    },
    {
      slug: "designer-gowns",
      label: "DESIGNER GOWNS",
      href: "/collections/designer-gowns",
      image: "/images/categories/cat-gowns.jpg",
    },
    {
      slug: "sharara-sets",
      label: "SHARARA SETS",
      href: "/collections/sharara-sets",
      image: "/images/categories/cat-sharara.jpg",
    },
    {
      slug: "festive-wear",
      label: "DUPATTAS",
      href: "/collections/festive-wear",
      image: "/images/hero/hero-2-accent.jpg",
    },
  ] satisfies HeroCategoryStripItem[],
};
