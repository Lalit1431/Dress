import type { BrandConfig } from "@/types/platform";

export const designerDressesBrand: BrandConfig = {
  businessName: "Designer Dresses Official",
  shortName: "Designer Dresses",
  logoTextTop: "DESIGNER DRESSES",
  logoTextBottom: "Official",
  faviconUrl: "/favicon.ico",
  tagline: "Indian Ethnic Couture & Designer Ensembles",
  description:
    "Discover exquisite Indian ethnic wear, designer lehengas, embroidered sarees, anarkali suits, and festive ensembles with worldwide shipping and wholesale opportunities.",
  industry: "clothing",
  colors: {
    primary: "#651C32",
    primaryDeep: "#421020",
    secondary: "#EAC9CE",
    accent: "#C5A46D",
    accentLight: "#DAC196",
    background: "#F9F5EF",
    backgroundMuted: "#F2ECE1",
    text: "#242124",
    mutedText: "#77716D",
  },
  typography: {
    displayFont: "Playfair Display",
    editorialFont: "Cormorant Garamond",
    sansFont: "Poppins",
  },
  contact: {
    whatsappNumber: "+91 6355216050",
    whatsappDigits: "916355216050",
    whatsappDefaultMessage:
      "Hello Designer Dresses Official, I would like to know more about your latest collection.",
    phoneNumber: "+91 6355216050",
    email: "atelier@designerdressesofficial.example",
    address: "Couture Studio & Wholesale Desk, Surat / Mumbai, India",
    locationLabel: "India · Worldwide Shipping",
    businessHours: "Mon – Sat · 10:30 AM – 8:00 PM IST",
  },
  social: {
    instagramHandle: "@designer_dresses_official_",
    instagramUrl: "https://www.instagram.com/designer_dresses_official_/",
    instagramNote: "Curated looks inspired by our Instagram showcase",
  },
  currency: {
    code: "INR",
    symbol: "₹",
    locale: "en-IN",
  },
  homepage: {
    announcements: [
      "Worldwide Shipping Available",
      "Wholesale & Resellers Welcome",
      "Discover Our Latest Designer Collection",
      "Shop Your Favourite Looks on WhatsApp",
    ],
    basicHero: {
      eyebrow: "Curated Indian Ethnic Couture",
      headline: "Wear Elegance. Own Every Occasion.",
      subheadline:
        "Handcrafted bridal lehengas, embroidered sarees, Anarkalis & festive silhouettes dispatched worldwide.",
      primaryCtaLabel: "Browse Collection",
      secondaryCtaLabel: "Enquire on WhatsApp",
      heroImage: "/images/hero/hero-1-main.jpg",
      heroImageAlt:
        "Indian couture model wearing a deep burgundy embroidered designer lehenga in a sunlit palace courtyard",
    },
    premiumHero: {
      headlineLeft: "TRADITION",
      headlineRight: "MODERN",
      supportingHeading: "DESIGNER ETHNIC WEAR",
      modelImage: "/images/hero/hero-model-cutout.webp",
      modelImageAlt:
        "Indian couture fashion model wearing a royal burgundy embroidered bridal lehenga with antique gold zardozi work",
      promoBadgeLabel: "COUTURE",
      promoHeadline: "NEW SEASON",
      promoSubtext: "On Signature Bridal & Festive Collections",
      promoThumbnailImage: "/images/hero/hero-1-accent.jpg",
      promoThumbnailAlt: "Burgundy zardozi embroidery and antique kundan detail",
      rotatingBadgeText: "EXPLORE OUR COLLECTION • DESIGNER DRESSES • ",
      ctaLabel: "Explore Collection",
      ctaHref: "/collections/all",
      description:
        "Designer Indian outfits crafted for unforgettable celebrations. From regal bridal lehengas to timeless sarees, discover intricate artistry, refined fabrics and modern ethnic silhouettes.",
    },
    about: {
      eyebrow: "Our Brand Story",
      heading: "Celebrating Elegance in",
      headingHighlight: "Every Detail",
      paragraphs: [
        "Designer Dresses Official is an Indian ethnic fashion destination dedicated to designer clothing, celebratory dressing and expressive personal style.",
        "From bridal lehengas and draped sarees to graceful Anarkalis, festive gowns and sharara sets, our curated collections bring together rich Indian silhouettes, delicate embellishments and contemporary colour stories for wardrobes and boutiques worldwide.",
      ],
      image: "/images/editorial/brand-story.jpg",
      imageAlt: "Blush rose organza dupatta with fine gota patti and micro-sequin border detail",
    },
    editorialSlides: [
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
        accentImageAlt:
          "Close-up of emerald silk saree pallu woven with antique gold zari border",
        accentCaption: "Signature Banarasi Sarees",
      },
    ],
    instagramPosts: [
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
    ],
  },
  seo: {
    baseUrl: "https://designerdressesofficial.example",
    keywords: [
      "Designer Dresses Official",
      "Indian Ethnic Wear",
      "Designer Lehengas",
      "Embroidered Sarees",
      "Anarkali Suits",
      "Bridal Couture",
      "Wholesale Indian Ethnic Wear",
      "Worldwide Shipping Indian Dresses",
    ],
    ogImage: "/images/hero/hero-1-main.jpg",
  },
  policies: {
    shippingNote:
      "Worldwide dispatch across India, UK, US, Canada, UAE, Australia & Singapore with tailored preparation timelines.",
    returnNote:
      "Unworn items with original tags may be reviewed for exchange; custom-stitched & wholesale orders are handled via WhatsApp care.",
    privacyNote:
      "Storefront selections (Wishlist & Shopping Bag) persist locally in your browser without external tracking.",
    termsNote:
      "Product pricing and availability shown in demonstration previews are illustrative until confirmed via WhatsApp concierge.",
  },
  demoDisclaimer:
    "Demonstration showcase with sample pricing and local cart/wishlist persistence. Use WhatsApp enquiry for live availability and custom orders.",
};
