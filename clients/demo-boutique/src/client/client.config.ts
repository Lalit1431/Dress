import type { ClientConfig } from "@/types/platform";
import { demoBoutiqueBrand } from "@/client/brand.config";
import {
  demoBoutiqueCategories,
  demoBoutiqueOccasions,
} from "@/client/categories";
import { demoBoutiqueProducts } from "@/client/products";

export const demoBoutiqueClientConfig: ClientConfig = {
  clientId: "demo-boutique",
  domain: "nooratelier.example",
  purchasedPackage: "basic",
  appMode: "production",
  brand: demoBoutiqueBrand,
  categories: demoBoutiqueCategories,
  occasions: demoBoutiqueOccasions,
  products: demoBoutiqueProducts,
};
