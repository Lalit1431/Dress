"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  LogOut,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { cn, formatINR } from "@/lib/utils";
import { adminApiFetch, setInMemoryCsrfToken, uploadTenantMedia } from "./clientApi";
import { StoreAdminAuthScreen } from "./StoreAdminAuthScreen";
import { StoreAdminHeader } from "./dashboard/StoreAdminHeader";
import { StoreAdminSidebar } from "./dashboard/StoreAdminSidebar";
import { StoreDashboardOverview } from "./dashboard/StoreDashboardOverview";
import {
  getPackageDisplayMeta,
  type BusinessMode,
  type DashboardLang,
  type StoreAdminTab,
} from "./dashboard/types";

interface StoreSummaryOption {
  tenantId: string;
  slug: string;
  businessName: string;
  packageId: string;
  roleId: string;
}

interface AdminContextPayload {
  authenticated: boolean;
  needsStoreSelection?: boolean;
  accessMode: "platform_store_admin" | "tenant_custom_domain";
  trustedHostname?: string | null;
  user?: { id: string; email: string; fullName: string };
  tenant?: {
    id: string;
    slug: string;
    businessName: string;
    industryType: string;
    packageId: string;
    businessMode?: BusinessMode;
    status: string;
  };
  role?: { id: string; name: string; isConfigurable: boolean };
  permissions?: string[];
  enabledFeatures?: string[];
  stores?: StoreSummaryOption[];
  summary?: {
    productCount: number;
    activeProductCount: number;
    categoryCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    orderCount: number;
  };
}

interface AdminProductItem {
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
  colors: Array<{ name: string; hex: string }>;
  images: Array<{ id: string; r2Key: string; url: string; altText: string }>;
  totalStock: number;
}

interface AdminCategoryItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  isActive: boolean;
}

interface AdminInventoryItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  size: string;
  colorName: string;
  quantity: number;
  lowStockThreshold: number;
}

interface AdminStaffItem {
  membershipId: string;
  userId: string;
  email: string;
  fullName: string;
  roleId: string;
  roleName: string;
  isConfigurable: boolean;
  customPermissions: string[] | null;
  status: string;
}

