import type { CategoryItem, OccasionItem } from "@/types";

export const designerDressesCategories: CategoryItem[] = [
  {
    slug: "lehengas",
    title: "Designer Lehengas",
    subtitle: "Handcrafted heirloom flares & zardozi borders",
    image: "/images/categories/cat-lehengas.jpg",
    gridSpan: "tall",
  },
  {
    slug: "sarees",
    title: "Sarees",
    subtitle: "Pure Banarasi, organza & hand-embroidered drapes",
    image: "/images/categories/cat-sarees.jpg",
    gridSpan: "standard",
  },
  {
    slug: "anarkali-suits",
    title: "Anarkali Suits",
    subtitle: "Fluid silhouettes for timeless celebrations",
    image: "/images/categories/cat-anarkali.jpg",
    gridSpan: "standard",
  },
  {
    slug: "designer-gowns",
    title: "Designer Gowns",
    subtitle: "Contemporary couture with Indian artistry",
    image: "/images/categories/cat-gowns.jpg",
    gridSpan: "wide",
  },
  {
    slug: "sharara-sets",
    title: "Sharara Sets",
    subtitle: "Effortless movement & delicate gota craft",
    image: "/images/categories/cat-sharara.jpg",
    gridSpan: "standard",
  },
  {
    slug: "wedding-wear",
    title: "Wedding Wear",
    subtitle: "Bridal & trousseau ensembles made to remember",
    image: "/images/categories/cat-wedding.jpg",
    gridSpan: "tall",
  },
  {
    slug: "festive-wear",
    title: "Festive Wear",
    subtitle: "Luminous hues for poojas, sangeet & festivities",
    image: "/images/categories/cat-festive.jpg",
    gridSpan: "standard",
  },
  {
    slug: "party-wear",
    title: "Party Wear",
    subtitle: "Statement evening drapes & cocktail silhouettes",
    image: "/images/categories/cat-party.jpg",
    gridSpan: "standard",
  },
];

export const designerDressesOccasions: OccasionItem[] = [
  {
    slug: "wedding-celebrations",
    title: "Wedding Celebrations",
    eyebrow: "Bridal & Pheras",
    description: "Regal burgundy, crimson and antique gold ensembles crafted for grand vows.",
    image: "/images/occasions/occ-wedding.jpg",
    href: "/collections/wedding-wear",
  },
  {
    slug: "festive-moments",
    title: "Festive Moments",
    eyebrow: "Diwali & Pujas",
    description: "Sunlit Chanderi silks, mirror accents and effortless ethnic grace.",
    image: "/images/occasions/occ-festive.jpg",
    href: "/collections/festive-wear",
  },
  {
    slug: "engagement",
    title: "Engagement",
    eyebrow: "Ring Ceremony",
    description: "Soft rose, ivory pearls and luminous pastels tailored for intimate milestones.",
    image: "/images/occasions/occ-engagement.jpg",
    href: "/collections/lehengas",
  },
  {
    slug: "reception",
    title: "Reception",
    eyebrow: "Grand Evenings",
    description: "Sculpted champagne gowns and velvet silhouettes under evening chandeliers.",
    image: "/images/occasions/occ-reception.jpg",
    href: "/collections/designer-gowns",
  },
  {
    slug: "party-evening-wear",
    title: "Party & Evening Wear",
    eyebrow: "Cocktail & Sangeet",
    description: "Contemporary Indo-western drapes and shimmering cocktail statements.",
    image: "/images/occasions/occ-party.jpg",
    href: "/collections/party-wear",
  },
];
