import type { ClientConfig } from "@/types/platform";
import { demoBoutiqueBrand } from "@/clients/demo-boutique/brand.config";
import {
  demoBoutiqueCategories,
  demoBoutiqueOccasions,
} from "@/clients/demo-boutique/categories";
import { demoBoutiqueProducts } from "@/clients/demo-boutique/products";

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
