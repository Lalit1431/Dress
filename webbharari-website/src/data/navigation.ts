import type { CategorySlug } from "@/types";

export interface NavItem {
  label: string;
  href: string;
  hasMegaMenu?: boolean;
}

export interface MegaMenuCollection {
  title: string;
  subtitle: string;
  href: string;
  image: string;
  slug: CategorySlug;
}

export const primaryNavItems: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "New Arrivals", href: "/collections/new-arrivals" },
  { label: "Collections", href: "/collections/all", hasMegaMenu: true },
  { label: "Lehengas", href: "/collections/lehengas" },
  { label: "Sarees", href: "/collections/sarees" },
  { label: "Wedding Edit", href: "/collections/wedding-wear" },
  { label: "Best Sellers", href: "/collections/best-sellers" },
  { label: "Wholesale & Resellers", href: "/#wholesale" },
];

export const megaMenuCategories: Array<{ label: string; href: string }> = [
  { label: "Designer Lehengas", href: "/collections/lehengas" },
  { label: "Embroidered Sarees", href: "/collections/sarees" },
  { label: "Anarkali Suits", href: "/collections/anarkali-suits" },
  { label: "Designer Gowns", href: "/collections/designer-gowns" },
  { label: "Sharara Sets", href: "/collections/sharara-sets" },
  { label: "Wedding Wear", href: "/collections/wedding-wear" },
  { label: "Festive Wear", href: "/collections/festive-wear" },
  { label: "Party Wear", href: "/collections/party-wear" },
];

export const megaMenuFeatured: MegaMenuCollection[] = [
  {
    title: "The Bridal Lehenga Edit",
    subtitle: "Handcrafted heirloom silhouettes in silk & velvet",
    href: "/collections/lehengas",
    image: "/images/categories/cat-lehengas.jpg",
    slug: "lehengas",
  },
  {
    title: "Signature Saree Drapes",
    subtitle: "Pure organza, Banarasi & zardozi borders",
    href: "/collections/sarees",
    image: "/images/categories/cat-sarees.jpg",
    slug: "sarees",
  },
  {
    title: "The Wedding Edit",
    subtitle: "Celebration couture for pheras & receptions",
    href: "/collections/wedding-wear",
    image: "/images/categories/cat-wedding.jpg",
    slug: "wedding-wear",
  },
];
