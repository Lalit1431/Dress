import type { ClientConfig } from "@/types/platform";
import { APP_CONFIG } from "@/config/app.config";
import { designerDressesBrand } from "@/client/brand.config";
import {
  designerDressesCategories,
  designerDressesOccasions,
} from "@/client/categories";
import { designerDressesProducts } from "@/client/products";

export const designerDressesClientConfig: ClientConfig = {
  clientId: "designer-dresses",
  domain: "designerdressesofficial.example",
  purchasedPackage: APP_CONFIG.defaultPackage,
  appMode: APP_CONFIG.mode,
  brand: designerDressesBrand,
  categories: designerDressesCategories,
  occasions: designerDressesOccasions,
  products: designerDressesProducts,
};
