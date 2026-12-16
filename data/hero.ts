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

export const heroConfig = {
  headlineLeft: "TRADITION",
  headlineRight: "MODERN",
  supportingHeading: "DESIGNER ETHNIC WEAR",
  modelImage: "/images/hero/hero-model-cutout.webp",
  modelImageAlt:
    "Indian couture fashion model wearing a royal burgundy embroidered bridal lehenga with antique gold zardozi work",
  promo: {
    badgeLabel: "COUTURE",
    headline: "NEW SEASON",
    subtext: "On Signature Bridal & Festive Collections",
    thumbnailImage: "/images/hero/hero-1-accent.jpg",
    thumbnailAlt: "Burgundy zardozi embroidery and antique kundan detail",
    rotatingBadgeText: "EXPLORE OUR COLLECTION • DESIGNER DRESSES • ",
  } satisfies HeroPromoConfig,
  rightCta: {
    label: "Explore Collection",
    href: "/collections/all",
    description:
      "Designer Indian outfits crafted for unforgettable celebrations. From regal bridal lehengas to timeless sarees, discover intricate artistry, refined fabrics and modern ethnic silhouettes.",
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
