import type { CategoryItem, OccasionItem } from "@/types";
import {
  designerDressesCategories,
  designerDressesOccasions,
} from "@/clients/designer-dresses/categories";

export const demoBoutiqueCategories: CategoryItem[] = designerDressesCategories.slice(0, 6);
export const demoBoutiqueOccasions: OccasionItem[] = designerDressesOccasions;
