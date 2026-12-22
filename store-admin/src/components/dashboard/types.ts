export type StoreAdminTab =
  | "overview"
  | "products"
  | "categories"
  | "inventory"
  | "orders"
  | "payments"
  | "payment-settings"
  | "customers"
  | "customization"
  | "staff";

export type DashboardLang = "en" | "mr";

export type BusinessMode = "catalogue_only" | "catalogue_whatsapp" | "ecommerce";

export const UPGRADE_CONTACT_EMAIL = "webbharari@gmail.com";

export const PACKAGE_LABELS: Record<string, string> = {
  basic: "Starter",
  premium: "Business",
  advanced: "Premium",
};

export function getPackageLabel(packageId?: string | null, fallbackName?: string | null): string {
  if (packageId && PACKAGE_LABELS[packageId]) {
    return PACKAGE_LABELS[packageId];
  }
  if (fallbackName && fallbackName.trim()) {
    return fallbackName;
  }
  return packageId ? packageId.charAt(0).toUpperCase() + packageId.slice(1) : "Starter";
}

export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${bytes} B`;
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
    customers: "Customers",
    customization: "Website Settings",
    staff: "Staff Management",
    overviewGroup: "Overview",
    catalogGroup: "Catalog",
    salesGroup: "Sales",
    storefrontGroup: "Storefront",
    accountGroup: "Account",
    orders: "Orders",
    payments: "Payments & Refunds",
    paymentSettings: "Payment Settings",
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
    customers: "ग्राहक",
    customization: "वेबसाइट सेटिंग्ज",
    staff: "स्टाफ व्यवस्थापन",
    overviewGroup: "आढावा",
    catalogGroup: "कॅटलॉग",
    salesGroup: "विक्री",
    storefrontGroup: "स्टोअरफ्रंट",
    accountGroup: "खाते",
    orders: "ऑर्डर्स",
    payments: "पेमेंट्स आणि रिफंड्स",
    paymentSettings: "पेमेंट सेटिंग्ज",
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