export function StoreAdminApp({
  initialAccessMode,
}: {
  initialAccessMode: "platform_store_admin" | "tenant_custom_domain";
}) {
  const [ctx, setCtx] = useState<AdminContextPayload | null>(null);
  const [loadingCtx, setLoadingCtx] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<StoreAdminTab>("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [lang, setLang] = useState<DashboardLang>("en");

  // Auth states
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "forgot" | "reset">("login");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Module data states
  const [products, setProducts] = useState<AdminProductItem[]>([]);
  const [prodTotal, setProdTotal] = useState(0);
  const [prodPage, setProdPage] = useState(1);
  const [prodTotalPages, setProdTotalPages] = useState(1);
  const [prodSearch, setProdSearch] = useState("");

  const [categories, setCategories] = useState<AdminCategoryItem[]>([]);
  const [inventoryItems, setInventoryItems] = useState<AdminInventoryItem[]>([]);
  const [staffList, setStaffList] = useState<AdminStaffItem[]>([]);
  const [availableTenantPerms, setAvailableTenantPerms] = useState<
    Array<{ id: string; description: string }>
  >([]);

  // Product Form
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [prodName, setProdName] = useState("");
  const [prodCode, setProdCode] = useState("");
  const [prodCategoryId, setProdCategoryId] = useState("");
  const [prodPrice, setProdPrice] = useState("24900");
  const [prodOriginalPrice, setProdOriginalPrice] = useState("");
  const [prodDescription, setProdDescription] = useState("");
  const [prodSizes, setProdSizes] = useState("S, M, L");
  const [prodColorName, setProdColorName] = useState("Royal Burgundy");
  const [prodColorHex, setProdColorHex] = useState("#651C32");
  const [prodStock, setProdStock] = useState("10");
  const [prodImages, setProdImages] = useState<Array<{ r2Key: string; url: string }>>([]);

  // Category Form
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catTitle, setCatTitle] = useState("");
  const [catSubtitle, setCatSubtitle] = useState("");

  // Inventory Form & Draft Quantities
  const [invProductId, setInvProductId] = useState("");
  const [invSku, setInvSku] = useState("");
  const [invSize, setInvSize] = useState("Free Size");
  const [invColorName, setInvColorName] = useState("Gold");
  const [invQuantity, setInvQuantity] = useState("5");
  const [invDraftQty, setInvDraftQty] = useState<Record<string, string>>({});

  // Customization Form
  const [custBusinessName, setCustBusinessName] = useState("");
  const [custTagline, setCustTagline] = useState("");
  const [custLogoUrl, setCustLogoUrl] = useState("");
  const [custLogoR2Key, setCustLogoR2Key] = useState("");
  const [custPrimaryColor, setCustPrimaryColor] = useState("#651C32");
  const [custAccentColor, setCustAccentColor] = useState("#C5A46D");
  const [custBgColor, setCustBgColor] = useState("#F9F5EF");
  const [custDisplayFont, setCustDisplayFont] = useState("Playfair Display");
  const [custDesignVariant, setCustDesignVariant] = useState<"basic" | "premium" | "jewellery">("premium");
  const [custJewelleryStyleMode, setCustJewelleryStyleMode] = useState<"both" | "luxury" | "fashion">("both");
  const [custBannerHeadline, setCustBannerHeadline] = useState("");
  const [custWhatsapp, setCustWhatsapp] = useState("");
  const [custEmail, setCustEmail] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [custAddress, setCustAddress] = useState("");
  const [custSeoDesc, setCustSeoDesc] = useState("");
  const [custShippingNote, setCustShippingNote] = useState("");

  // Staff Invite Form
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState("store_manager");
  const [inviteCustomPerms, setInviteCustomPerms] = useState<string[]>([
    "store:products:read",
    "store:orders:read",
  ]);

  const fetchAndApplyContext = useCallback(
    async (isCancelled: () => boolean = () => false) => {
      const res = await adminApiFetch<AdminContextPayload>("/api/store-admin/context");
      if (isCancelled()) return;
      if (res.ok) {
        setCtx(res.data);
      } else {
        setCtx({ authenticated: false, accessMode: initialAccessMode });
      }
      setLoadingCtx(false);
    },
    [initialAccessMode]
  );

  const loadContext = useCallback(async () => {
    setLoadingCtx(true);
    await fetchAndApplyContext();
  }, [fetchAndApplyContext]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get("mode");
    const tokenParam = params.get("token");
    if (modeParam === "reset" || tokenParam) {
      setAuthMode("reset");
      if (tokenParam) {
        setResetToken(tokenParam);
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => fetchAndApplyContext(() => cancelled));
    return () => {
      cancelled = true;
    };
  }, [fetchAndApplyContext]);

  const enabledFeatures = new Set(ctx?.enabledFeatures ?? []);
  const permissions = new Set(ctx?.permissions ?? []);

  const loadTabData = useCallback(
    async (tab: StoreAdminTab, isCancelled: () => boolean = () => false) => {
      if (!ctx?.authenticated || ctx.needsStoreSelection) return;
      if (tab === "overview") {
        const tasks: Array<Promise<void>> = [];
        if (enabledFeatures.has("inventoryManagement") && permissions.has("store:inventory:read")) {
          tasks.push(
            adminApiFetch<{ items?: AdminInventoryItem[] }>("/api/store-admin/inventory").then(
              (iRes) => {
                if (!isCancelled() && iRes.ok && iRes.data.items) {
                  setInventoryItems(iRes.data.items);
                }
              }
            )
          );
        }
        if (enabledFeatures.has("adminDashboard") && permissions.has("store:memberships:manage")) {
          tasks.push(
            adminApiFetch<{
              staff?: AdminStaffItem[];
              availableTenantPermissions?: Array<{ id: string; description: string }>;
            }>("/api/store-admin/staff").then((sRes) => {
              if (!isCancelled() && sRes.ok) {
                setStaffList(sRes.data.staff ?? []);
                setAvailableTenantPerms(sRes.data.availableTenantPermissions ?? []);
              }
            })
          );
        }
        await Promise.all(tasks);
      } else if (tab === "products" && enabledFeatures.has("productManagement")) {
        const qs = new URLSearchParams({
          page: String(prodPage),
          pageSize: "10",
          ...(prodSearch.trim() ? { q: prodSearch.trim() } : {}),
        });
        const [pRes, cRes] = await Promise.all([
          adminApiFetch<{ items?: AdminProductItem[]; total?: number; totalPages?: number }>(
            `/api/store-admin/products?${qs.toString()}`
          ),
          adminApiFetch<{ items?: AdminCategoryItem[] }>("/api/store-admin/categories"),
        ]);
        if (isCancelled()) return;
        if (pRes.ok && pRes.data.items) {
          setProducts(pRes.data.items);
          setProdTotal(pRes.data.total ?? 0);
          setProdTotalPages(pRes.data.totalPages ?? 1);
        }
        if (cRes.ok && cRes.data.items) {
          setCategories(cRes.data.items);
          if (!prodCategoryId && cRes.data.items[0]) {
            setProdCategoryId(cRes.data.items[0].id);
          }
        }
      } else if (tab === "categories" && enabledFeatures.has("categoryManagement")) {
        const cRes = await adminApiFetch<{ items?: AdminCategoryItem[] }>("/api/store-admin/categories");
        if (!isCancelled() && cRes.ok && cRes.data.items) setCategories(cRes.data.items);
      } else if (tab === "inventory" && enabledFeatures.has("inventoryManagement")) {
        const [iRes, pRes] = await Promise.all([
          adminApiFetch<{ items?: AdminInventoryItem[] }>("/api/store-admin/inventory"),
          adminApiFetch<{ items?: AdminProductItem[] }>("/api/store-admin/products?page=1&pageSize=50"),
        ]);
        if (isCancelled()) return;
        if (iRes.ok && iRes.data.items) {
          setInventoryItems(iRes.data.items);
          setInvDraftQty(
            Object.fromEntries(iRes.data.items.map((item) => [item.id, String(item.quantity)]))
          );
        }
        if (pRes.ok && pRes.data.items) {
          setProducts(pRes.data.items);
          if (!invProductId && pRes.data.items[0]) {
            setInvProductId(pRes.data.items[0].id);
          }
        }
      } else if (tab === "customization" && enabledFeatures.has("websiteManagement")) {
        const res = await adminApiFetch<{
          customization?: {
            brand: {
              businessName?: string;
              tagline?: string;
              logoUrl?: string;
              logoR2Key?: string;
              colors?: { primary?: string; accent?: string; background?: string };
              typography?: { displayFont?: string };
            };
            homepage: {
              designVariant?: "basic" | "premium" | "jewellery";
              jewelleryTemplate?: { styleMode?: "both" | "luxury" | "fashion" };
              basicHero?: { headline?: string };
            };
            contact: {
              whatsappNumber?: string;
              email?: string;
              phoneNumber?: string;
              address?: string;
            };
            seo?: { description?: string };
            policies: { shippingNote?: string };
          };
        }>("/api/store-admin/customization");
        if (!isCancelled() && res.ok && res.data.customization) {
          const c = res.data.customization;
          setCustBusinessName(c.brand.businessName ?? "");
          setCustTagline(c.brand.tagline ?? "");
          setCustLogoUrl(c.brand.logoUrl ?? "");
          setCustLogoR2Key(c.brand.logoR2Key ?? "");
          setCustPrimaryColor(c.brand.colors?.primary ?? "#651C32");
          setCustAccentColor(c.brand.colors?.accent ?? "#C5A46D");
          setCustBgColor(c.brand.colors?.background ?? "#F9F5EF");
          setCustDisplayFont(c.brand.typography?.displayFont ?? "Playfair Display");
          setCustDesignVariant(
            c.homepage.designVariant === "basic" ||
              c.homepage.designVariant === "jewellery" ||
              c.homepage.designVariant === "premium"
              ? c.homepage.designVariant
              : "premium"
          );
          const styleMode = c.homepage.jewelleryTemplate?.styleMode;
          setCustJewelleryStyleMode(
            styleMode === "luxury" || styleMode === "fashion" ? styleMode : "both"
          );
          setCustBannerHeadline(c.homepage.basicHero?.headline ?? "");
          setCustWhatsapp(c.contact.whatsappNumber ?? "");
          setCustEmail(c.contact.email ?? "");
          setCustPhone(c.contact.phoneNumber ?? "");
          setCustAddress(c.contact.address ?? "");
          setCustSeoDesc(c.seo?.description ?? "");
          setCustShippingNote(c.policies.shippingNote ?? "");
        }
      } else if (tab === "staff" && permissions.has("store:memberships:manage")) {
        const sRes = await adminApiFetch<{
          staff?: AdminStaffItem[];
          availableTenantPermissions?: Array<{ id: string; description: string }>;
        }>("/api/store-admin/staff");
        if (!isCancelled() && sRes.ok) {
          setStaffList(sRes.data.staff ?? []);
          setAvailableTenantPerms(sRes.data.availableTenantPermissions ?? []);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctx?.authenticated, ctx?.needsStoreSelection, ctx?.tenant?.id, prodPage, prodSearch]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get("mode");
    const tokenParam = params.get("token");
    if (modeParam === "reset" || tokenParam) {
      setAuthMode("reset");
      if (tokenParam) {
        setResetToken(tokenParam);
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => loadTabData(activeTab, () => cancelled));
    return () => {
      cancelled = true;
    };
  }, [activeTab, loadTabData]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setStatusMessage(null);

    if (authMode === "forgot") {
      setAuthSubmitting(true);
      try {
        const res = await adminApiFetch<{ message?: string; error?: string }>("/api/auth/forgot-password", {
          method: "POST",
          body: JSON.stringify({ email: loginEmail.trim() }),
        });
        if (!res.ok) {
          setAuthError(res.data.error ?? "Unable to process password reset request.");
          return;
        }
        setStatusMessage(
          res.data.message ??
            "If an account exists for this email, password reset instructions have been sent."
        );
      } finally {
        setAuthSubmitting(false);
      }
      return;
    }

    if (authMode === "reset") {
      if (!resetToken.trim() || newPassword.length < 8) {
        setAuthError("A valid reset token and a new password (min 8 characters) are required.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setAuthError("New password and confirmation do not match.");
        return;
      }
      setAuthSubmitting(true);
      try {
        const res = await adminApiFetch<{ ok?: boolean; message?: string; error?: string }>(
          "/api/auth/reset-password",
          {
            method: "POST",
            body: JSON.stringify({
              token: resetToken.trim(),
              newPassword,
            }),
          }
        );
        if (!res.ok) {
          setAuthError(res.data.error ?? "Invalid or expired password reset link.");
          return;
        }
        setResetToken("");
        setNewPassword("");
        setConfirmPassword("");
        setAuthMode("login");
        setStatusMessage(res.data.message ?? "Password updated. Please sign in.");
        if (typeof window !== "undefined" && window.location.search) {
          window.history.replaceState({}, "", window.location.pathname);
        }
      } finally {
        setAuthSubmitting(false);
      }
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await adminApiFetch<{ error?: string; csrfToken?: string }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
          portal: "store_admin",
        }),
      });
      if (!res.ok) {
        setAuthError(res.data.error ?? "Sign-in failed.");
        return;
      }
      if (res.data.csrfToken) setInMemoryCsrfToken(res.data.csrfToken);
      setLoginPassword("");
      await loadContext();
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSelectStore = async (tenantId: string) => {
    const res = await adminApiFetch<{ error?: string; csrfToken?: string }>("/api/auth/select-store", {
      method: "POST",
      body: JSON.stringify({ tenantId }),
    });
    if (!res.ok) {
      setStatusMessage(res.data.error ?? "Could not switch store.");
      return;
    }
    if (res.data.csrfToken) setInMemoryCsrfToken(res.data.csrfToken);
    setActiveTab("overview");
    await loadContext();
  };

  const handleLogout = async () => {
    await adminApiFetch("/api/auth/logout", { method: "POST" });
    setCtx({ authenticated: false, accessMode: initialAccessMode });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedOriginalPrice = prodOriginalPrice.trim()
      ? Number(prodOriginalPrice.trim())
      : null;
    const payload = {
      name: prodName,
      code: prodCode,
      categoryId: prodCategoryId,
      priceInr: Number(prodPrice),
      originalPriceInr:
        parsedOriginalPrice !== null && Number.isFinite(parsedOriginalPrice)
          ? parsedOriginalPrice
          : null,
      shortDescription: prodDescription,
      sizes: prodSizes.split(",").map((s) => s.trim()).filter(Boolean),
      colors: [{ name: prodColorName, hex: prodColorHex }],
      initialStock: Number(prodStock),
      images: prodImages,
    };
    const res = editingProdId
      ? await adminApiFetch(`/api/store-admin/products/${editingProdId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        })
      : await adminApiFetch("/api/store-admin/products", {
          method: "POST",
          body: JSON.stringify(payload),
        });
    setStatusMessage(
      res.ok ? (editingProdId ? "Product updated." : "Product created.") : String((res.data as { error?: string }).error)
    );
    if (res.ok) {
      setEditingProdId(null);
      setProdName("");
      setProdCode("");
      setProdOriginalPrice("");
      setProdDescription("");
      setProdImages([]);
      await loadTabData("products");
    }
  };

  const handleProductFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const uploaded = await uploadTenantMedia("products", file);
    if (!uploaded.ok || !uploaded.r2Key || !uploaded.publicUrl) {
      setStatusMessage(uploaded.error ?? "Image upload failed.");
      return;
    }
    setProdImages((prev) => [...prev, { r2Key: uploaded.r2Key!, url: uploaded.publicUrl! }]);
  };

  const handleRemoveImage = async (idx: number, r2Key: string) => {
    if (r2Key.startsWith("tenants/")) {
      await adminApiFetch(`/api/media/object?key=${encodeURIComponent(r2Key)}`, { method: "DELETE" });
    }
    setProdImages((prev) => prev.filter((_, i) => i !== idx));
  };

  if (loadingCtx) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-16 text-center text-sm text-muted-text">
        Loading Store Admin workspace...
      </div>
    );
  }

  if (!ctx?.authenticated) {
    return (
      <StoreAdminAuthScreen
        initialAccessMode={initialAccessMode}
        authMode={authMode}
        loginEmail={loginEmail}
        loginPassword={loginPassword}
        resetToken={resetToken}
        newPassword={newPassword}
        confirmPassword={confirmPassword}
        authError={authError}
        statusMessage={statusMessage}
        authSubmitting={authSubmitting}
        onLoginEmailChange={setLoginEmail}
        onLoginPasswordChange={setLoginPassword}
        onResetTokenChange={setResetToken}
        onNewPasswordChange={setNewPassword}
        onConfirmPasswordChange={setConfirmPassword}
        onSwitchMode={(mode) => {
          setAuthMode(mode);
          setAuthError(null);
          setStatusMessage(null);
        }}
        onSubmit={handleSignIn}
      />
    );
  }

  if (ctx.needsStoreSelection || !ctx.tenant) {
    return (
      <section className="mx-auto max-w-3xl px-6 py-16">
        <div className="border border-gold/30 bg-white p-8">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-burgundy">
                Shared Store Portal
              </p>
              <h1 className="mt-1 font-display text-2xl text-charcoal">Select a Store to Manage</h1>
              <p className="mt-1 text-xs text-muted-text">Signed in as {ctx.user?.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-gold/40 px-3 py-1.5 text-xs"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {(ctx.stores ?? []).map((st) => (
              <button
                key={st.tenantId}
                type="button"
                onClick={() => handleSelectStore(st.tenantId)}
                className="flex cursor-pointer flex-col items-start border border-gold/35 bg-ivory p-5 text-left transition-colors hover:border-burgundy"
              >
                <span className="font-display text-lg text-charcoal">{st.businessName}</span>
                <span className="mt-1 text-xs uppercase tracking-wider text-burgundy">
                  Package: {st.packageId} · Role: {st.roleId}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const allowedTabs: Record<StoreAdminTab, boolean> = {
    overview: true,
    products: enabledFeatures.has("productManagement") && permissions.has("store:products:read"),
    categories: enabledFeatures.has("categoryManagement") && permissions.has("store:categories:read"),
    inventory: enabledFeatures.has("inventoryManagement") && permissions.has("store:inventory:read"),
    customization: enabledFeatures.has("websiteManagement") && permissions.has("store:settings:read"),
    staff: enabledFeatures.has("adminDashboard") && permissions.has("store:memberships:manage"),
  };

  const packageMeta = getPackageDisplayMeta(ctx.tenant.packageId);
  const businessMode: BusinessMode = ctx.tenant.businessMode ?? "catalogue_whatsapp";
  const orderManagementEnabled =
    businessMode === "ecommerce" && enabledFeatures.has("orderManagement");
  const salesAnalyticsEnabled =
    businessMode === "ecommerce" && enabledFeatures.has("salesAnalytics");
  const domainLabel =
    ctx.accessMode === "tenant_custom_domain" && ctx.trustedHostname
      ? ctx.trustedHostname
      : `${ctx.tenant.slug}.webbharari.in`;
  const websiteUrl =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.hostname.endsWith(".localhost"))
      ? `http://${ctx.tenant.slug}.localhost:3000`
      : `https://${domainLabel}`;

  const toggleTheme = () => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark");
    }
  };

  return (
    <div className="flex min-h-[100dvh] w-full overflow-x-hidden bg-[#F8FAFC] font-[family-name:var(--font-admin-sans)] text-[#0F172A] antialiased dark:bg-[#0B1120] dark:text-[#F8FAFC]">
      <StoreAdminSidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onLogout={handleLogout}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        lang={lang}
        businessName={ctx.tenant.businessName}
        domainLabel={domainLabel}
        lowStockCount={ctx.summary?.lowStockCount ?? 0}
        orderCount={ctx.summary?.orderCount ?? 0}
        allowedTabs={allowedTabs}
        ordersEnabled={orderManagementEnabled}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <StoreAdminHeader
          activeTab={activeTab}
          lang={lang}
          onToggleLang={() => setLang((prev) => (prev === "en" ? "mr" : "en"))}
          onToggleTheme={toggleTheme}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebarCollapse={() => setSidebarCollapsed((prev) => !prev)}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          businessName={ctx.tenant.businessName}
          planLabel={packageMeta.label}
          websiteUrl={websiteUrl}
          userFullName={ctx.user?.fullName || ctx.user?.email || "Store Owner"}
          roleName={ctx.role?.name || "Store Member"}
          showStoreSwitcher={
            ctx.accessMode === "platform_store_admin" && (ctx.stores?.length ?? 0) > 1
          }
          currentTenantId={ctx.tenant.id}
          stores={ctx.stores ?? []}
          onSelectStore={handleSelectStore}
        />

        <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-4 p-4 lg:p-6">
          {statusMessage ? (
            <div className="flex items-center justify-between rounded-[8px] border border-[#F97316]/30 bg-[#FFEDD5] px-4 py-2.5 text-[13px] text-[#0F172A]">
              <span>{statusMessage}</span>
              <button
                type="button"
                onClick={() => setStatusMessage(null)}
                className="cursor-pointer font-medium underline"
              >
                Dismiss
              </button>
            </div>
          ) : null}

          <section className="space-y-6">
            {activeTab === "overview" ? (
              <StoreDashboardOverview
                lang={lang}
                businessName={ctx.tenant.businessName}
                packageId={ctx.tenant.packageId}
                businessMode={businessMode}
                tenantStatus={ctx.tenant.status}
                domainLabel={domainLabel}
                websiteUrl={websiteUrl}
                summary={
                  ctx.summary ?? {
                    productCount: 0,
                    activeProductCount: 0,
                    categoryCount: 0,
                    lowStockCount: 0,
                    outOfStockCount: 0,
                    orderCount: 0,
                  }
                }
                inventoryItems={inventoryItems}
                staffCount={allowedTabs.staff ? staffList.length : null}
                canAddProduct={allowedTabs.products && permissions.has("store:products:write")}
                canAddCategory={allowedTabs.categories && permissions.has("store:categories:write")}
                canManageInventory={allowedTabs.inventory}
                salesAnalyticsEnabled={salesAnalyticsEnabled}
                orderManagementEnabled={orderManagementEnabled}
                onSelectTab={setActiveTab}
              />
            ) : null}

            {activeTab === "products" ? (
              <div className="space-y-6">
                {permissions.has("store:products:write") ? (
                  <form onSubmit={handleSaveProduct} className="grid gap-3 border border-gold/25 bg-white p-6 sm:grid-cols-3">
                    <h2 className="sm:col-span-3 font-display text-lg text-charcoal">
                      {editingProdId ? "Edit Product" : "Add Product"}
                    </h2>
                    <input
                      required
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      placeholder="Product Name"
                      className="border border-gold/40 px-3 py-2 text-xs"
                    />
                    <input
                      required
                      value={prodCode}
                      onChange={(e) => setProdCode(e.target.value)}
                      placeholder="SKU Code"
                      className="border border-gold/40 px-3 py-2 text-xs"
                    />
                    <select
                      value={prodCategoryId}
                      onChange={(e) => setProdCategoryId(e.target.value)}
                      className="border border-gold/40 px-3 py-2 text-xs"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      required
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      placeholder="Price (INR)"
                      className="border border-gold/40 px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      value={prodOriginalPrice}
                      onChange={(e) => setProdOriginalPrice(e.target.value)}
                      placeholder="Original Price (INR, optional)"
                      className="border border-gold/40 px-3 py-2 text-xs"
                    />
                    <input
                      value={prodDescription}
                      onChange={(e) => setProdDescription(e.target.value)}
                      placeholder="Short Description"
                      className="border border-gold/40 px-3 py-2 text-xs"
                    />
                    <input
                      value={prodSizes}
                      onChange={(e) => setProdSizes(e.target.value)}
                      placeholder="Sizes (comma separated)"
                      className="border border-gold/40 px-3 py-2 text-xs"
                    />
                    <div className="flex gap-2">
                      <input
                        value={prodColorName}
                        onChange={(e) => setProdColorName(e.target.value)}
                        placeholder="Colour"
                        className="w-full border border-gold/40 px-3 py-2 text-xs"
                      />
                      <input
                        type="color"
                        aria-label="Product colour hex"
                        value={prodColorHex}
                        onChange={(e) => setProdColorHex(e.target.value)}
                        className="h-9 w-12 border border-gold/40"
                      />
                    </div>
                    {!editingProdId ? (
                      <input
                        type="number"
                        value={prodStock}
                        onChange={(e) => setProdStock(e.target.value)}
                        placeholder="Initial Stock"
                        className="border border-gold/40 px-3 py-2 text-xs"
                      />
                    ) : null}
                    <label className="sm:col-span-2 flex cursor-pointer items-center gap-2 border border-dashed border-gold/50 px-3 py-2 text-xs">
                      <Upload className="h-4 w-4 text-burgundy" />
                      <span>Upload R2 Image (JPEG/PNG/WebP/AVIF)</span>
                      <input type="file" accept="image/*" onChange={handleProductFileUpload} className="hidden" />
                    </label>
                    {prodImages.length > 0 ? (
                      <div className="sm:col-span-3 flex flex-wrap gap-3">
                        {prodImages.map((img, idx) => (
                          <div key={img.r2Key} className="flex items-center gap-2 border border-gold/30 p-1.5 text-xs">
                            <span className="max-w-[140px] truncate">{img.r2Key}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveImage(idx, img.r2Key)}
                              aria-label="Delete image"
                              className="cursor-pointer text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <div className="sm:col-span-3 flex gap-2">
                      <button
                        type="submit"
                        className="inline-flex cursor-pointer items-center gap-1.5 bg-burgundy px-4 py-2 text-xs uppercase tracking-wider text-ivory"
                      >
                        <Plus className="h-3.5 w-3.5" /> {editingProdId ? "Update Product" : "Create Product"}
                      </button>
                      {editingProdId ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProdId(null);
                            setProdName("");
                            setProdCode("");
                            setProdOriginalPrice("");
                            setProdDescription("");
                            setProdImages([]);
                          }}
                          className="cursor-pointer border border-gold/40 px-4 py-2 text-xs uppercase tracking-wider text-charcoal"
                        >
                          Cancel Edit
                        </button>
                      ) : null}
                    </div>
                  </form>
                ) : null}

                <div className="border border-gold/25 bg-white p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 border border-gold/40 px-3 py-1.5">
                      <Search className="h-3.5 w-3.5 text-muted-text" />
                      <input
                        value={prodSearch}
                        onChange={(e) => {
                          setProdSearch(e.target.value);
                          setProdPage(1);
                        }}
                        placeholder="Search products or SKU..."
                        className="text-xs outline-none"
                      />
                    </div>
                    <p className="text-xs text-muted-text">
                      Showing page {prodPage} of {prodTotalPages} ({prodTotal} total)
                    </p>
                  </div>

                  <div className="divide-y divide-gold/20">
                    {products.map((p) => (
                      <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                        <div>
                          <p className="font-medium text-charcoal">
                            {p.name} ({p.code})
                          </p>
                          <p className="text-muted-text">
                            {formatINR(p.priceInr)} · Stock: {p.totalStock} · {p.isActive ? "Visible" : "Hidden"}
                          </p>
                        </div>
                        {permissions.has("store:products:write") ? (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProdId(p.id);
                                setProdName(p.name);
                                setProdCode(p.code);
                                setProdCategoryId(p.categoryId);
                                setProdPrice(String(p.priceInr));
                                setProdOriginalPrice(
                                  p.originalPriceInr !== null ? String(p.originalPriceInr) : ""
                                );
                                setProdDescription(p.shortDescription ?? "");
                                setProdSizes(p.sizes.join(", ") || "Free Size");
                                setProdColorName(p.colors[0]?.name ?? "Gold");
                                setProdColorHex(p.colors[0]?.hex ?? "#C5A059");
                                setProdImages(
                                  p.images.map((img) => ({ r2Key: img.r2Key, url: img.url }))
                                );
                              }}
                              className="cursor-pointer border border-gold/40 px-2.5 py-1"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApiFetch(`/api/store-admin/products/${p.id}`, {
                                  method: "PATCH",
                                  body: JSON.stringify({ isActive: !p.isActive }),
                                });
                                await loadTabData("products");
                              }}
                              className="cursor-pointer border border-gold/40 px-2.5 py-1"
                            >
                              {p.isActive ? "Hide" : "Publish"}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApiFetch(`/api/store-admin/products/${p.id}`, { method: "DELETE" });
                                await loadTabData("products");
                              }}
                              className="cursor-pointer border border-red-200 px-2.5 py-1 text-red-700"
                            >
                              Delete
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === "categories" ? (
              <div className="space-y-4 border border-gold/25 bg-white p-6">
                {permissions.has("store:categories:write") ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = editingCatId
                        ? await adminApiFetch(`/api/store-admin/categories/${editingCatId}`, {
                            method: "PATCH",
                            body: JSON.stringify({ title: catTitle, subtitle: catSubtitle }),
                          })
                        : await adminApiFetch("/api/store-admin/categories", {
                            method: "POST",
                            body: JSON.stringify({ title: catTitle, subtitle: catSubtitle }),
                          });
                      setStatusMessage(
                        res.ok
                          ? editingCatId
                            ? "Category updated."
                            : "Category created."
                          : "Failed to save category."
                      );
                      if (res.ok) {
                        setEditingCatId(null);
                        setCatTitle("");
                        setCatSubtitle("");
                        await loadTabData("categories");
                      }
                    }}
                    className="flex flex-wrap gap-3"
                  >
                    <input
                      required
                      value={catTitle}
                      onChange={(e) => setCatTitle(e.target.value)}
                      placeholder="Category Title"
                      className="border border-gold/40 px-3 py-2 text-xs"
                    />
                    <input
                      value={catSubtitle}
                      onChange={(e) => setCatSubtitle(e.target.value)}
                      placeholder="Subtitle"
                      className="border border-gold/40 px-3 py-2 text-xs"
                    />
                    <button type="submit" className="cursor-pointer bg-burgundy px-4 py-2 text-xs uppercase text-ivory">
                      {editingCatId ? "Update Category" : "Add Category"}
                    </button>
                    {editingCatId ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(null);
                          setCatTitle("");
                          setCatSubtitle("");
                        }}
                        className="cursor-pointer border border-gold/40 px-3 py-2 text-xs uppercase text-charcoal"
                      >
                        Cancel
                      </button>
                    ) : null}
                  </form>
                ) : null}
                <ul className="divide-y divide-gold/20 text-xs">
                  {categories.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span>
                        <strong>{c.title}</strong> ({c.slug}) · {c.isActive ? "Active" : "Hidden"}
                      </span>
                      {permissions.has("store:categories:write") ? (
                        <div className="flex gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCatId(c.id);
                              setCatTitle(c.title);
                              setCatSubtitle(c.subtitle ?? "");
                            }}
                            className="cursor-pointer text-charcoal underline"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await adminApiFetch(`/api/store-admin/categories/${c.id}`, {
                                method: "PATCH",
                                body: JSON.stringify({ isActive: !c.isActive }),
                              });
                              await loadTabData("categories");
                            }}
                            className="cursor-pointer text-burgundy"
                          >
                            {c.isActive ? "Hide" : "Activate"}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await adminApiFetch<{ error?: string }>(`/api/store-admin/categories/${c.id}`, {
                                method: "DELETE",
                              });
                              if (!res.ok) setStatusMessage(res.data.error ?? "Delete blocked.");
                              await loadTabData("categories");
                            }}
                            className="cursor-pointer text-red-700"
                          >
                            Delete
                          </button>
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {activeTab === "inventory" ? (
              <div className="space-y-6 border border-gold/25 bg-white p-6">
                <h2 className="font-display text-lg text-charcoal">SKU Inventory</h2>
                {permissions.has("store:inventory:write") && products.length > 0 ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await adminApiFetch<{ error?: string }>("/api/store-admin/inventory", {
                        method: "POST",
                        body: JSON.stringify({
                          productId: invProductId || products[0]?.id,
                          sku: invSku,
                          size: invSize,
                          colorName: invColorName,
                          quantity: Number(invQuantity),
                        }),
                      });
                      setStatusMessage(
                        res.ok ? "Variant SKU added." : res.data.error ?? "Failed to create SKU."
                      );
                      if (res.ok) {
                        setInvSku("");
                        await loadTabData("inventory");
                      }
                    }}
                    className="grid gap-3 border border-gold/25 bg-ivory/40 p-4 sm:grid-cols-5"
                  >
                    <select
                      value={invProductId || products[0]?.id || ""}
                      onChange={(e) => setInvProductId(e.target.value)}
                      className="border border-gold/40 bg-white px-3 py-2 text-xs"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      required
                      value={invSku}
                      onChange={(e) => setInvSku(e.target.value)}
                      placeholder="New SKU Code"
                      className="border border-gold/40 bg-white px-3 py-2 text-xs"
                    />
                    <input
                      value={invSize}
                      onChange={(e) => setInvSize(e.target.value)}
                      placeholder="Size (e.g. Free Size)"
                      className="border border-gold/40 bg-white px-3 py-2 text-xs"
                    />
                    <input
                      value={invColorName}
                      onChange={(e) => setInvColorName(e.target.value)}
                      placeholder="Colour (e.g. Gold)"
                      className="border border-gold/40 bg-white px-3 py-2 text-xs"
                    />
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={0}
                        required
                        value={invQuantity}
                        onChange={(e) => setInvQuantity(e.target.value)}
                        placeholder="Qty"
                        className="w-20 border border-gold/40 bg-white px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        className="cursor-pointer bg-burgundy px-3 py-2 text-xs uppercase text-ivory"
                      >
                        Add SKU
                      </button>
                    </div>
                  </form>
                ) : null}
                <div className="divide-y divide-gold/20 text-xs">
                  {inventoryItems.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="font-medium text-charcoal">
                          {item.productName} · {item.sku}
                        </p>
                        <p className="text-muted-text">
                          Size: {item.size} · Colour: {item.colorName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{item.quantity} in stock</span>
                        {permissions.has("store:inventory:write") ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                const nextQty = Math.max(0, item.quantity - 1);
                                await adminApiFetch("/api/store-admin/inventory", {
                                  method: "PATCH",
                                  body: JSON.stringify({ id: item.id, quantity: nextQty }),
                                });
                                await loadTabData("inventory");
                              }}
                              className="cursor-pointer border border-gold/40 px-2 py-1"
                            >
                              -1
                            </button>
                            <input
                              type="number"
                              min={0}
                              aria-label={`Quantity for ${item.sku}`}
                              value={invDraftQty[item.id] ?? String(item.quantity)}
                              onChange={(e) =>
                                setInvDraftQty((prev) => ({ ...prev, [item.id]: e.target.value }))
                              }
                              className="w-16 border border-gold/40 px-2 py-1 text-center text-xs"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const parsed = Math.max(
                                  0,
                                  Math.round(Number(invDraftQty[item.id] ?? item.quantity))
                                );
                                await adminApiFetch("/api/store-admin/inventory", {
                                  method: "PATCH",
                                  body: JSON.stringify({ id: item.id, quantity: parsed }),
                                });
                                await loadTabData("inventory");
                              }}
                              className="cursor-pointer border border-burgundy/40 bg-ivory px-2 py-1 text-burgundy"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApiFetch("/api/store-admin/inventory", {
                                  method: "PATCH",
                                  body: JSON.stringify({ id: item.id, quantity: item.quantity + 1 }),
                                });
                                await loadTabData("inventory");
                              }}
                              className="cursor-pointer border border-gold/40 px-2 py-1"
                            >
                              +1
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {activeTab === "customization" ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await adminApiFetch("/api/store-admin/customization", {
                    method: "PUT",
                    body: JSON.stringify({
                      brand: {
                        businessName: custBusinessName,
                        tagline: custTagline,
                        logoUrl: custLogoUrl,
                        ...(custLogoR2Key ? { logoR2Key: custLogoR2Key } : {}),
                        colors: {
                          primary: custPrimaryColor,
                          accent: custAccentColor,
                          background: custBgColor,
                        },
                        typography: { displayFont: custDisplayFont },
                      },
                      homepage: {
                        designVariant: custDesignVariant,
                        jewelleryTemplate: {
                          styleMode: custJewelleryStyleMode,
                        },
                        basicHero: { headline: custBannerHeadline },
                      },
                      contact: {
                        whatsappNumber: custWhatsapp,
                        email: custEmail,
                        phoneNumber: custPhone,
                        address: custAddress,
                      },
                      seo: { description: custSeoDesc },
                      policies: { shippingNote: custShippingNote },
                    }),
                  });
                  setStatusMessage(res.ok ? "Store customization saved." : "Update failed.");
                }}
                className="grid gap-4 border border-gold/25 bg-white p-6 sm:grid-cols-2"
              >
                <h2 className="sm:col-span-2 font-display text-lg text-charcoal">
                  Brand, Theme, Homepage & Policies
                </h2>
                <input
                  value={custBusinessName}
                  onChange={(e) => setCustBusinessName(e.target.value)}
                  placeholder="Business Name"
                  className="border border-gold/40 px-3 py-2 text-xs"
                />
                <input
                  value={custTagline}
                  onChange={(e) => setCustTagline(e.target.value)}
                  placeholder="Tagline"
                  className="border border-gold/40 px-3 py-2 text-xs"
                />
                <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                  <input
                    value={custLogoUrl}
                    onChange={(e) => setCustLogoUrl(e.target.value)}
                    placeholder="Logo URL"
                    className="flex-1 border border-gold/40 px-3 py-2 text-xs"
                  />
                  <label className="flex cursor-pointer items-center gap-1.5 border border-dashed border-gold/50 px-3 py-2 text-xs">
                    <Upload className="h-3.5 w-3.5 text-burgundy" />
                    <span>Upload Logo</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (ev) => {
                        const file = ev.target.files?.[0];
                        if (!file) return;
                        const up = await uploadTenantMedia("branding", file);
                        if (up.ok && up.publicUrl) {
                          setCustLogoUrl(up.publicUrl);
                          setCustLogoR2Key(up.r2Key ?? "");
                          setStatusMessage("Logo uploaded. Save customization to apply.");
                        } else {
                          setStatusMessage(up.error ?? "Logo upload failed.");
                        }
                      }}
                    />
                  </label>
                </div>
                <select
                  value={custDesignVariant}
                  onChange={(e) =>
                    setCustDesignVariant(e.target.value as "basic" | "premium" | "jewellery")
                  }
                  className="border border-gold/40 px-3 py-2 text-xs"
                >
                  <option value="basic">Basic Storefront Layout</option>
                  <option value="premium">Premium GSAP Couture Layout</option>
                  <option value="jewellery">Jewellery Maison Layout (Luxury &amp; Fashion)</option>
                </select>
                {custDesignVariant === "jewellery" ? (
                  <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                    <select
                      value={custJewelleryStyleMode}
                      onChange={(e) =>
                        setCustJewelleryStyleMode(
                          e.target.value as "both" | "luxury" | "fashion"
                        )
                      }
                      aria-label="Jewellery Style Focus"
                      className="border border-gold/40 px-3 py-2 text-xs"
                    >
                      <option value="both">Jewellery Style: Luxury + Fashion (Both)</option>
                      <option value="luxury">Jewellery Style: Luxury Only (Gold, Diamond, Bridal)</option>
                      <option value="fashion">Jewellery Style: Fashion Only (Artificial, Oxidised, Western)</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setCustPrimaryColor("#134E3A");
                        setCustAccentColor("#C8A45D");
                        setCustBgColor("#FAF7F0");
                      }}
                      className="cursor-pointer border border-gold/50 bg-ivory px-3 py-2 text-[11px] font-medium text-charcoal hover:border-burgundy"
                    >
                      Apply Ivory · Emerald · Champagne Gold Preset
                    </button>
                  </div>
                ) : null}
                <div className="flex items-center gap-3 text-xs">
                  <label>Primary <input type="color" value={custPrimaryColor} onChange={(e) => setCustPrimaryColor(e.target.value)} /></label>
                  <label>Accent <input type="color" value={custAccentColor} onChange={(e) => setCustAccentColor(e.target.value)} /></label>
                  <label>Bg <input type="color" value={custBgColor} onChange={(e) => setCustBgColor(e.target.value)} /></label>
                </div>
                <select
                  value={custDisplayFont}
                  onChange={(e) => setCustDisplayFont(e.target.value)}
                  className="border border-gold/40 px-3 py-2 text-xs"
                >
                  <option value="Playfair Display">Playfair Display</option>
                  <option value="Cormorant Garamond">Cormorant Garamond</option>
                  <option value="Poppins">Poppins</option>
                </select>
                <input
                  value={custBannerHeadline}
                  onChange={(e) => setCustBannerHeadline(e.target.value)}
                  placeholder="Homepage Banner Headline"
                  className="border border-gold/40 px-3 py-2 text-xs"
                />
                <input
                  value={custWhatsapp}
                  onChange={(e) => setCustWhatsapp(e.target.value)}
                  placeholder="WhatsApp Number"
                  className="border border-gold/40 px-3 py-2 text-xs"
                />
                <input
                  type="email"
                  value={custEmail}
                  onChange={(e) => setCustEmail(e.target.value)}
                  placeholder="Contact Email"
                  className="border border-gold/40 px-3 py-2 text-xs"
                />
                <input
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  placeholder="Phone Number"
                  className="border border-gold/40 px-3 py-2 text-xs"
                />
                <input
                  value={custAddress}
                  onChange={(e) => setCustAddress(e.target.value)}
                  placeholder="Store Address"
                  className="border border-gold/40 px-3 py-2 text-xs"
                />
                <input
                  value={custSeoDesc}
                  onChange={(e) => setCustSeoDesc(e.target.value)}
                  placeholder="SEO Description"
                  className="border border-gold/40 px-3 py-2 text-xs"
                />
                <input
                  value={custShippingNote}
                  onChange={(e) => setCustShippingNote(e.target.value)}
                  placeholder="Shipping Policy Summary"
                  className="border border-gold/40 px-3 py-2 text-xs"
                />
                {permissions.has("store:settings:write") ? (
                  <button
                    type="submit"
                    className="sm:col-span-2 cursor-pointer bg-burgundy px-4 py-2.5 text-xs uppercase tracking-wider text-ivory"
                  >
                    Save Store Customization
                  </button>
                ) : null}
              </form>
            ) : null}

            {activeTab === "staff" ? (
              <div className="space-y-6 border border-gold/25 bg-white p-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await adminApiFetch<{ error?: string }>("/api/store-admin/staff", {
                      method: "POST",
                      body: JSON.stringify({
                        email: inviteEmail,
                        fullName: inviteName,
                        roleId: inviteRole,
                        ...(inviteRole === "store_manager" ? { customPermissions: inviteCustomPerms } : {}),
                      }),
                    });
                    setStatusMessage(res.ok ? "Staff member invited/updated." : (res.data.error ?? "Failed."));
                    if (res.ok) {
                      setInviteEmail("");
                      setInviteName("");
                      await loadTabData("staff");
                    }
                  }}
                  className="grid gap-3 border-b border-gold/20 pb-6 sm:grid-cols-3"
                >
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="Staff Email"
                    className="border border-gold/40 px-3 py-2 text-xs"
                  />
                  <input
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Full Name"
                    className="border border-gold/40 px-3 py-2 text-xs"
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    className="border border-gold/40 px-3 py-2 text-xs"
                  >
                    <option value="store_manager">Store Manager (Configurable)</option>
                    <option value="product_manager">Product Manager</option>
                    <option value="order_manager">Order Manager</option>
                    <option value="store_owner">Store Owner</option>
                  </select>
                  {inviteRole === "store_manager" && availableTenantPerms.length > 0 ? (
                    <div className="sm:col-span-3 flex flex-wrap gap-3 text-xs">
                      {availableTenantPerms.map((p) => (
                        <label key={p.id} className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={inviteCustomPerms.includes(p.id)}
                            onChange={(e) =>
                              setInviteCustomPerms((prev) =>
                                e.target.checked ? [...prev, p.id] : prev.filter((x) => x !== p.id)
                              )
                            }
                          />
                          <span>{p.id}</span>
                        </label>
                      ))}
                    </div>
                  ) : null}
                  <button
                    type="submit"
                    className="sm:col-span-3 cursor-pointer bg-burgundy px-4 py-2 text-xs uppercase tracking-wider text-ivory"
                  >
                    Invite / Assign Role
                  </button>
                </form>

                <ul className="divide-y divide-gold/20 text-xs">
                  {staffList.map((m) => (
                    <li key={m.membershipId} className="flex items-center justify-between py-2.5">
                      <span>
                        <strong>{m.fullName}</strong> ({m.email}) — {m.roleName} · {m.status}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApiFetch(`/api/store-admin/staff/${m.membershipId}`, {
                            method: "PATCH",
                            body: JSON.stringify({
                              status: m.status === "active" ? "suspended" : "active",
                            }),
                          });
                          await loadTabData("staff");
                        }}
                        className="cursor-pointer border border-gold/40 px-2.5 py-1"
                      >
                        {m.status === "active" ? "Suspend" : "Activate"}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </main>
      </div>
    </div>
  );
}
