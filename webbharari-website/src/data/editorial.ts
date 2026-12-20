import { activeClientConfig } from "@/config/active-client";
import type { HeroSlide, InstagramPost } from "@/types";

export const heroSlides: HeroSlide[] = activeClientConfig.brand.homepage.editorialSlides;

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

export const instagramPosts: InstagramPost[] = activeClientConfig.brand.homepage.instagramPosts;
