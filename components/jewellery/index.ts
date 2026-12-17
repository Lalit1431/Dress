export { JewelleryHomepage } from "./templates/maison/JewelleryHomepage";
export { JewelleryHeroSection } from "./templates/maison/JewelleryHeroSection";
export { JewelleryProductShowcase } from "./templates/maison/JewelleryProductShowcase";
export { JewelleryCategoryShowcase } from "./templates/maison/JewelleryCategoryShowcase";
export { JewelleryAtelierBanner } from "./templates/maison/JewelleryAtelierBanner";
export { JewelleryOccasionShowcase } from "./templates/maison/JewelleryOccasionShowcase";

export { JewelleryTrustBar } from "./shared/JewelleryTrustBar";
export {
  FASHION_CATEGORY_SLUGS,
  LUXURY_CATEGORY_SLUGS,
  resolveCategoryJewelleryLine,
  resolveJewelleryConfig,
  resolveProductJewelleryLine,
} from "@/lib/storefront/jewellery-helpers";
export { useJewelleryHeroTimeline } from "@/hooks/useJewelleryHeroTimeline";

export {
  JewelleryVaultHeroOverride,
  JewelleryMinimalFooterOverride,
  JewelleryHallmarkCardOverride,
  JewelleryAtelierPdpOverride,
} from "./overrides/JewelleryOverrides";
export * from "./custom";
