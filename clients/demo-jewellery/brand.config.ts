import type { BrandConfig } from "@/types/platform";
import { designerDressesBrand } from "@/clients/designer-dresses/brand.config";

export const demoJewelleryBrand: BrandConfig = {
  ...designerDressesBrand,
  businessName: "Zaveri Heritage Jewels",
  shortName: "Zaveri Heritage",
  logoTextTop: "ZAVERI HERITAGE",
  logoTextBottom: "Jewels & Couture",
  tagline: "Heirloom Bridal Adornments & Couture Pairings",
  description:
    "Handcrafted kundan, polki and antique gold bridal jewellery curated alongside royal reception couture ensembles.",
  industry: "jewellery",
  colors: {
    primary: "#1D3557",
    primaryDeep: "#102038",
    secondary: "#D8E2EE",
    accent: "#C79C4E",
    accentLight: "#DFBE7D",
    background: "#F8F9FB",
    backgroundMuted: "#EEF1F6",
    text: "#1C2331",
    mutedText: "#636E7F",
  },
  contact: {
    whatsappNumber: "+91 9811122334",
    whatsappDigits: "919811122334",
    whatsappDefaultMessage:
      "Hello Zaveri Heritage Jewels, I would like private salon consultation details.",
    phoneNumber: "+91 9811122334",
    email: "salon@zaveriheritage.example",
    address: "Johari Bazaar & South Extension, India",
    locationLabel: "Jaipur · New Delhi · Worldwide Insured Shipping",
    businessHours: "Mon – Sat · 11:00 AM – 8:00 PM IST",
  },
  social: {
    instagramHandle: "@zaveri_heritage_jewels",
    instagramUrl: "https://www.instagram.com/",
    instagramNote: "Bridal polki & royal wedding archive",
  },
  homepage: {
    ...designerDressesBrand.homepage,
    announcements: [
      "Certified Polki & Antique Gold Collections",
      "Private Bridal Salon Appointments on WhatsApp",
      "Insured Worldwide Delivery",
    ],
    basicHero: {
      eyebrow: "Zaveri Heritage Salon",
      headline: "Heirloom Craftsmanship for Royal Celebrations",
      subheadline:
        "Discover signature bridal ensembles and heirloom kundan pairings crafted for timeless wedding moments.",
      primaryCtaLabel: "View Salon Catalogue",
      secondaryCtaLabel: "Book WhatsApp Consultation",
      heroImage: "/images/hero/hero-3-main.jpg",
      heroImageAlt: "Indian bridal showcase featuring antique gold necklace and Banarasi drape",
    },
    premiumHero: {
      ...designerDressesBrand.homepage.premiumHero,
      headlineLeft: "HERITAGE",
      headlineRight: "SPLENDOUR",
      supportingHeading: "ZAVERI BRIDAL ARCHIVE",
      promoHeadline: "ROYAL ARCHIVE",
      promoSubtext: "Hand-Set Polki & Couture Wedding Pairings",
      rotatingBadgeText: "ZAVERI HERITAGE • BRIDAL SALON • ",
    },
  },
  seo: {
    baseUrl: "https://zaveriheritage.example",
    keywords: ["Zaveri Heritage", "Bridal Jewellery", "Polki Couture", "Wedding Salon"],
    ogImage: "/images/hero/hero-3-main.jpg",
  },
};
