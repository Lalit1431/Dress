import type { CustomFieldPrimitiveValue } from "@shared/extensions/types";
import { resolveApiUrl } from "@/components/clientApi";
import type { DashboardLang } from "@/components/dashboard/types";

export interface AdminProductColor {
  id: string;
  name: string;
  hex: string;
}

export interface AdminProductVariant {
  id?: string;
  sku: string;
  size: string;
  colorId: string;
  colorName: string;
  colorHex: string;
  quantity: number;
  reservedQuantity?: number;
  availableQuantity?: number;
  lowStockThreshold: number;
  priceOverrideInr: number | null;
  originalPriceOverrideInr: number | null;
  isActive: boolean;
}

export interface AdminProductItem {
  id: string;
  categoryId: string;
  slug: string;
  code: string;
  name: string;
  priceInr: number;
  originalPriceInr: number | null;
  shortDescription: string;
  fabric: string;
  isActive: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isTrending: boolean;
  sizes: string[];
  colors: Array<{ id?: string; name: string; hex: string }>;
  images: Array<{
    id: string;
    r2Key: string;
    url: string;
    altText: string;
    colorId?: string | null;
    colorName?: string | null;
    variantSku?: string | null;
    isPrimary?: boolean;
  }>;
  variants?: AdminProductVariant[];
  totalStock: number;
  customFields?: Record<string, CustomFieldPrimitiveValue>;
}

export interface AdminCategoryItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  gridSpan?: string;
  sortOrder?: number;
  isActive: boolean;
}

export interface AdminProductImageInput {
  r2Key: string;
  url: string;
  altText?: string;
  colorId?: string | null;
  colorName?: string | null;
  variantSku?: string | null;
  isPrimary?: boolean;
}

export function resolveAdminImagePreviewUrl(img: { r2Key?: string; url?: string }): string {
  const directKey = (img.r2Key ?? "").trim();
  if (directKey && directKey.startsWith("tenants/")) {
    return resolveApiUrl(`/api/media/object?key=${encodeURIComponent(directKey)}`);
  }
  const url = (img.url ?? "").trim();
  if (!url) return "";
  if (url.startsWith("tenants/")) {
    return resolveApiUrl(`/api/media/object?key=${encodeURIComponent(url)}`);
  }
  if (url.startsWith("/api/public/media") || url.startsWith("/api/media/object")) {
    try {
      const parsed = new URL(url, "https://placeholder.local");
      const embeddedKey = parsed.searchParams.get("key")?.trim() ?? "";
      if (embeddedKey.startsWith("tenants/")) {
        return resolveApiUrl(`/api/media/object?key=${encodeURIComponent(embeddedKey)}`);
      }
    } catch {
      // fall through
    }
  }
  if (url.startsWith("/api/")) {
    return resolveApiUrl(url);
  }
  return url;
}

export const PRODUCTS_COPY: Record<
  DashboardLang,
  {
    pageTitle: string;
    pageSubtitle: string;
    addProduct: string;
    bulkUpload: string;
    bulkExport: string;
    searchPlaceholder: string;
    allCategories: string;
    allStatuses: string;
    activeStatus: string;
    hiddenStatus: string;
    showingCount: (visible: number, total: number, page: number, totalPages: number) => string;
    quotaLabel: (used: number, max: number) => string;
    columns: {
      image: string;
      name: string;
      sku: string;
      category: string;
      price: string;
      stock: string;
      status: string;
      actions: string;
    };
    edit: string;
    activate: string;
    deactivate: string;
    delete: string;
    previous: string;
    next: string;
    emptyTitle: string;
    emptySub: string;
    selectedCount: (count: number) => string;
    clearSelection: string;
    inStock: string;
    lowStock: string;
    outOfStock: string;
    modal: {
      addTitle: string;
      editTitle: string;
      basicSection: string;
      pricingSection: string;
      inventorySection: string;
      imagesSection: string;
      statusSection: string;
      productName: string;
      skuCode: string;
      category: string;
      shortDescription: string;
      materialSpec: string;
      sellingPrice: string;
      originalPrice: string;
      initialStock: string;
      sizesLabel: string;
      sizesPlaceholder: string;
      colorName: string;
      colorHex: string;
      uploadImage: string;
      uploadingProgress: (pct: number) => string;
      isActiveLabel: string;
      isNewArrival: string;
      isBestSeller: string;
      isTrending: string;
      cancel: string;
      saveCreate: string;
      saveUpdate: string;
      saving: string;
    };
  }
