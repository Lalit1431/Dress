import type { CategoryItem, OccasionItem } from "@/types";
import {
  designerDressesCategories,
  designerDressesOccasions,
} from "@/clients/designer-dresses/categories";

export const demoJewelleryCategories: CategoryItem[] = designerDressesCategories.slice(0, 6);
export const demoJewelleryOccasions: OccasionItem[] = designerDressesOccasions;
