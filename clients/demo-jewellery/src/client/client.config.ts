import type { ClientConfig } from "@/types/platform";
import { demoJewelleryBrand } from "@/client/brand.config";
import {
  demoJewelleryCategories,
  demoJewelleryOccasions,
} from "@/client/categories";
import { demoJewelleryProducts } from "@/client/products";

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