> = {
  en: {
    pageTitle: "Products Catalog",
    pageSubtitle: "Manage products, pricing, variants, stock, and visibility.",
    addProduct: "Add Product",
    bulkUpload: "Bulk Upload",
    bulkExport: "Bulk Export",
    searchPlaceholder: "Search by product name or SKU...",
    allCategories: "All Categories",
    allStatuses: "All Statuses",
    activeStatus: "Active",
    hiddenStatus: "Hidden",
    showingCount: (visible, total, page, totalPages) =>
      `Showing ${visible} of ${total} products · Page ${page} of ${totalPages}`,
    quotaLabel: (used, max) => `Plan usage: ${used} / ${max} products`,
    columns: {
      image: "Image",
      name: "Product",
      sku: "SKU",
      category: "Category",
      price: "Selling Price",
      stock: "Stock",
      status: "Status",
      actions: "Actions",
    },
    edit: "Edit",
    activate: "Activate",
    deactivate: "Deactivate",
    delete: "Delete",
    previous: "Previous",
    next: "Next",
    emptyTitle: "No products found",
    emptySub: "Try adjusting your filters or add a new product to get started.",
    selectedCount: (count) => `${count} selected`,
    clearSelection: "Clear selection",
    inStock: "in stock",
    lowStock: "Low stock",
    outOfStock: "Out of stock",
    modal: {
      addTitle: "Add New Product",
      editTitle: "Edit Product",
      basicSection: "Basic Information",
      pricingSection: "Pricing",
      inventorySection: "Inventory & Variants",
      imagesSection: "Product Images",
      statusSection: "Product Status & Flags",
      productName: "Product Name",
      skuCode: "SKU Code",
      category: "Category",
      shortDescription: "Short Description",
      materialSpec: "Material / Specification",
      sellingPrice: "Selling Price (INR)",
      originalPrice: "Original / MRP Price (INR, optional)",
      initialStock: "Initial Stock Quantity",
      sizesLabel: "Sizes / Variants (comma separated)",
      sizesPlaceholder: "e.g. Standard, S, M, L",
      colorName: "Primary Colour / Finish",
      colorHex: "Colour Swatch",
      uploadImage: "Upload Product Image (JPEG, PNG, WebP, AVIF)",
      uploadingProgress: (pct) => `Uploading image... ${pct}%`,
      isActiveLabel: "Active (visible on storefront)",
      isNewArrival: "Mark as New Arrival",
      isBestSeller: "Mark as Best Seller",
      isTrending: "Mark as Trending",
      cancel: "Cancel",
      saveCreate: "Create Product",
      saveUpdate: "Save Changes",
      saving: "Saving...",
    },
  },
  mr: {
    pageTitle: "उत्पादने कॅटलॉग",
    pageSubtitle: "उत्पादने, किंमती, प्रकार, स्टॉक आणि स्थिती व्यवस्थापित करा.",
    addProduct: "उत्पादन जोडा",
    bulkUpload: "बल्क अपलोड",
    bulkExport: "बल्क एक्सपोर्ट",
    searchPlaceholder: "उत्पादनाचे नाव किंवा SKU द्वारे शोधा...",
    allCategories: "सर्व श्रेण्या",
    allStatuses: "सर्व स्थिती",
    activeStatus: "सक्रिय",
    hiddenStatus: "लपवलेले",
    showingCount: (visible, total, page, totalPages) =>
      `${total} पैकी ${visible} उत्पादने · पान ${page} / ${totalPages}`,
    quotaLabel: (used, max) => `प्लॅन वापर: ${used} / ${max} उत्पादने`,
    columns: {
      image: "फोटो",
      name: "उत्पादन",
      sku: "SKU",
      category: "श्रेणी",
      price: "विक्री किंमत",
      stock: "स्टॉक",
      status: "स्थिती",
      actions: "क्रिया",
    },
    edit: "संपादित करा",
    activate: "सक्रिय करा",
    deactivate: "निष्क्रिय करा",
    delete: "हटवा",
    previous: "मागील",
    next: "पुढील",
    emptyTitle: "कोणतीही उत्पादने आढळली नाहीत",
    emptySub: "फिल्टर बदला किंवा नवीन उत्पादन जोडा.",
    selectedCount: (count) => `${count} निवडलेली`,
    clearSelection: "निवड रद्द करा",
    inStock: "स्टॉकमध्ये",
    lowStock: "कमी स्टॉक",
    outOfStock: "स्टॉक संपला",
    modal: {
      addTitle: "नवीन उत्पादन जोडा",
      editTitle: "उत्पादन संपादित करा",
      basicSection: "मूलभूत माहिती",
      pricingSection: "किंमत तपशील",
      inventorySection: "इन्व्हेंटरी आणि प्रकार",
      imagesSection: "उत्पादनाचे फोटो",
      statusSection: "स्थिती आणि टॅग",
      productName: "उत्पादनाचे नाव",
      skuCode: "SKU कोड",
      category: "श्रेणी",
      shortDescription: "संक्षिप्त वर्णन",
      materialSpec: "साहित्य / तपशील",
      sellingPrice: "विक्री किंमत (INR)",
      originalPrice: "मूळ किंमत (INR, पर्यायी)",
      initialStock: "सुरुवातीचा स्टॉक",
      sizesLabel: "आकार / प्रकार (स्वल्पविरामाने वेगळे)",
      sizesPlaceholder: "उदा. Standard, S, M, L",
      colorName: "रंग / फिनिश",
      colorHex: "रंग निवड",
      uploadImage: "फोटो अपलोड करा (JPEG, PNG, WebP, AVIF)",
      uploadingProgress: (pct) => `फोटो अपलोड होत आहे... ${pct}%`,
      isActiveLabel: "सक्रिय (वेबसाइटवर दिसेल)",
      isNewArrival: "नवीन आगमन",
      isBestSeller: "बेस्ट सेलर",
      isTrending: "ट्रेंडिंग",
      cancel: "रद्द करा",
      saveCreate: "उत्पादन तयार करा",
      saveUpdate: "बदल जतन करा",
      saving: "जतन होत आहे...",
    },
  },
};
