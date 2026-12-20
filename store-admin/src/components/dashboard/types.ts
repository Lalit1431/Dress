export type StoreAdminTab =
  | "overview"
  | "products"
  | "categories"
  | "inventory"
  | "customization"
  | "staff";

export type DashboardLang = "en" | "mr";

export type BusinessMode = "catalogue_only" | "catalogue_whatsapp" | "ecommerce";

export interface PackageDisplayMeta {
  label: string;
  productLimit: number;
  storageLimitLabel: string;
  staffLimit: number;
}

export const PACKAGE_DISPLAY_META: Record<string, PackageDisplayMeta> = {
  basic: {
    label: "Starter",
    productLimit: 50,
    storageLimitLabel: "500 MB",
    staffLimit: 1,
  },
  premium: {
    label: "Business",
    productLimit: 250,
    storageLimitLabel: "2 GB",
    staffLimit: 2,
  },
  advanced: {
    label: "Premium",
    productLimit: 1000,
    storageLimitLabel: "5 GB",
    staffLimit: 10,
  },
};

export function getPackageDisplayMeta(packageId?: string): PackageDisplayMeta {
  return (
    PACKAGE_DISPLAY_META[packageId ?? ""] ?? {
      label: packageId ? packageId.charAt(0).toUpperCase() + packageId.slice(1) : "Starter",
      productLimit: 50,
      storageLimitLabel: "500 MB",
      staffLimit: 1,
    }
  );
}

export function getInitials(name?: string | null, fallback = "ST"): string {
  const cleaned = (name ?? "").trim();
  if (!cleaned) return fallback;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export const DASHBOARD_COPY = {
  en: {
    dashboardOverview: "Dashboard Overview",
    products: "Products",
    categories: "Categories",
    inventory: "Inventory",
    customization: "Website Settings",
    staff: "Staff Management",
    overviewGroup: "Overview",
    catalogGroup: "Catalog",
    salesGroup: "Sales",
    storefrontGroup: "Storefront",
    accountGroup: "Account",
    orders: "Orders",
    signOut: "Sign Out",
    viewWebsite: "View Website",
    welcomePrefix: "Welcome back,",
    welcomeSub: "Store performance, inventory alerts, and package usage",
    addProduct: "Add Product",
    addCategory: "Add Category",
    manageInventory: "Manage Inventory",
    totalProducts: "Total Products",
    totalOrders: "Total Orders",
    totalRevenue: "Total Revenue",
    lowStockProducts: "Low Stock Products",
    revenueTrend: "Revenue & Sales Trend",
    orderDistribution: "Order Status Distribution",
    recentOrders: "Recent Orders",
    lowStockAlerts: "Low-Stock Alerts",
    packageAndDomain: "Package & Domain",
    restock: "Restock",
  },
  mr: {
    dashboardOverview: "डॅशबोर्ड आढावा",
    products: "उत्पादने",
    categories: "श्रेण्या",
    inventory: "इन्व्हेंटरी",
    customization: "वेबसाइट सेटिंग्ज",
    staff: "स्टाफ व्यवस्थापन",
    overviewGroup: "आढावा",
    catalogGroup: "कॅटलॉग",
    salesGroup: "विक्री",
    storefrontGroup: "स्टोअरफ्रंट",
    accountGroup: "खाते",
    orders: "ऑर्डर्स",
    signOut: "साइन आउट",
    viewWebsite: "वेबसाइट पहा",
    welcomePrefix: "पुन्हा स्वागत आहे,",
    welcomeSub: "स्टोअर कामगिरी, इन्व्हेंटरी सूचना आणि पॅकेज वापर",
    addProduct: "उत्पादन जोडा",
    addCategory: "श्रेणी जोडा",
    manageInventory: "इन्व्हेंटरी व्यवस्थापित करा",
    totalProducts: "एकूण उत्पादने",
    totalOrders: "एकूण ऑर्डर्स",
    totalRevenue: "एकूण महसूल",
    lowStockProducts: "कमी स्टॉक उत्पादने",
    revenueTrend: "महसूल आणि विक्री कल",
    orderDistribution: "ऑर्डर स्थिती वितरण",
    recentOrders: "अलीकडील ऑर्डर्स",
    lowStockAlerts: "कमी स्टॉक सूचना",
    packageAndDomain: "पॅकेज आणि डोमेन",
    restock: "स्टॉक भरा",
  },
} as const;
