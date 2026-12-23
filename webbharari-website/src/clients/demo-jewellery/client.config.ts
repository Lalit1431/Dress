import type { ClientConfig } from "@/types/platform";
import { demoJewelleryBrand } from "@/clients/demo-jewellery/brand.config";
import {
  demoJewelleryCategories,
  demoJewelleryOccasions,
} from "@/clients/demo-jewellery/categories";
import { demoJewelleryProducts } from "@/clients/demo-jewellery/products";

export const demoJewelleryClientConfig: ClientConfig = {
  clientId: "shine-bridal-jewellery",
  domain: "shinebridaljewellery.example",
  purchasedPackage: "business",
  appMode: "production",
  brand: demoJewelleryBrand,
  categories: demoJewelleryCategories,
  occasions: demoJewelleryOccasions,
  products: demoJewelleryProducts,
};
