import type { CategoryItem, OccasionItem } from "@/types";

export const demoJewelleryCategories: CategoryItem[] = [
  {
    slug: "gold-jewellery",
    title: "Gold Jewellery",
    subtitle: "Luxury · 22K Hallmarked Heritage Temple & Solid Gold",
    image: "/images/jewellery/cat-gold-jewellery.jpg",
    gridSpan: "tall",
  },
  {
    slug: "diamond-jewellery",
    title: "Diamond Jewellery",
    subtitle: "Luxury · IGI Certified VVS-EF Solitaires & Cocktail Suites",
    image: "/images/jewellery/cat-diamond-jewellery.jpg",
    gridSpan: "standard",
  },
  {
    slug: "bridal-jewellery",
    title: "Bridal Jewellery",
    subtitle: "Luxury · Uncut Polki, Jadau Kundan & Royal Wedding Haars",
    image: "/images/jewellery/cat-bridal-jewellery.jpg",
    gridSpan: "wide",
  },
  {
    slug: "artificial-jewellery",
    title: "Artificial Jewellery",
    subtitle: "Fashion · Featherlight AD Kundan & Pearl Festive Sets",
    image: "/images/jewellery/cat-artificial-jewellery.jpg",
    gridSpan: "standard",
  },
  {
    slug: "oxidised-jewellery",
    title: "Oxidised Jewellery",
    subtitle: "Fashion · Antique Silver-Finish Tribal & Festive Craft",
    image: "/images/jewellery/cat-oxidised-jewellery.jpg",
    gridSpan: "standard",
  },
  {
    slug: "western-jewellery",
    title: "Western Jewellery",
    subtitle: "Fashion · 18K Vermeil Hoops, Baroque Pearls & Minimal Chains",
    image: "/images/jewellery/cat-western-jewellery.jpg",
    gridSpan: "wide",
  },
];

export const demoJewelleryOccasions: OccasionItem[] = [
  {
    slug: "wedding-celebrations",
    title: "Royal Bridal & Pheras",
    eyebrow: "Heirloom Polki & 22K Gold",
    description:
      "Statement bridal chokers, rani haars and maang tikkas proportioned for silk lehengas and sarees.",
    image: "/images/jewellery/cat-bridal-jewellery.jpg",
    href: "/collections/bridal-jewellery",
  },
  {
    slug: "engagement",
    title: "Diamond Solitaire Soirée",
    eyebrow: "Certified Diamond Suites",
    description:
      "Luminous solitaire pendants, emerald-halo rings and tennis bracelets crafted for milestone rings.",
    image: "/images/jewellery/cat-diamond-jewellery.jpg",
    href: "/collections/diamond-jewellery",
  },
  {
    slug: "festive-moments",
    title: "Festive Kundan & Temple",
    eyebrow: "Heirloom & Featherlight",
    description:
      "Antique 22K gold haars and lightweight AD kundan chandbalis designed from Navratri to Diwali.",
    image: "/images/jewellery/cat-artificial-jewellery.jpg",
    href: "/collections/artificial-jewellery",
  },
  {
    slug: "reception",
    title: "Oxidised Heritage Edit",
    eyebrow: "Artisanal Silver Craft",
    description:
      "Hand-burnished ghungroo jhumkas, tribal haslis and sculptural cuffs for sangeet & ethnic chic.",
    image: "/images/jewellery/cat-oxidised-jewellery.jpg",
    href: "/collections/oxidised-jewellery",
  },
  {
    slug: "party-evening-wear",
    title: "Contemporary Western",
    eyebrow: "Sculptural Everyday",
    description:
      "Herringbone gold chains, baroque pearl drops and geometric cocktail rings for effortless polish.",
    image: "/images/jewellery/cat-western-jewellery.jpg",
    href: "/collections/western-jewellery",
  },
];
