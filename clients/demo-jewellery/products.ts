import type { Product } from "@/types";
import { designerDressesProducts } from "@/clients/designer-dresses/products";

export const demoJewelleryProducts: Product[] = designerDressesProducts.slice(0, 6).map((p, idx) => ({
  ...p,
  code: `ZHJ-${201 + idx}`,
}));
