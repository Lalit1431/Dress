import type { Product } from "@/types";

/**
 * Central demonstration product catalog for Designer Dresses Official.
 * All prices are sample demonstration figures in INR for storefront presentation.
 * Replace image paths here when brand-owned photography is supplied.
 */
export const products: Product[] = [
  {
    id: "dd-001",
    slug: "royal-burgundy-embroidered-lehenga",
    code: "DDO-LH-101",
    name: "Royal Burgundy Embroidered Lehenga",
    category: "Designer Lehengas",
    categorySlug: "lehengas",
    occasion: ["wedding-celebrations", "reception"],
    price: 42500,
    originalPrice: 49500,
    isDemoPrice: true,
    isBestSeller: true,
    isTrending: true,
    shortDescription:
      "A regal deep burgundy raw-silk lehenga intricately accented with antique gold zardozi botanicals and a sheer scalloped organza dupatta.",
    craftDetails: [
      "Hand-embroidered antique gold zardozi & resham motifs",
      "Tailored sweetheart-neck blouse with tassel tie-back",
      "Lightweight organza dupatta with four-sided scalloped border",
    ],
    fabric: "Pure Raw Silk & Silk Organza Dupatta",
    deliveryNote: "Made-to-order & worldwide dispatch consultation via WhatsApp",
    images: [
      "/images/products/prod-burgundy-lehenga-1.jpg",
      "/images/products/prod-burgundy-lehenga-2.jpg",
    ],
    colors: [
      { name: "Royal Burgundy", hex: "#651C32" },
      { name: "Deep Wine", hex: "#421020" },
      { name: "Champagne Gold", hex: "#C5A46D" },
    ],
    sizes: ["XS", "S", "M", "L", "XL", "Custom"],
  },
  {
    id: "dd-002",
    slug: "rose-pink-designer-anarkali",
    code: "DDO-AN-204",
    name: "Rose Pink Designer Anarkali",
    category: "Anarkali Suits",
    categorySlug: "anarkali-suits",
    occasion: ["festive-moments", "engagement"],
    price: 24800,
    originalPrice: 28900,
    isDemoPrice: true,
    isNewArrival: true,
    isTrending: true,
    shortDescription:
      "Floor-sweeping soft rose chanderi-silk Anarkali featuring delicate resham florals, subtle champagne gota highlights and a featherlight dupatta.",
    craftDetails: [
      "16-kali flared silhouette for graceful movement",
      "Fine resham and champagne gota-patti neckline",
      "Paired with churidar bottom and bordered organza dupatta",
    ],
    fabric: "Chanderi Silk Blend & Organza",
    deliveryNote: "Worldwide shipping available · Sample demo pricing",
    images: [
      "/images/products/prod-rose-anarkali-1.jpg",
      "/images/products/prod-rose-anarkali-2.jpg",
    ],
    colors: [
      { name: "Soft Rose", hex: "#EAC9CE" },
      { name: "Blush Mauve", hex: "#C88E99" },
      { name: "Warm Ivory", hex: "#F2E6D8" },
    ],
    sizes: ["XS", "S", "M", "L", "XL"],
  },
  {
    id: "dd-003",
    slug: "emerald-green-festive-gown",
    code: "DDO-GN-309",
    name: "Emerald Green Festive Gown",
    category: "Designer Gowns",
    categorySlug: "designer-gowns",
    occasion: ["party-evening-wear", "reception", "festive-moments"],
    price: 29400,
    originalPrice: 34000,
    isDemoPrice: true,
    isNewArrival: true,
    isTrending: true,
    shortDescription:
      "Sculpted jewel-toned emerald evening gown adorned with fine champagne micro-sequin work across the bodice and fluid pleated drape.",
    craftDetails: [
      "Structured bodice with hand-placed champagne sequins",
      "Fluid floor-length pleated georgette skirt",
      "Concealed side zip with satin lining",
    ],
    fabric: "Viscose Georgette & Satin Crepe Lining",
    deliveryNote: "Ready & custom sizing enquiries on WhatsApp",
    images: [
      "/images/products/prod-emerald-gown-1.jpg",
      "/images/products/prod-emerald-gown-2.jpg",
    ],
    colors: [
      { name: "Emerald Green", hex: "#144A39" },
      { name: "Midnight Teal", hex: "#14373D" },
      { name: "Champagne", hex: "#C5A46D" },
    ],
    sizes: ["XS", "S", "M", "L", "XL", "Custom"],
  },
  {
    id: "dd-004",
    slug: "pistachio-ivory-embroidered-suit",
    code: "DDO-ST-412",
    name: "Pistachio Ivory Embroidered Suit",
    category: "Festive Wear",
    categorySlug: "festive-wear",
    occasion: ["festive-moments", "engagement"],
    price: 21500,
    isDemoPrice: true,
    isBestSeller: true,
    isTrending: true,
    shortDescription:
      "Luminous pistachio-ivory straight-cut couture suit embellished with pearl-style accents, fine zari threadwork and a sheer bordered dupatta.",
    craftDetails: [
      "Hand-worked pearl & champagne zari yoke detailing",
      "Flared pleated bottom for effortless celebration comfort",
      "Sheer organza dupatta with delicate antique gold border",
    ],
    fabric: "Tissue Silk & Pure Organza",
    deliveryNote: "Retail & boutique wholesale packs available",
    images: ["/images/products/prod-ivory-suit-1.jpg", "/images/products/prod-ivory-suit-2.jpg"],
    colors: [
      { name: "Pistachio Ivory", hex: "#CBD1B8" },
      { name: "Champagne Pearl", hex: "#DFCDAE" },
    ],
    sizes: ["S", "M", "L", "XL"],
  },
  {
    id: "dd-005",
    slug: "lavender-designer-sharara",
    code: "DDO-SH-508",
    name: "Lavender Designer Sharara",
    category: "Sharara Sets",
    categorySlug: "sharara-sets",
    occasion: ["festive-moments", "engagement", "party-evening-wear"],
    price: 26200,
    originalPrice: 30500,
    isDemoPrice: true,
    isNewArrival: true,
    isTrending: true,
    shortDescription:
      "Romantic pastel lavender short kurti paired with generously flared pleated sharara trousers and silver-gold geometric border detailing.",
    craftDetails: [
      "Short embroidered kurti with delicate mirror & zari accents",
      "Double-layered flowing sharara trousers",
      "Lightweight scalloped net-organza dupatta",
    ],
    fabric: "Silk Georgette & Organza",
    deliveryNote: "Worldwide shipping · Sample demo price",
    images: [
      "/images/products/prod-lavender-sharara-1.jpg",
      "/images/products/prod-lavender-sharara-2.jpg",
    ],
    colors: [
      { name: "Soft Lavender", hex: "#C5B4D8" },
      { name: "Blush Rose", hex: "#EAC9CE" },
    ],
    sizes: ["XS", "S", "M", "L", "XL"],
  },
  {
    id: "dd-006",
    slug: "midnight-purple-velvet-lehenga",
    code: "DDO-LH-615",
    name: "Midnight Purple Velvet Lehenga",
    category: "Wedding Wear",
    categorySlug: "wedding-wear",
    occasion: ["wedding-celebrations", "reception", "party-evening-wear"],
    price: 46800,
    originalPrice: 52000,
    isDemoPrice: true,
    isBestSeller: true,
    isTrending: true,
    shortDescription:
      "Opulent midnight plum velvet lehenga enriched with heritage marodi and antique gold embroidery crafted for winter receptions and grand evenings.",
    craftDetails: [
      "Plush silk-velvet skirt with architectural gold border",
      "Tailored velvet choli with elbow-length embroidered sleeves",
      "Contrast sheer tulle dupatta with gold kiran trim",
    ],
    fabric: "Micro-Silk Velvet & Embroidered Tulle",
    deliveryNote: "Custom bridal sizing & wholesale enquiries welcome",
    images: [
      "/images/products/prod-purple-lehenga-1.jpg",
      "/images/products/prod-purple-lehenga-2.jpg",
    ],
    colors: [
      { name: "Midnight Purple", hex: "#351B3B" },
      { name: "Deep Burgundy", hex: "#421020" },
    ],
    sizes: ["XS", "S", "M", "L", "XL", "Custom"],
  },
  {
    id: "dd-007",
    slug: "champagne-gold-wedding-ensemble",
    code: "DDO-WD-702",
    name: "Champagne Gold Wedding Ensemble",
    category: "Wedding Wear",
    categorySlug: "wedding-wear",
    occasion: ["wedding-celebrations", "engagement", "reception"],
    price: 54000,
    originalPrice: 61500,
    isDemoPrice: true,
    isNewArrival: true,
    isBestSeller: true,
    isTrending: true,
    shortDescription:
      "Luminous champagne-gold bridal ensemble drenched in tonal metallic threadwork, subtle crystal shimmer and a sweeping couture veil dupatta.",
    craftDetails: [
      "Intricate tonal metallic & sequin lattice across panels",
      "Sculpted couture bodice with delicate shoulder drape",
      "Full-length sheer embroidered veil dupatta",
    ],
    fabric: "Shimmer Tissue Silk & Embroidered Net",
    deliveryNote: "Made-to-order couture consultation via WhatsApp",
    images: [
      "/images/products/prod-champagne-wedding-1.jpg",
      "/images/products/prod-champagne-wedding-2.jpg",
    ],
    colors: [
      { name: "Champagne Gold", hex: "#C5A46D" },
      { name: "Ivory Gold", hex: "#E5D3B3" },
    ],
    sizes: ["XS", "S", "M", "L", "XL", "Custom"],
  },
  {
    id: "dd-008",
    slug: "emerald-gold-banarasi-saree",
    code: "DDO-SR-803",
    name: "Emerald Gold Banarasi Saree",
    category: "Sarees",
    categorySlug: "sarees",
    occasion: ["wedding-celebrations", "festive-moments", "party-evening-wear"],
    price: 31900,
    originalPrice: 36500,
    isDemoPrice: true,
    isBestSeller: true,
    isTrending: true,
    shortDescription:
      "Timeless emerald silk Banarasi saree woven with antique gold botanical motifs, an heirloom zari pallu and tailored embroidered blouse.",
    craftDetails: [
      "5.5-metre fluid Banarasi silk drape with rich woven pallu",
      "Intricate antique gold border & hand-knotted tassels",
      "Includes unstitched/custom-tailorable embroidered blouse piece",
    ],
    fabric: "Pure Banarasi Silk",
    deliveryNote: "Worldwide shipping · Sample demo pricing",
    images: [
      "/images/products/prod-banarasi-saree-1.jpg",
      "/images/products/prod-banarasi-saree-2.jpg",
    ],
    colors: [
      { name: "Emerald Gold", hex: "#144A39" },
      { name: "Royal Burgundy", hex: "#651C32" },
    ],
    sizes: ["Free Size", "Custom Blouse"],
  },
  {
    id: "dd-009",
    slug: "crimson-indigo-designer-lehenga",
    code: "DDO-LH-905",
    name: "Crimson & Indigo Statement Lehenga",
    category: "Designer Lehengas",
    categorySlug: "lehengas",
    occasion: ["festive-moments", "engagement", "party-evening-wear"],
    price: 27500,
    isDemoPrice: true,
    isNewArrival: true,
    shortDescription:
      "Contemporary indigo-and-gold woven flared lehenga skirt paired with a structured crimson textured mandarin jacket-blouse.",
    craftDetails: [
      "Architectural indigo-gold brocade skirt with tribal-inspired border",
      "Structured crimson embroidered high-collar bodice",
      "Statement Indo-western silhouette for sangeet & cocktail nights",
    ],
    fabric: "Brocade Silk & Raw Silk Jacket",
    deliveryNote: "New Arrival · Worldwide shipping available",
    images: [
      "/images/products/prod-crimson-lehenga-1.jpg",
      "/images/products/prod-crimson-lehenga-2.jpg",
    ],
    colors: [
      { name: "Indigo & Crimson", hex: "#214A6B" },
      { name: "Ruby Red", hex: "#8E1B2E" },
    ],
    sizes: ["XS", "S", "M", "L", "XL"],
  },
  {
    id: "dd-010",
    slug: "heritage-bridal-zardozi-lehenga",
    code: "DDO-LH-112",
    name: "Heritage Bridal Zardozi Lehenga",
    category: "Designer Lehengas",
    categorySlug: "lehengas",
    occasion: ["wedding-celebrations"],
    price: 58500,
    originalPrice: 65000,
    isDemoPrice: true,
    isNewArrival: true,
    isBestSeller: true,
    shortDescription:
      "Heirloom deep burgundy bridal lehenga richly patterned with heritage gold zardozi arches, pearl edging and sheer bordered dupatta.",
    craftDetails: [
      "Architectural multi-panel bridal zardozi skirt with pearl trim",
      "Tailored half-sleeve embroidered silk choli",
      "Sheer hand-bordered bridal dupatta for ceremonial draping",
    ],
    fabric: "Pure Mulberry Silk & Organza Veil",
    deliveryNote: "Bridal consultations & worldwide dispatch via WhatsApp",
    images: [
      "/images/products/prod-heritage-lehenga-1.jpg",
      "/images/products/prod-heritage-lehenga-2.jpg",
    ],
    colors: [
      { name: "Heritage Burgundy", hex: "#651C32" },
      { name: "Crimson Wine", hex: "#421020" },
    ],
    sizes: ["XS", "S", "M", "L", "XL", "Custom"],
  },
];

