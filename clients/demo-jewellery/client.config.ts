import type { ClientConfig } from "@/types/platform";
import { demoJewelleryBrand } from "@/clients/demo-jewellery/brand.config";
import {
  demoJewelleryCategories,
  demoJewelleryOccasions,
} from "@/clients/demo-jewellery/categories";
import { demoJewelleryProducts } from "@/clients/demo-jewellery/products";

export const demoJewelleryClientConfig: ClientConfig = {
  clientId: "demo-jewellery",
  domain: "zaveriheritage.example",
  purchasedPackage: "premium",
  appMode: "production",
  brand: demoJewelleryBrand,
  categories: demoJewelleryCategories,
  occasions: demoJewelleryOccasions,
  products: demoJewelleryProducts,
};
