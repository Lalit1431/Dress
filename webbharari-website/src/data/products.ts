import { activeClientConfig } from "@/config/active-client";
import type { Product } from "@/types";

export const products: Product[] = activeClientConfig.products;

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
  const brandName = activeClientConfig.brand.businessName;

  switch (slug) {
    case "all":
      return {
        title: "All Designer Collections",
        subtitle: `Explore the complete showcase of ${brandName} silhouettes, sarees, lehengas & festive pieces.`,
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
        subtitle: `Curated Indian ethnic wear from ${brandName}.`,
        items: products,
      };
  }
}
