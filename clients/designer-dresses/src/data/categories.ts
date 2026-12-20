import { activeClientConfig } from "@/config/active-client";
import type { CategoryItem, OccasionItem } from "@/types";

export const categories: CategoryItem[] = activeClientConfig.categories;
export const occasions: OccasionItem[] = activeClientConfig.occasions;
