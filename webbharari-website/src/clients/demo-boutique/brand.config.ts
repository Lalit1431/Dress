import type { BrandConfig } from "@/types/platform";
import { designerDressesBrand } from "@/clients/designer-dresses/brand.config";

export const demoBoutiqueBrand: BrandConfig = {
  ...designerDressesBrand,
  businessName: "Noor Atelier Boutique",
  shortName: "Noor Atelier",
  logoTextTop: "NOOR ATELIER",
  logoTextBottom: "Boutique",
  tagline: "Contemporary Festive & Trousseau Couture",
  description:
    "Noor Atelier Boutique curates pastel Anarkalis, bespoke cocktail gowns, and hand-embroidered festive sets for modern celebrations.",
  industry: "fashion-boutique",
  colors: {
    primary: "#8F4A59",
    primaryDeep: "#5D2A36",
    secondary: "#F5D6DC",
    accent: "#C99A7E",
    accentLight: "#DFBFA9",
    background: "#FCF7F6",
    backgroundMuted: "#F6ECEA",
    text: "#2C2224",
    mutedText: "#7A6A6D",
  },
  contact: {
    whatsappNumber: "+91 9820011223",
    whatsappDigits: "919820011223",
    whatsappDefaultMessage:
      "Hello Noor Atelier Boutique, I would like styling & availability details.",
    phoneNumber: "+91 9820011223",
    email: "concierge@nooratelier.example",
    address: "Bandra West, Mumbai, India",
    locationLabel: "Mumbai · Worldwide Dispatch",
    businessHours: "Tue – Sun · 11:00 AM – 7:30 PM IST",
  },
  social: {
    instagramHandle: "@noor_atelier_boutique",
    instagramUrl: "https://www.instagram.com/",
    instagramNote: "Boutique lookbook & festive styling highlights",
  },
  homepage: {
    ...designerDressesBrand.homepage,
    announcements: [
      "Pastel Trousseau Edit Now Open",
      "Bespoke Sizing Available via WhatsApp",
      "Complimentary Styling Consultations",
    ],
    basicHero: {
      eyebrow: "Noor Atelier Boutique",
      headline: "Graceful Silhouettes for Intimate Celebrations",
      subheadline:
        "Curated pastel Anarkalis, hand-worked sharara sets & evening gowns crafted in limited studio runs.",
      primaryCtaLabel: "Explore Boutique Catalogue",
      secondaryCtaLabel: "Message Stylist",
      heroImage: "/images/hero/hero-2-main.jpg",
      heroImageAlt: "Model wearing a rose pink embroidered Anarkali gown",
    },
    premiumHero: {
      ...designerDressesBrand.homepage.premiumHero,
      headlineLeft: "PASTEL",
      headlineRight: "POISE",
      supportingHeading: "NOOR ATELIER COUTURE",
      promoHeadline: "FESTIVE EDIT",
      promoSubtext: "Hand-Worked Rose & Ivory Studio Silhouettes",
      rotatingBadgeText: "NOOR ATELIER • FESTIVE COUTURE • ",
    },
  },
  seo: {
    baseUrl: "https://nooratelier.example",
    keywords: ["Noor Atelier", "Festive Couture", "Boutique Anarkalis", "Sharara Sets"],
    ogImage: "/images/hero/hero-2-main.jpg",
  },
};
