import type { Product } from "@/types";
import { products } from "@/data/products";

export const demoBoutiqueProducts: Product[] = products.slice(0, 6).map((p, idx) => ({
  ...p,
  code: `NAB-${101 + idx}`,
}));
