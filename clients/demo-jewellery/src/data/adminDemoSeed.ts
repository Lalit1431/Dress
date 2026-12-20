import { activeClientConfig } from "@/config/active-client";

export type DemoOrderStatus = "Pending" | "Confirmed" | "Shipped" | "Delivered" | "Cancelled";

export interface AdminDemoProduct {
  id: string;
  code: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  active: boolean;
  image: string;
  sizes: string[];
  colors: string[];
}

export interface AdminDemoCategory {
  id: string;
  slug: string;
  title: string;
  image: string;
  active: boolean;
}

export interface AdminDemoOrder {
  id: string;
  customerName: string;
  customerEmail: string;
  city: string;
  itemsSummary: string;
  totalAmount: number;
  status: DemoOrderStatus;
  date: string;
}

export interface AdminDemoCustomer {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  ordersCount: number;
  totalSpent: number;
  recentOrders: string[];
}

export interface AdminDemoWebsiteSettings {
  heroTitle: string;
  promoSubtext: string;
  announcementText: string;
  instagramHandle: string;
  contactEmail: string;
}

export interface AdminDemoState {
  products: AdminDemoProduct[];
  categories: AdminDemoCategory[];
  orders: AdminDemoOrder[];
  customers: AdminDemoCustomer[];
  website: AdminDemoWebsiteSettings;
}

export const DEMO_MONTHLY_SALES = [
  { month: "Jul", revenue: 184000, orders: 6 },
  { month: "Aug", revenue: 242000, orders: 8 },
  { month: "Sep", revenue: 318000, orders: 11 },
  { month: "Oct", revenue: 465000, orders: 15 },
  { month: "Nov", revenue: 540000, orders: 18 },
  { month: "Dec", revenue: 492000, orders: 16 },
];

export function createInitialAdminDemoState(): AdminDemoState {
  const seedProducts: AdminDemoProduct[] = activeClientConfig.products.map((p, idx) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    category: p.category,
    price: p.price,
    stock: idx % 4 === 0 ? 3 : idx % 5 === 0 ? 0 : 12 + idx,
    active: true,
    image: p.images[0],
    sizes: p.sizes,
    colors: p.colors.map((c) => c.name),
  }));

  const seedCategories: AdminDemoCategory[] = activeClientConfig.categories.map((c, idx) => ({
    id: `cat-${idx + 1}`,
    slug: c.slug,
    title: c.title,
    image: c.image,
    active: true,
  }));

  const seedOrders: AdminDemoOrder[] = [
    {
      id: "ORD-2026-1042",
      customerName: "Ananya Deshmukh",
      customerEmail: "ananya.d@example.com",
      city: "Mumbai, India",
      itemsSummary: "Royal Burgundy Embroidered Lehenga (M)",
      totalAmount: 42500,
      status: "Confirmed",
      date: "2026-12-15",
    },
    {
      id: "ORD-2026-1041",
      customerName: "Rhea Malhotra",
      customerEmail: "rhea.m@example.com",
      city: "London, UK",
      itemsSummary: "Champagne Gold Wedding Ensemble (S)",
      totalAmount: 54000,
      status: "Pending",
      date: "2026-12-14",
    },
    {
      id: "ORD-2026-1040",
      customerName: "Kavya Iyer",
      customerEmail: "kavya.i@example.com",
      city: "Bengaluru, India",
      itemsSummary: "Emerald Gold Banarasi Saree (Free Size)",
      totalAmount: 31900,
      status: "Shipped",
      date: "2026-12-12",
    },
    {
      id: "ORD-2026-1039",
      customerName: "Zoya Khan",
      customerEmail: "zoya.k@example.com",
      city: "Dubai, UAE",
      itemsSummary: "Rose Pink Designer Anarkali (M) × 2",
      totalAmount: 49600,
      status: "Delivered",
      date: "2026-12-10",
    },
    {
      id: "ORD-2026-1038",
      customerName: "Meera Kapoor",
      customerEmail: "meera.k@example.com",
      city: "Jaipur, India",
      itemsSummary: "Lavender Designer Sharara (L)",
      totalAmount: 26200,
      status: "Pending",
      date: "2026-12-09",
    },
    {
      id: "ORD-2026-1037",
      customerName: "Simran Gill",
      customerEmail: "simran.g@example.com",
      city: "Toronto, Canada",
      itemsSummary: "Midnight Purple Velvet Lehenga (Custom)",
      totalAmount: 46800,
      status: "Cancelled",
      date: "2026-12-07",
    },
  ];

  const seedCustomers: AdminDemoCustomer[] = [
    {
      id: "cust-1",
      name: "Ananya Deshmukh",
      email: "ananya.d@example.com",
      phone: "+91 9820100101",
      city: "Mumbai, India",
      ordersCount: 3,
      totalSpent: 98500,
      recentOrders: ["ORD-2026-1042", "ORD-2026-1018"],
    },
    {
      id: "cust-2",
      name: "Rhea Malhotra",
      email: "rhea.m@example.com",
      phone: "+44 7700900412",
      city: "London, UK",
      ordersCount: 2,
      totalSpent: 81500,
      recentOrders: ["ORD-2026-1041"],
    },
    {
      id: "cust-3",
      name: "Kavya Iyer",
      email: "kavya.i@example.com",
      phone: "+91 9845022311",
      city: "Bengaluru, India",
      ordersCount: 2,
      totalSpent: 56700,
      recentOrders: ["ORD-2026-1040"],
    },
    {
      id: "cust-4",
      name: "Zoya Khan",
      email: "zoya.k@example.com",
      phone: "+971 501234567",
      city: "Dubai, UAE",
      ordersCount: 4,
      totalSpent: 132000,
      recentOrders: ["ORD-2026-1039", "ORD-2026-1009"],
    },
  ];

  return {
    products: seedProducts,
    categories: seedCategories,
    orders: seedOrders,
    customers: seedCustomers,
    website: {
      heroTitle: `${activeClientConfig.brand.homepage.premiumHero.headlineLeft} ✦ ${activeClientConfig.brand.homepage.premiumHero.headlineRight}`,
      promoSubtext: activeClientConfig.brand.homepage.premiumHero.promoSubtext,
      announcementText: activeClientConfig.brand.homepage.announcements[0] ?? "",
      instagramHandle: activeClientConfig.brand.social.instagramHandle,
      contactEmail: activeClientConfig.brand.contact.email,
    },
  };
}
