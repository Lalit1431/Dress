import type { BrandConfig, JewelleryTemplateConfig } from "@/types/platform";
import type { CategoryItem, Product } from "@/types";

export const LUXURY_CATEGORY_SLUGS = new Set([
  "gold-jewellery",
  "diamond-jewellery",
  "bridal-jewellery",
]);

export const FASHION_CATEGORY_SLUGS = new Set([
  "artificial-jewellery",
  "oxidised-jewellery",
  "western-jewellery",
]);

export function resolveProductJewelleryLine(product: Product): "luxury" | "fashion" {
  if (product.jewelleryLine === "luxury" || product.jewelleryLine === "fashion") {
    return product.jewelleryLine;
  }
  const slugLower = product.categorySlug.toLowerCase();
  if (FASHION_CATEGORY_SLUGS.has(slugLower)) {
    return "fashion";
  }
  if (LUXURY_CATEGORY_SLUGS.has(slugLower)) {
    return "luxury";
  }
  return product.price < 12000 ? "fashion" : "luxury";
}

export function resolveCategoryJewelleryLine(category: CategoryItem): "luxury" | "fashion" | "other" {
  const slugLower = category.slug.toLowerCase();
  if (LUXURY_CATEGORY_SLUGS.has(slugLower)) return "luxury";
  if (FASHION_CATEGORY_SLUGS.has(slugLower)) return "fashion";
  return "other";
}

export function resolveJewelleryConfig(
  brand: BrandConfig
): Required<
  Pick<
    JewelleryTemplateConfig,
    | "styleMode"
    | "defaultActiveTab"
    | "heroEyebrow"
    | "luxuryHeroTitle"
    | "luxuryHeroSubtitle"
    | "luxuryHeroImage"
    | "luxuryHeroAlt"
    | "fashionHeroTitle"
    | "fashionHeroSubtitle"
    | "fashionHeroImage"
    | "fashionHeroAlt"
    | "atelierBannerEyebrow"
    | "atelierBannerTitle"
    | "atelierBannerSubtitle"
    | "atelierBannerDescription"
    | "atelierBannerImage"
    | "atelierBannerImageAlt"
    | "craftsmanshipPillars"
  >
> {
  const jt = brand.homepage.jewelleryTemplate;
  const styleMode = jt?.styleMode ?? "both";
  const defaultActiveTab =
    styleMode === "fashion"
      ? "fashion"
      : styleMode === "luxury"
        ? "luxury"
        : jt?.defaultActiveTab ?? "luxury";

  return {
    styleMode,
    defaultActiveTab,
    heroEyebrow: jt?.heroEyebrow ?? `${brand.shortName} · Fine & Fashion Jewellery`,
    luxuryHeroTitle:
      jt?.luxuryHeroTitle ?? "Heirloom Brilliance, Sculpted in Gold & Emerald",
    luxuryHeroSubtitle:
      jt?.luxuryHeroSubtitle ??
      "From BIS 916 hallmarked 22K gold and IGI VVS-EF solitaires to uncut polki bridal sets.",
    luxuryHeroImage: jt?.luxuryHeroImage ?? "/images/jewellery/hero-luxury-bridal.jpg",
    luxuryHeroAlt:
      jt?.luxuryHeroAlt ?? `${brand.businessName} luxury gold and bridal polki showcase`,
    fashionHeroTitle:
      jt?.fashionHeroTitle ?? "Modern Adornments, Effortless Daily & Festive Edge",
    fashionHeroSubtitle:
      jt?.fashionHeroSubtitle ??
      "Featherlight artificial kundan, antique oxidised silver and waterproof 18K gold vermeil western suites.",
    fashionHeroImage: jt?.fashionHeroImage ?? "/images/jewellery/hero-fashion-modern.jpg",
    fashionHeroAlt:
      jt?.fashionHeroAlt ?? `${brand.businessName} contemporary fashion and oxidised jewellery showcase`,
    atelierBannerEyebrow: jt?.atelierBannerEyebrow ?? "The Karigar Vault",
    atelierBannerTitle: jt?.atelierBannerTitle ?? "Crafted Across",
    atelierBannerSubtitle: jt?.atelierBannerSubtitle ?? "Every Facet",
    atelierBannerDescription:
      jt?.atelierBannerDescription ??
      "Each silhouette balances precious heritage setting or featherlight modern ergonomics, finished for lifelong sheen.",
    atelierBannerImage: jt?.atelierBannerImage ?? "/images/jewellery/atelier-craft-banner.jpg",
    atelierBannerImageAlt:
      jt?.atelierBannerImageAlt ?? `${brand.businessName} craftsmanship and jewellery atelier detail`,
    craftsmanshipPillars:
      jt?.craftsmanshipPillars && jt.craftsmanshipPillars.length > 0
        ? jt.craftsmanshipPillars
        : [
            {
              badge: "BIS 916 HUID",
              title: "Certified Gold & Diamond Provenance",
              detail: "Hallmarked purity and independent gemological grading on luxury suites.",
            },
            {
              badge: "Skin-Safe Alloy",
              title: "Tarnish-Guarded Fashion Lines",
              detail: "Featherlight AD kundan, oxidised 925-finish and waterproof vermeil.",
            },
            {
              badge: "Video Salon",
              title: "Direct WhatsApp Concierge",
              detail: "Private close-up video viewings and trousseau styling.",
            },
            {
              badge: "Insured Dispatch",
              title: "Velvet Vault Packaging",
              detail: "Protected shipping across India and global destinations.",
            },
          ],
  };
}