export function getProductBySlug(slug: string): Product | undefined {
  return products.find((p) => p.slug === slug);
}

export function getProductById(id: string): Product | undefined {
  return products.find((p) => p.id === id);
}

export function getProductsByCollectionSlug(slug: string): {
  title: string;
  subtitle: string;
  items: Product[];
} {
  switch (slug) {
    case "all":
      return {
        title: "All Designer Collections",
        subtitle:
          "Explore our complete showcase of Indian ethnic couture, sarees, lehengas & festive silhouettes.",
        items: products,
      };
    case "new-arrivals":
      return {
        title: "Just Landed — New Arrivals",
        subtitle:
          "Fresh editorial silhouettes crafted for upcoming weddings, engagements and festive celebrations.",
        items: products.filter((p) => p.isNewArrival),
      };
    case "best-sellers":
      return {
        title: "Most Desired — Best Sellers",
        subtitle: "Signature looks cherished by brides, bridesmaids and connoisseurs worldwide.",
        items: products.filter((p) => p.isBestSeller),
      };
    case "lehengas":
      return {
        title: "Designer Lehengas",
        subtitle: "Heirloom flares, hand-worked zardozi and timeless bridal elegance.",
        items: products.filter((p) => p.categorySlug === "lehengas" || p.slug.includes("lehenga")),
      };
    case "sarees":
      return {
        title: "Signature Sarees",
        subtitle:
          "Fluid silk organza drapes and intricate borders woven for unforgettable entrances.",
        items: products.filter((p) => p.categorySlug === "sarees"),
      };
    case "anarkali-suits":
      return {
        title: "Anarkali Suits",
        subtitle: "Sweeping kaledar silhouettes blending soft colour palettes with fine handwork.",
        items: products.filter((p) => p.categorySlug === "anarkali-suits"),
      };
    case "designer-gowns":
      return {
        title: "Designer Gowns",
        subtitle:
          "Evening couture sculpted for receptions, sangeet nights and black-tie celebrations.",
        items: products.filter((p) => p.categorySlug === "designer-gowns"),
      };
    case "sharara-sets":
      return {
        title: "Sharara Sets",
        subtitle: "Playful volume meets refined gota and resham detailing.",
        items: products.filter((p) => p.categorySlug === "sharara-sets"),
      };
    case "wedding-wear":
      return {
        title: "The Wedding Edit",
        subtitle: "Timeless silhouettes. Intricate craftsmanship. Unforgettable celebrations.",
        items: products.filter(
          (p) => p.categorySlug === "wedding-wear" || p.occasion.includes("wedding-celebrations")
        ),
      };
    case "festive-wear":
      return {
        title: "Festive Wear",
        subtitle: "Luminous ensembles curated for Diwali evenings, pujas and family gatherings.",
        items: products.filter(
          (p) => p.categorySlug === "festive-wear" || p.occasion.includes("festive-moments")
        ),
      };
    case "party-wear":
      return {
        title: "Party & Evening Wear",
        subtitle:
          "Statement cocktail silhouettes and jewel-toned drapes for after-dark celebrations.",
        items: products.filter(
          (p) => p.categorySlug === "party-wear" || p.occasion.includes("party-evening-wear")
        ),
      };
    default:
      return {
        title: "Designer Collection",
        subtitle: "Curated Indian ethnic wear from Designer Dresses Official.",
        items: products,
      };
  }
}
