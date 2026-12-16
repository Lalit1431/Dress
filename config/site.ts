export const siteConfig = {
  brandName: "Designer Dresses Official",
  shortName: "Designer Dresses",
  tagline: "Indian Ethnic Couture & Designer Ensembles",
  description:
    "Discover exquisite Indian ethnic wear, designer lehengas, embroidered sarees, anarkali suits, and festive ensembles with worldwide shipping and wholesale opportunities.",
  instagram: {
    handle: "@designer_dresses_official_",
    url: "https://www.instagram.com/designer_dresses_official_/",
    note: "Curated looks inspired by our Instagram showcase",
  },
  whatsapp: {
    // Provisional business number from the official Instagram profile; update here centrally.
    number: "+91 6355216050",
    digits: "916355216050",
    defaultMessage:
      "Hello Designer Dresses Official, I would like to know more about your latest collection.",
  },
  email: "atelier@designerdressesofficial.example",
  location: "India · Worldwide Shipping",
  currency: {
    code: "INR",
    symbol: "₹",
    locale: "en-IN",
  },
  announcements: [
    "Worldwide Shipping Available",
    "Wholesale & Resellers Welcome",
    "Discover Our Latest Designer Collection",
    "Shop Your Favourite Looks on WhatsApp",
  ],
  demoDisclaimer:
    "Demonstration showcase with sample pricing and local cart/wishlist persistence. Use WhatsApp enquiry for live availability and custom orders.",
} as const;

export type SiteConfig = typeof siteConfig;
