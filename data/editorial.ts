import type { HeroSlide, InstagramPost } from "@/types";

export const heroSlides: HeroSlide[] = [
  {
    id: "campaign-royal-heritage",
    eyebrow: "THE ART OF ETHNIC ELEGANCE",
    headlineLine1: "Wear Elegance.",
    headlineLine2: "Own Every Occasion.",
    description:
      "Discover exquisite designer ensembles crafted for celebrations, weddings and unforgettable moments.",
    primaryCta: { label: "Explore Collection", href: "/collections/all" },
    secondaryCta: { label: "Discover New Arrivals", href: "/collections/new-arrivals" },
    mainImage: "/images/hero/hero-1-main.jpg",
    mainImageAlt:
      "Indian couture model wearing a deep burgundy embroidered designer lehenga in a sunlit palace courtyard",
    accentImage: "/images/hero/hero-1-accent.jpg",
    accentImageAlt:
      "Close-up of burgundy silk zardozi embroidery and champagne gold pearl detailing",
    accentCaption: "Burgundy Bridal Edit",
  },
  {
    id: "campaign-rose-anarkali",
    eyebrow: "THE ART OF ETHNIC ELEGANCE",
    headlineLine1: "Wear Elegance.",
    headlineLine2: "Own Every Occasion.",
    description:
      "Discover exquisite designer ensembles crafted for celebrations, weddings and unforgettable moments.",
    primaryCta: { label: "Explore Collection", href: "/collections/anarkali-suits" },
    secondaryCta: { label: "Discover New Arrivals", href: "/collections/new-arrivals" },
    mainImage: "/images/hero/hero-2-main.jpg",
    mainImageAlt:
      "Indian model in a flowing rose pink and champagne gold embroidered designer Anarkali gown",
    accentImage: "/images/hero/hero-2-accent.jpg",
    accentImageAlt:
      "Close-up detail of blush rose organza dupatta with gota patti and micro-sequin edging",
    accentCaption: "Festive Anarkali Edit",
  },
  {
    id: "campaign-emerald-banarasi",
    eyebrow: "THE ART OF ETHNIC ELEGANCE",
    headlineLine1: "Wear Elegance.",
    headlineLine2: "Own Every Occasion.",
    description:
      "Discover exquisite designer ensembles crafted for celebrations, weddings and unforgettable moments.",
    primaryCta: { label: "Explore Collection", href: "/collections/sarees" },
    secondaryCta: { label: "Discover New Arrivals", href: "/collections/new-arrivals" },
    mainImage: "/images/hero/hero-3-main.jpg",
    mainImageAlt:
      "Indian model draped in an emerald green and antique gold Banarasi silk designer saree",
    accentImage: "/images/hero/hero-3-accent.jpg",
    accentImageAlt: "Close-up of emerald silk saree pallu woven with antique gold zari border",
    accentCaption: "Signature Banarasi Sarees",
  },
];

export const brandHighlights = [
  {
    id: "collections",
    title: "Designer Ethnic Collections",
    detail: "Curated bridal, festive & couture silhouettes",
    icon: "sparkles" as const,
  },
  {
    id: "shipping",
    title: "Worldwide Shipping",
    detail: "Dispatched globally across 25+ destinations",
    icon: "globe" as const,
  },
  {
    id: "wholesale",
    title: "Wholesale Opportunities",
    detail: "Partner pricing for boutiques & resellers",
    icon: "briefcase" as const,
  },
  {
    id: "whatsapp",
    title: "WhatsApp Assistance",
    detail: "Personal styling & direct order support",
    icon: "message" as const,
  },
];

export const instagramPosts: InstagramPost[] = [
  {
    id: "ig-1",
    image: "/images/instagram/ig-1.jpg",
    alt: "Model twirling in a royal burgundy embroidered bridal lehenga in sunlit courtyard",
    caption: "Burgundy heirloom flare — sculpted for grand pheras and sangeet nights.",
    isReel: true,
    durationLabel: "0:18",
    linkedProductId: "dd-001",
    lookLabel: "Royal Burgundy Lehenga",
  },
  {
    id: "ig-2",
    image: "/images/instagram/ig-2.jpg",
    alt: "Close-up of emerald Banarasi silk saree pallu woven with antique gold zari border",
    caption: "Six yards of luminous Banarasi silk & hand-knotted tassels.",
    isReel: false,
    linkedProductId: "dd-008",
    lookLabel: "Emerald Banarasi Saree",
  },
  {
    id: "ig-3",
    image: "/images/instagram/ig-3.jpg",
    alt: "Model descending sandstone palace steps in a rose pink embroidered Anarkali",
    caption: "Soft rose silhouettes designed to move effortlessly from daylight to dusk.",
    isReel: true,
    durationLabel: "0:24",
    linkedProductId: "dd-002",
    lookLabel: "Rose Pink Anarkali",
  },
  {
    id: "ig-4",
    image: "/images/instagram/ig-4.jpg",
    alt: "Close-up of champagne gold zardozi embroidery and silk dupatta pleats",
    caption: "Up close with the champagne shimmer and delicate handwork.",
    isReel: false,
    linkedProductId: "dd-007",
    lookLabel: "Champagne Wedding Ensemble",
  },
  {
    id: "ig-5",
    image: "/images/instagram/ig-5.jpg",
    alt: "Model in an emerald festive couture gown beside warm evening lanterns",
    caption: "Evening cocktail poise in rich emerald silk and champagne accents.",
    isReel: true,
    durationLabel: "0:15",
    linkedProductId: "dd-003",
    lookLabel: "Emerald Festive Gown",
  },
  {
    id: "ig-6",
    image: "/images/instagram/ig-6.jpg",
    alt: "Model in midnight purple velvet bridal lehenga under sandstone palace arches",
    caption: "The Wedding Edit — timeless silhouettes for unforgettable vows.",
    isReel: false,
    linkedProductId: "dd-006",
    lookLabel: "Midnight Velvet Lehenga",
  },
];
