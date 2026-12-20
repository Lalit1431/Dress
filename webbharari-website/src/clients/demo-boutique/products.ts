import type { Product } from "@/types";
import { designerDressesProducts } from "@/clients/designer-dresses/products";

export const demoBoutiqueProducts: Product[] = designerDressesProducts.slice(0, 6).map((p, idx) => ({
  ...p,
  code: `NAB-${101 + idx}`,
}));
