"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Boxes,
  FileText,
  Globe,
  Loader2,
  LogOut,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import type { TenantResourceUsageContract } from "@shared/contracts/api";
import type {
  CustomFieldDefinition,
  EffectiveExtensionAvailability,
} from "@shared/extensions/types";
import { resolveStoreAdminExtensionUI } from "@/extensions/registry";
import { MediaManagerView } from "@/components/media/MediaManagerView";
import { MediaPickerModal } from "@/components/media/MediaPickerModal";
import { cn } from "@/lib/utils";
import {
  adminApiFetch,
  setInMemoryCsrfToken,
  subscribeUnauthorized,
  uploadTenantMedia,
} from "./clientApi";
import { CategoriesManagement } from "./categories/CategoriesManagement";
import { PlatformLogo } from "./PlatformLogo";
import { StoreAdminAuthScreen } from "./StoreAdminAuthScreen";
import { QuotaBanner } from "./dashboard/QuotaBanner";
import { StoreAdminHeader } from "./dashboard/StoreAdminHeader";
import { StoreAdminSidebar } from "./dashboard/StoreAdminSidebar";
import { StoreDashboardOverview } from "./dashboard/StoreDashboardOverview";
import { CustomersManagement } from "./customers/CustomersManagement";
import { OrdersManagement } from "./orders/OrdersManagement";
import { PaymentsManagement } from "./payments/PaymentsManagement";
import { PaymentSettingsPanel } from "./payments/PaymentSettingsPanel";
import {
  DASHBOARD_COPY,
  formatStorageBytes,
  getPackageLabel,
  type BusinessMode,
  type DashboardLang,
  type StoreAdminTab,
} from "./dashboard/types";
import { ProductsManagement } from "./products/ProductsManagement";
import {
  resolveAdminImagePreviewUrl,
  type AdminCategoryItem,
  type AdminProductItem,
} from "./products/types";
import { adminTheme } from "./ui/admin-theme";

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
  websiteUrl?: string | null;
  websiteConfigStatus?: "custom_domain_verified" | "configured" | "partial" | "not_configured";
  websiteStatusMessage?: string | null;
  websiteDomainLabel?: string | null;
  user?: { id: string; email: string; fullName: string };
  tenant?: {
    id: string;
    slug: string;
    businessName: string;
    industryType: string;
    packageId: string;
    businessMode?: BusinessMode;
    status: string;
    primaryDomain?: string | null;
    websiteUrl?: string | null;
    websiteConfigStatus?: "custom_domain_verified" | "configured" | "partial" | "not_configured";
  };
  role?: { id: string; name: string; isConfigurable: boolean };
  permissions?: string[];
  enabledFeatures?: string[];
  extensions?: EffectiveExtensionAvailability[];
  customFieldDefinitions?: CustomFieldDefinition[];
  stores?: StoreSummaryOption[];
  summary?: {
    productCount: number;
    activeProductCount: number;
    categoryCount: number;
    staffCount?: number;
    storageUsedBytes?: number;
    lowStockCount: number;
    outOfStockCount: number;
    orderCount: number;
  };
  usage?: TenantResourceUsageContract;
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
  const [ctxError, setCtxError] = useState<string | null>(null);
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
  const [prodCategoryFilter, setProdCategoryFilter] = useState("");
  const [prodStatusFilter, setProdStatusFilter] = useState<"" | "active" | "hidden">("");

  const [categories, setCategories] = useState<AdminCategoryItem[]>([]);
  const [inventoryItems, setInventoryItems] = useState<AdminInventoryItem[]>([]);
  const [staffList, setStaffList] = useState<AdminStaffItem[]>([]);
  const [availableTenantPerms, setAvailableTenantPerms] = useState<
    Array<{ id: string; description: string }>
  >([]);

  // Inventory Form & Draft Quantities
  const [invProductId, setInvProductId] = useState("");
  const [invSku, setInvSku] = useState("");
  const [invSize, setInvSize] = useState("");
  const [invColorName, setInvColorName] = useState("");
  const [invQuantity, setInvQuantity] = useState("0");
  const [invDraftQty, setInvDraftQty] = useState<Record<string, string>>({});

  // Website Settings Form (business & content settings only; frontend design is independently managed)
  const [custBusinessName, setCustBusinessName] = useState("");
  const [custTagline, setCustTagline] = useState("");
  const [custDescription, setCustDescription] = useState("");
  const [custLogoUrl, setCustLogoUrl] = useState("");
  const [custLogoR2Key, setCustLogoR2Key] = useState("");
  const [brandingPickerTarget, setBrandingPickerTarget] = useState<"logo" | "favicon" | null>(null);
  const [custFaviconUrl, setCustFaviconUrl] = useState("");
  const [custFaviconR2Key, setCustFaviconR2Key] = useState("");
  const [custFaviconUploading, setCustFaviconUploading] = useState(false);
  const [custFaviconError, setCustFaviconError] = useState<string | null>(null);
  const [custFaviconNote, setCustFaviconNote] = useState<string | null>(null);
  const [custFaviconPreviewBroken, setCustFaviconPreviewBroken] = useState(false);
  const [custSubTab, setCustSubTab] = useState<"identity" | "homepage" | "contact" | "seo">("identity");
  const [custBannerHeadline, setCustBannerHeadline] = useState("");
  const [custWhatsapp, setCustWhatsapp] = useState("");
  const [custEmail, setCustEmail] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [custAddress, setCustAddress] = useState("");
  const [custInstagramUrl, setCustInstagramUrl] = useState("");
  const [custSeoTitle, setCustSeoTitle] = useState("");
  const [custSeoDesc, setCustSeoDesc] = useState("");
  const [custShippingNote, setCustShippingNote] = useState("");
  const custExistingBasicHeroRef = useRef<Record<string, unknown>>({});
  const custExistingSocialRef = useRef<Record<string, unknown>>({});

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
      const res = await adminApiFetch<AdminContextPayload & { error?: string }>(
        "/api/store-admin/context"
      );
      if (isCancelled()) return;
      if (res.ok) {
        setCtx(res.data);
        setCtxError(null);
      } else if (res.status === 401 || res.status === 403 || res.status === 0) {
        setCtx({ authenticated: false, accessMode: initialAccessMode });
        setCtxError(null);
      } else {
        setCtxError(
          res.data?.error ?? `Failed to refresh store quota & context (HTTP ${res.status}).`
        );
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
          ...(prodCategoryFilter ? { categoryId: prodCategoryFilter } : {}),
          ...(prodStatusFilter ? { status: prodStatusFilter } : {}),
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
              description?: string;
              logoUrl?: string;
              logoR2Key?: string;
              faviconUrl?: string;
              faviconR2Key?: string;
            };
            homepage: {
              basicHero?: Record<string, unknown> & { headline?: string };
            };
            contact: {
              whatsappNumber?: string;
              whatsapp?: string;
              email?: string;
              phoneNumber?: string;
              mobile?: string;
              address?: string;
              instagramUrl?: string;
              social?: Record<string, unknown> & { instagramUrl?: string };
            };
            seo?: { title?: string; description?: string };
            policies: { shippingNote?: string };
          };
        }>("/api/store-admin/customization");
        if (!isCancelled() && res.ok && res.data.customization) {
          const c = res.data.customization;
          setCustBusinessName(c.brand.businessName ?? "");
          setCustTagline(c.brand.tagline ?? "");
          setCustDescription(c.brand.description ?? "");
          setCustLogoUrl(c.brand.logoUrl ?? "");
          setCustLogoR2Key(c.brand.logoR2Key ?? "");
          setCustFaviconUrl(c.brand.faviconUrl ?? "");
          setCustFaviconR2Key(c.brand.faviconR2Key ?? "");
          setCustFaviconError(null);
          setCustFaviconNote(null);
          setCustFaviconPreviewBroken(false);
          custExistingBasicHeroRef.current = c.homepage.basicHero ?? {};
          setCustBannerHeadline(
            typeof c.homepage.basicHero?.headline === "string" ? c.homepage.basicHero.headline : ""
          );
          setCustWhatsapp(c.contact.whatsappNumber ?? c.contact.whatsapp ?? "");
          setCustEmail(c.contact.email ?? "");
          setCustPhone(c.contact.phoneNumber ?? c.contact.mobile ?? "");
          setCustAddress(c.contact.address ?? "");
          custExistingSocialRef.current = c.contact.social ?? {};
          setCustInstagramUrl(
            c.contact.social?.instagramUrl ?? c.contact.instagramUrl ?? ""
          );
          setCustSeoTitle(c.seo?.title ?? "");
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
    [
      ctx?.authenticated,
      ctx?.needsStoreSelection,
      ctx?.tenant?.id,
      prodPage,
      prodSearch,
      prodCategoryFilter,
      prodStatusFilter,
    ]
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

  useEffect(() => {
    return subscribeUnauthorized(() => {
      setInMemoryCsrfToken("");
      setCtx((prev) => {
        if (!prev?.authenticated) return prev;
        return { authenticated: false, accessMode: initialAccessMode };
      });
      setCtxError(null);
    });
  }, [initialAccessMode]);

  const handleLogout = async () => {
    await adminApiFetch("/api/auth/logout", { method: "POST" });
    setCtx({ authenticated: false, accessMode: initialAccessMode });
  };

  if (loadingCtx) {
    return (
      <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center gap-3 bg-[#F8FAFC] px-6 text-[#0F172A] dark:bg-[#0B1120] dark:text-[#F8FAFC]">
        <PlatformLogo variant="icon" alt="WebBharari" className="h-10 w-10 rounded-[8px]" />
        <div className="flex items-center gap-2 text-[14px] font-medium text-[#64748B] dark:text-[#94A3B8]">
          <Loader2 className="h-4 w-4 animate-spin text-[#F97316]" aria-hidden="true" />
          <span>Loading Store Admin workspace...</span>
        </div>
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
      <div className="flex min-h-[100dvh] w-full items-center justify-center bg-[#F8FAFC] p-4 sm:p-6 dark:bg-[#0B1120]">
        <section className={`${adminTheme.cardPadded} w-full max-w-3xl shadow-sm`}>
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-5 dark:border-[#1E293B]">
            <div className="flex items-center gap-3">
              <PlatformLogo variant="icon" alt="WebBharari" className="h-10 w-10 rounded-[8px]" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F97316]">
                  WebBharari Store Admin
                </p>
                <h1 className="text-[22px] font-bold leading-[28px] tracking-[-0.3px] text-[#0F172A] dark:text-[#F8FAFC]">
                  Select a Store to Manage
                </h1>
                <p className={adminTheme.mutedText}>Signed in as {ctx.user?.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className={adminTheme.secondaryButton}
            >
              <LogOut className="h-4 w-4 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {(ctx.stores ?? []).map((st) => {
              const pkgLabel = getPackageLabel(st.packageId);
              return (
                <button
                  key={st.tenantId}
                  type="button"
                  onClick={() => handleSelectStore(st.tenantId)}
                  className={`${adminTheme.subSurface} group flex cursor-pointer flex-col items-start gap-2 p-5 text-left transition-colors hover:border-[#F97316]`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#0F172A] text-[#F97316] dark:bg-[#1E293B]">
                      <Store className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className={adminTheme.badgeAccent}>{pkgLabel} Plan</span>
                  </div>
                  <span className="text-[16px] font-semibold text-[#0F172A] group-hover:text-[#EA580C] dark:text-[#F8FAFC]">
                    {st.businessName}
                  </span>
                  <span className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Role: {st.roleId.replace(/_/g, " ")}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  const allowedTabs: Record<StoreAdminTab, boolean> = {
    overview: true,
    products: enabledFeatures.has("productManagement") && permissions.has("store:products:read"),
    categories: enabledFeatures.has("categoryManagement") && permissions.has("store:categories:read"),
    inventory: enabledFeatures.has("inventoryManagement") && permissions.has("store:inventory:read"),
    orders: enabledFeatures.has("orderManagement") && permissions.has("store:orders:read"),
    payments: enabledFeatures.has("paymentGateway") && permissions.has("store:orders:read"),
    "payment-settings": permissions.has("store:settings:read"),
    customers: permissions.has("store:customers:read"),
    media:
      permissions.has("store:products:read") ||
      permissions.has("store:categories:read") ||
      permissions.has("store:settings:read"),
    customization: enabledFeatures.has("websiteManagement") && permissions.has("store:settings:read"),
    staff: enabledFeatures.has("adminDashboard") && permissions.has("store:memberships:manage"),
  };

  const packageLabel = getPackageLabel(ctx.tenant.packageId, ctx.usage?.packageName);
  const storageUsage = ctx.usage?.storage ?? null;
  const storageUploadBlocked = Boolean(
    storageUsage && (storageUsage.limitReached || !storageUsage.accountingComplete)
  );
  const staffUsage = ctx.usage?.staff ?? null;
  const ownerMembershipCount = staffList.filter((m) => m.roleId === "store_owner").length;
  const businessMode: BusinessMode = ctx.tenant.businessMode ?? "catalogue_whatsapp";
  const orderManagementEnabled =
    businessMode === "ecommerce" && enabledFeatures.has("orderManagement");
  const salesAnalyticsEnabled =
    businessMode === "ecommerce" && enabledFeatures.has("salesAnalytics");
  const websiteUrl = ctx.websiteUrl ?? ctx.tenant.websiteUrl ?? null;

  const extensionNavItems = (ctx.extensions ?? [])
    .filter((ext) => {
      if (!ext.effectiveEnabled || !ext.manifest.storeAdminNav) return false;
      return Boolean(resolveStoreAdminExtensionUI(ext.manifest.storeAdminNav.tabKey));
    })
    .sort(
      (a, b) =>
        (a.manifest.storeAdminNav?.order ?? 99) - (b.manifest.storeAdminNav?.order ?? 99)
    )
    .map((ext) => {
      const nav = ext.manifest.storeAdminNav!;
      const ui = resolveStoreAdminExtensionUI(nav.tabKey)!;
      return {
        tabKey: nav.tabKey as StoreAdminTab,
        label: lang === "mr" ? nav.labelMr : nav.label,
        icon: ui.icon,
        extension: ext,
        ui,
      };
    });

  const activeExtensionEntry = activeTab.startsWith("ext:")
    ? extensionNavItems.find((e) => e.tabKey === activeTab) ?? null
    : null;
  const websiteStatusMessage = websiteUrl
    ? null
    : ctx.websiteStatusMessage || "Website not configured. Contact WebBharari support.";
  const domainLabel =
    ctx.websiteDomainLabel ||
    ctx.tenant.primaryDomain ||
    (ctx.accessMode === "tenant_custom_domain" && ctx.trustedHostname ? ctx.trustedHostname : null) ||
    "Website not configured";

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
        extensionNavItems={extensionNavItems}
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
          planLabel={packageLabel}
          websiteUrl={websiteUrl}
          websiteStatusMessage={websiteStatusMessage}
          userFullName={ctx.user?.fullName || ctx.user?.email || "Store Owner"}
          roleName={ctx.role?.name || "Store Member"}
          showStoreSwitcher={
            ctx.accessMode === "platform_store_admin" && (ctx.stores?.length ?? 0) > 1
          }
          currentTenantId={ctx.tenant.id}
          stores={ctx.stores ?? []}
          onSelectStore={handleSelectStore}
          customTabTitle={activeExtensionEntry?.label ?? null}
        />

        <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-5 p-4 sm:p-5 lg:p-6">
          {ctxError ? (
            <div className={adminTheme.alertError} role="alert">
              {ctxError}
            </div>
          ) : null}

          {!websiteUrl && websiteStatusMessage ? (
            <div className={adminTheme.alertInfo} role="status">
              {websiteStatusMessage}
            </div>
          ) : null}

          {statusMessage ? (
            <div className={`${adminTheme.alertInfo} flex items-center justify-between gap-3`}>
              <span>{statusMessage}</span>
              <button
                type="button"
                onClick={() => setStatusMessage(null)}
                className="cursor-pointer font-semibold text-[#EA580C] underline hover:text-[#0F172A] dark:hover:text-[#F8FAFC]"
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
                usage={ctx.usage ?? null}
                usageLoading={loadingCtx}
                usageError={ctxError}
                canManageInventory={allowedTabs.inventory}
                salesAnalyticsEnabled={salesAnalyticsEnabled}
                orderManagementEnabled={orderManagementEnabled}
                onSelectTab={setActiveTab}
              />
            ) : null}

            {activeTab === "products" ? (
              <ProductsManagement
                lang={lang}
                tenantId={ctx.tenant.id}
                tenantSlug={ctx.tenant.slug}
                canWrite={permissions.has("store:products:write")}
                canCreateCategory={
                  enabledFeatures.has("categoryManagement") &&
                  permissions.has("store:categories:write")
                }
                maxProducts={ctx.usage?.products.limit ?? null}
                totalStoreProducts={ctx.usage?.products.used ?? ctx.summary?.productCount ?? prodTotal}
                productUsage={ctx.usage?.products ?? null}
                storageUsage={storageUsage}
                products={products}
                categories={categories}
                total={prodTotal}
                page={prodPage}
                totalPages={prodTotalPages}
                search={prodSearch}
                categoryFilter={prodCategoryFilter}
                statusFilter={prodStatusFilter}
                onSearchChange={setProdSearch}
                onCategoryFilterChange={setProdCategoryFilter}
                onStatusFilterChange={setProdStatusFilter}
                onPageChange={setProdPage}
                onCategoriesRefresh={async () => {
                  const cRes = await adminApiFetch<{ items?: AdminCategoryItem[] }>(
                    "/api/store-admin/categories"
                  );
                  if (cRes.ok && Array.isArray(cRes.data.items)) {
                    setCategories(cRes.data.items);
                    return cRes.data.items;
                  }
                  return undefined;
                }}
                onRefresh={async () => {
                  await Promise.all([loadTabData("products"), fetchAndApplyContext()]);
                }}
                onStatusNotice={setStatusMessage}
                customFieldDefinitions={ctx.customFieldDefinitions ?? []}
              />
            ) : null}

            {activeTab.startsWith("ext:") ? (
              activeExtensionEntry ? (
                <activeExtensionEntry.ui.component
                  lang={lang}
                  canWrite={permissions.has("store:products:write")}
                  extension={activeExtensionEntry.extension}
                  onStatusNotice={setStatusMessage}
                  onContextRefresh={async () => {
                    await fetchAndApplyContext();
                  }}
                />
              ) : (
                <div className={adminTheme.alertError} role="alert">
                  This extension is disabled, unassigned, or unavailable for your store.
                </div>
              )
            ) : null}

            {activeTab === "categories" ? (
              <CategoriesManagement
                lang={lang}
                canWrite={permissions.has("store:categories:write")}
                categories={categories}
                storageUsage={storageUsage}
                onRefresh={async () => {
                  await Promise.all([loadTabData("categories"), fetchAndApplyContext()]);
                }}
                onStatusNotice={setStatusMessage}
              />
            ) : null}

            {activeTab === "inventory" ? (
              <div className="space-y-4">
                <div className={`${adminTheme.cardPadded} flex flex-wrap items-center justify-between gap-4`}>
                  <div>
                    <h2 className={adminTheme.pageHeading}>
                      {DASHBOARD_COPY[lang].inventory}
                    </h2>
                    <p className={`${adminTheme.mutedText} mt-1`}>
                      {lang === "mr"
                        ? "स्टॉक पातळी, प्रकार आणि SKU उपलब्धता व्यवस्थापित करा."
                        : "Track stock levels and manage product variant SKUs."}
                    </p>
                  </div>
                  <span className={adminTheme.badgeNeutral}>
                    {inventoryItems.length} {lang === "mr" ? "SKU नोंदी" : "SKU rows"}
                  </span>
                </div>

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
                        setInvSize("");
                        setInvColorName("");
                        setInvQuantity("0");
                        await Promise.all([loadTabData("inventory"), fetchAndApplyContext()]);
                      }
                    }}
                    className={`${adminTheme.cardPadded} grid gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end`}
                  >
                    <div>
                      <label className={adminTheme.label}>Product</label>
                      <select
                        value={invProductId || products[0]?.id || ""}
                        onChange={(e) => setInvProductId(e.target.value)}
                        className={adminTheme.select}
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={adminTheme.label}>
                        SKU Code <span className="text-[#DC2626]">*</span>
                      </label>
                      <input
                        required
                        value={invSku}
                        onChange={(e) => setInvSku(e.target.value)}
                        placeholder="e.g. SKU-VAR-01"
                        className={adminTheme.input}
                      />
                    </div>
                    <div>
                      <label className={adminTheme.label}>Size / Variant</label>
                      <input
                        value={invSize}
                        onChange={(e) => setInvSize(e.target.value)}
                        placeholder="e.g. Standard"
                        className={adminTheme.input}
                      />
                    </div>
                    <div>
                      <label className={adminTheme.label}>Finish / Colour</label>
                      <input
                        value={invColorName}
                        onChange={(e) => setInvColorName(e.target.value)}
                        placeholder="e.g. Classic"
                        className={adminTheme.input}
                      />
                    </div>
                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <label className={adminTheme.label}>Qty</label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={invQuantity}
                          onChange={(e) => setInvQuantity(e.target.value)}
                          placeholder="0"
                          className={adminTheme.input}
                        />
                      </div>
                      <button type="submit" className={adminTheme.primaryButton}>
                        <Plus className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
                        <span>Add SKU</span>
                      </button>
                    </div>
                  </form>
                ) : null}

                <div className={adminTheme.tableWrapper}>
                  {inventoryItems.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
                      <Boxes className="h-10 w-10 text-[#CBD5E1] dark:text-[#334155]" />
                      <p className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        No SKU inventory records yet
                      </p>
                      <p className={adminTheme.mutedText}>
                        Add a product or variant SKU above to start tracking stock quantities.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[740px] text-left text-[13px]">
                        <thead className={adminTheme.tableHead}>
                          <tr>
                            <th className="px-4 py-3">Product &amp; SKU</th>
                            <th className="px-4 py-3">Variant</th>
                            <th className="px-4 py-3">Stock Level</th>
                            <th className="px-4 py-3 text-right">Adjust Quantity</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                          {inventoryItems.map((item) => {
                            const isOut = item.quantity <= 0;
                            const isLow = item.quantity > 0 && item.quantity <= item.lowStockThreshold;
                            return (
                              <tr key={item.id} className={adminTheme.tableRow}>
                                <td className="px-4 py-3">
                                  <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                                    {item.productName}
                                  </p>
                                  <p className={`${adminTheme.monoText} text-[#64748B] dark:text-[#94A3B8]`}>
                                    {item.sku}
                                  </p>
                                </td>
                                <td className="px-4 py-3 text-[#475569] dark:text-[#CBD5E1]">
                                  <span>Size: {item.size || "—"}</span>
                                  <span className="mx-1.5 text-[#CBD5E1] dark:text-[#334155]">•</span>
                                  <span>Colour: {item.colorName || "—"}</span>
                                </td>
                                <td className="px-4 py-3">
                                  <span
                                    className={
                                      isOut
                                        ? adminTheme.badgeDanger
                                        : isLow
                                          ? adminTheme.badgeWarning
                                          : adminTheme.badgeSuccess
                                    }
                                  >
                                    {item.quantity} in stock
                                  </span>
                                </td>
                                <td className="px-4 py-3">
                                  {permissions.has("store:inventory:write") ? (
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const nextQty = Math.max(0, item.quantity - 1);
                                          await adminApiFetch("/api/store-admin/inventory", {
                                            method: "PATCH",
                                            body: JSON.stringify({ id: item.id, quantity: nextQty }),
                                          });
                                          await Promise.all([loadTabData("inventory"), fetchAndApplyContext()]);
                                        }}
                                        className={adminTheme.compactButton}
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
                                        className="w-16 rounded-[6px] border border-[#E2E8F0] bg-[#FFFFFF] px-2 py-1 text-center text-[12px] tabular-nums text-[#0F172A] focus:border-[#F97316] focus:outline-none dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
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
                                          await Promise.all([loadTabData("inventory"), fetchAndApplyContext()]);
                                        }}
                                        className="inline-flex cursor-pointer items-center rounded-[6px] bg-[#0F172A] px-2.5 py-1 text-[12px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#1E293B] dark:bg-[#F97316] dark:text-[#0F172A] dark:hover:bg-[#EA580C]"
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
                                          await Promise.all([loadTabData("inventory"), fetchAndApplyContext()]);
                                        }}
                                        className={adminTheme.compactButton}
                                      >
                                        +1
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="block text-right text-[12px] text-[#94A3B8]">
                                      Read-only
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {activeTab === "media" ? (
              <MediaManagerView
                lang={lang}
                tenantSlug={ctx.tenant.slug}
                onStatusNotice={(msg) => setStatusMessage(msg)}
                onRefreshContext={async () => {
                  await fetchAndApplyContext();
                }}
              />
            ) : null}

            {activeTab === "customization" ? (
              <div className="space-y-4">
                {storageUsage ? (
                  <QuotaBanner
                    lang={lang}
                    resourceLabel="R2 Storage"
                    usedLabel={formatStorageBytes(storageUsage.effectiveUsedBytes)}
                    limitLabel={formatStorageBytes(storageUsage.limitBytes)}
                    remainingLabel={formatStorageBytes(storageUsage.remainingBytes)}
                    nearLimit={storageUsage.nearLimit}
                    limitReached={storageUsage.limitReached}
                    overQuota={storageUsage.overQuota}
                    extraMessage={
                      !storageUsage.accountingComplete
                        ? "Media accounting reconciliation is pending. New logo/favicon uploads are temporarily paused."
                        : undefined
                    }
                  />
                ) : null}

                <div className={adminTheme.cardPadded}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className={adminTheme.pageHeading}>
                      {DASHBOARD_COPY[lang].customization}
                    </h2>
                    {storageUsage ? (
                      <span className={storageUploadBlocked ? adminTheme.badgeDanger : adminTheme.badgeNeutral}>
                        Storage: {formatStorageBytes(storageUsage.effectiveUsedBytes)} /{" "}
                        {formatStorageBytes(storageUsage.limitBytes)}
                      </span>
                    ) : null}
                  </div>
                  <p className={`${adminTheme.mutedText} mt-1`}>
                    Manage your business identity, homepage content, contact details, social links, SEO, and store policies. Your website&apos;s custom design, layout, colours, and typography are managed independently.
                  </p>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const rawWhatsappDigits = (custWhatsapp || custPhone).replace(/[^\d]/g, "");
                    const normalizedWhatsappDigits = rawWhatsappDigits
                      ? rawWhatsappDigits.length === 10
                        ? `91${rawWhatsappDigits}`
                        : rawWhatsappDigits
                      : "";
                    const cleanLogoUrl = custLogoUrl.trim();
                    const cleanFaviconUrl = custFaviconUrl.trim();
                    const cleanInstagramUrl = custInstagramUrl.trim();

                    const res = await adminApiFetch<{ error?: string }>("/api/store-admin/customization", {
                      method: "PUT",
                      body: JSON.stringify({
                        brand: {
                          businessName: custBusinessName.trim(),
                          tagline: custTagline.trim(),
                          description: custDescription.trim(),
                          logoUrl: cleanLogoUrl,
                          ...(cleanLogoUrl
                            ? custLogoR2Key
                              ? { logoR2Key: custLogoR2Key }
                              : {}
                            : { logoR2Key: "" }),
                          faviconUrl: cleanFaviconUrl,
                          faviconR2Key: cleanFaviconUrl ? custFaviconR2Key : "",
                        },
                        homepage: {
                          basicHero: {
                            ...custExistingBasicHeroRef.current,
                            headline: custBannerHeadline.trim(),
                          },
                        },
                        contact: {
                          whatsappNumber: custWhatsapp.trim(),
                          whatsappDigits: normalizedWhatsappDigits,
                          email: custEmail.trim(),
                          phoneNumber: custPhone.trim(),
                          address: custAddress.trim(),
                          social: {
                            ...custExistingSocialRef.current,
                            instagramUrl: cleanInstagramUrl,
                          },
                        },
                        seo: {
                          title: custSeoTitle.trim(),
                          description: custSeoDesc.trim(),
                        },
                        policies: {
                          shippingNote: custShippingNote.trim(),
                        },
                      }),
                    });
                    if (res.ok) {
                      custExistingBasicHeroRef.current = {
                        ...custExistingBasicHeroRef.current,
                        headline: custBannerHeadline.trim(),
                      };
                      custExistingSocialRef.current = {
                        ...custExistingSocialRef.current,
                        instagramUrl: cleanInstagramUrl,
                      };
                      await fetchAndApplyContext();
                    }
                    setStatusMessage(
                      res.ok ? "Website settings saved." : (res.data.error ?? "Update failed.")
                    );
                  }}
                  className={`${adminTheme.cardPadded} space-y-6`}
                >
                  {/* Website Settings Category Tabs */}
                  <div
                    role="tablist"
                    aria-label="Website settings categories"
                    className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-4 dark:border-[#1E293B]"
                  >
                    {(
                      [
                        { id: "identity", label: "Business Identity & Logo", icon: Store },
                        { id: "homepage", label: "Homepage Content", icon: FileText },
                        { id: "contact", label: "Contact & Social", icon: Phone },
                        { id: "seo", label: "SEO & Policies", icon: ShieldCheck },
                      ] as const
                    ).map((item) => {
                      const Icon = item.icon;
                      const isSelected = custSubTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          onClick={() => setCustSubTab(item.id)}
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-2 rounded-[8px] px-3.5 py-2 text-[13px] font-medium transition-colors",
                            isSelected
                              ? "bg-[#0F172A] text-[#FFFFFF] shadow-xs dark:bg-[#1E293B] dark:text-[#F8FAFC] dark:ring-1 dark:ring-[#F97316]/60"
                              : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#CBD5E1] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
                          )}
                        >
                          <Icon
                            className={cn(
                              "h-4 w-4",
                              isSelected ? "text-[#F97316]" : "text-[#64748B] dark:text-[#94A3B8]"
                            )}
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Brand Identity & Logo */}
                  {custSubTab === "identity" ? (
                  <section role="tabpanel" className="space-y-4">
                    <h3 className={adminTheme.groupHeading}>Business Identity &amp; Logo</h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className={adminTheme.label}>Business Name</label>
                        <input
                          value={custBusinessName}
                          onChange={(e) => setCustBusinessName(e.target.value)}
                          placeholder="Public store name"
                          className={adminTheme.input}
                        />
                      </div>
                      <div>
                        <label className={adminTheme.label}>Tagline</label>
                        <input
                          value={custTagline}
                          onChange={(e) => setCustTagline(e.target.value)}
                          placeholder="Short store tagline"
                          className={adminTheme.input}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={adminTheme.label}>Business Description</label>
                        <textarea
                          rows={2}
                          value={custDescription}
                          onChange={(e) => setCustDescription(e.target.value)}
                          placeholder="Short description displayed in storefront footer and about sections"
                          className={adminTheme.input}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={adminTheme.label}>Store Logo URL / Upload</label>
                        <div className="flex flex-wrap items-center gap-3">
                          {custLogoUrl.trim() ? (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#1E293B]">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={resolveAdminImagePreviewUrl({ url: custLogoUrl, r2Key: custLogoR2Key })}
                                alt="Store logo preview"
                                className="h-full w-full object-contain"
                              />
                            </div>
                          ) : null}
                          <input
                            value={custLogoUrl}
                            onChange={(e) => {
                              setCustLogoUrl(e.target.value);
                              if (!e.target.value.trim()) setCustLogoR2Key("");
                            }}
                            placeholder="https://... or /api/public/media?key=..."
                            className={`${adminTheme.input} flex-1`}
                          />
                          <label
                            className={`${adminTheme.secondaryButton} ${
                              storageUploadBlocked ? "pointer-events-none opacity-50" : ""
                            }`}
                          >
                            <Upload className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
                            <span>Upload Logo</span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={storageUploadBlocked}
                              className="hidden"
                              onChange={async (ev) => {
                                const file = ev.target.files?.[0];
                                ev.target.value = "";
                                if (!file) return;
                                const up = await uploadTenantMedia("branding", file);
                                if (up.ok && up.publicUrl) {
                                  setCustLogoUrl(up.publicUrl);
                                  setCustLogoR2Key(up.r2Key ?? "");
                                  await fetchAndApplyContext();
                                  setStatusMessage("Logo uploaded. Save settings to apply.");
                                } else {
                                  setStatusMessage(up.error ?? "Logo upload failed.");
                                }
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => setBrandingPickerTarget("logo")}
                            className={adminTheme.secondaryButton}
                          >
                            <span>Media Library</span>
                          </button>
                        </div>
                      </div>

                      {/* Favicon Management */}
                      <div className="sm:col-span-2">
                        <label className={adminTheme.label}>Website Favicon</label>
                        <div className={`${adminTheme.subSurface} flex flex-wrap items-center justify-between gap-4 p-4`}>
                          <div className="flex items-center gap-3.5">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#334155] dark:bg-[#0F172A]">
                              {custFaviconUrl.trim() && !custFaviconPreviewBroken ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={resolveAdminImagePreviewUrl({ url: custFaviconUrl, r2Key: custFaviconR2Key })}
                                  alt="Website favicon preview"
                                  onError={() => setCustFaviconPreviewBroken(true)}
                                  className="h-8 w-8 object-contain"
                                />
                              ) : (
                                <Globe className="h-5 w-5 text-[#94A3B8]" aria-hidden="true" />
                              )}
                            </div>
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="text-[13px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                                  {custFaviconUrl.trim() ? "Custom Favicon Configured" : "Using Website Default Favicon"}
                                </span>
                                {custFaviconUrl.trim() && !custFaviconPreviewBroken ? (
                                  <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#E2E8F0] bg-[#FFFFFF] px-2 py-0.5 text-[11px] text-[#64748B] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8]">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={resolveAdminImagePreviewUrl({ url: custFaviconUrl, r2Key: custFaviconR2Key })}
                                      alt=""
                                      className="h-3.5 w-3.5 object-contain"
                                    />
                                    <span>Tab preview</span>
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                                Recommended: Square 512&times;512 PNG. Supports PNG, ICO, and WebP (max 5 MB).
                              </p>
                              {custFaviconNote ? (
                                <p className="text-[12px] font-medium text-[#D97706] dark:text-[#FCD34D]">
                                  {custFaviconNote}
                                </p>
                              ) : null}
                              {custFaviconError ? (
                                <p className="text-[12px] font-medium text-[#DC2626] dark:text-[#FCA5A5]">
                                  {custFaviconError}
                                </p>
                              ) : null}
                            </div>
                          </div>

                          {permissions.has("store:settings:write") ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <label
                                className={`${adminTheme.secondaryButton} ${
                                  custFaviconUploading || storageUploadBlocked
                                    ? "pointer-events-none opacity-50"
                                    : ""
                                }`}
                              >
                                {custFaviconUploading ? (
                                  <Loader2 className="h-4 w-4 animate-spin text-[#F97316]" aria-hidden="true" />
                                ) : (
                                  <Upload className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
                                )}
                                <span>
                                  {custFaviconUploading
                                    ? "Uploading..."
                                    : custFaviconUrl.trim()
                                      ? "Replace Favicon"
                                      : "Upload Favicon"}
                                </span>
                                <input
                                  type="file"
                                  accept=".png,.ico,.webp,image/png,image/x-icon,image/vnd.microsoft.icon,image/webp"
                                  disabled={custFaviconUploading || storageUploadBlocked}
                                  className="hidden"
                                  onChange={async (ev) => {
                                    const file = ev.target.files?.[0];
                                    ev.target.value = "";
                                    if (!file) return;

                                    setCustFaviconError(null);
                                    setCustFaviconNote(null);

                                    const lowerName = file.name.toLowerCase();
                                    const mime = file.type.trim().toLowerCase();
                                    const isPngOrWebp =
                                      mime === "image/png" ||
                                      mime === "image/webp" ||
                                      lowerName.endsWith(".png") ||
                                      lowerName.endsWith(".webp");
                                    const isIco =
                                      mime === "image/x-icon" ||
                                      mime === "image/vnd.microsoft.icon" ||
                                      lowerName.endsWith(".ico");

                                    if (!isPngOrWebp && !isIco) {
                                      setCustFaviconError(
                                        "Unsupported favicon format. Please upload a PNG, ICO, or WebP file."
                                      );
                                      return;
                                    }

                                    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
                                      setCustFaviconError(
                                        "Favicon file must be non-empty and under 5 MB."
                                      );
                                      return;
                                    }

                                    if (isPngOrWebp && typeof createImageBitmap === "function") {
                                      try {
                                        const bmp = await createImageBitmap(file);
                                        const { width, height } = bmp;
                                        bmp.close();
                                        if (width !== height) {
                                          setCustFaviconNote(
                                            `Uploaded image is ${width}×${height}. A square 512×512 PNG is recommended for sharp browser tabs.`
                                          );
                                        }
                                      } catch {
                                        setCustFaviconError(
                                          "Could not decode image file. Please select a valid PNG, ICO, or WebP icon."
                                        );
                                        return;
                                      }
                                    }

                                    setCustFaviconUploading(true);
                                    try {
                                      const up = await uploadTenantMedia("branding", file);
                                      if (up.ok && up.publicUrl) {
                                        setCustFaviconUrl(up.publicUrl);
                                        setCustFaviconR2Key(up.r2Key ?? "");
                                        setCustFaviconPreviewBroken(false);
                                        await fetchAndApplyContext();
                                        setStatusMessage(
                                          "Favicon uploaded. Click Save Website Settings to publish."
                                        );
                                      } else {
                                        setCustFaviconError(
                                          up.error ?? "Favicon upload failed."
                                        );
                                      }
                                    } finally {
                                      setCustFaviconUploading(false);
                                    }
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => setBrandingPickerTarget("favicon")}
                                className={adminTheme.secondaryButton}
                              >
                                <span>Media Library</span>
                              </button>

                              {custFaviconUrl.trim() ? (
                                <button
                                  type="button"
                                  disabled={custFaviconUploading}
                                  onClick={() => {
                                    setCustFaviconUrl("");
                                    setCustFaviconR2Key("");
                                    setCustFaviconError(null);
                                    setCustFaviconNote(null);
                                    setCustFaviconPreviewBroken(false);
                                    setStatusMessage(
                                      "Favicon removed. Click Save Website Settings to restore the website default."
                                    );
                                  }}
                                  className={adminTheme.dangerCompactButton}
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Remove</span>
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </section>
                  ) : null}

                  {/* Homepage Content */}
                  {custSubTab === "homepage" ? (
                  <section role="tabpanel" className="space-y-4">
                    <h3 className={adminTheme.groupHeading}>Homepage Content</h3>
                    <div className="grid gap-4">
                      <div>
                        <label className={adminTheme.label}>Homepage Banner Headline</label>
                        <input
                          value={custBannerHeadline}
                          onChange={(e) => setCustBannerHeadline(e.target.value)}
                          placeholder="Hero banner headline"
                          className={adminTheme.input}
                        />
                      </div>
                    </div>
                  </section>
                  ) : null}

                  {/* Contact Information & Social Links */}
                  {custSubTab === "contact" ? (
                  <section role="tabpanel" className="space-y-4">
                    <h3 className={adminTheme.groupHeading}>Contact Details &amp; Social Links</h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className={adminTheme.label}>WhatsApp Number</label>
                        <input
                          value={custWhatsapp}
                          onChange={(e) => setCustWhatsapp(e.target.value)}
                          placeholder="+91..."
                          className={adminTheme.input}
                        />
                      </div>
                      <div>
                        <label className={adminTheme.label}>Contact Email</label>
                        <input
                          type="email"
                          value={custEmail}
                          onChange={(e) => setCustEmail(e.target.value)}
                          placeholder="store@example.com"
                          className={adminTheme.input}
                        />
                      </div>
                      <div>
                        <label className={adminTheme.label}>Phone Number</label>
                        <input
                          value={custPhone}
                          onChange={(e) => setCustPhone(e.target.value)}
                          placeholder="+91..."
                          className={adminTheme.input}
                        />
                      </div>
                      <div>
                        <label className={adminTheme.label}>Instagram URL</label>
                        <input
                          type="url"
                          value={custInstagramUrl}
                          onChange={(e) => setCustInstagramUrl(e.target.value)}
                          placeholder="https://www.instagram.com/yourstore/"
                          className={adminTheme.input}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={adminTheme.label}>Store Address</label>
                        <input
                          value={custAddress}
                          onChange={(e) => setCustAddress(e.target.value)}
                          placeholder="Business street address"
                          className={adminTheme.input}
                        />
                      </div>
                    </div>
                  </section>
                  ) : null}

                  {/* SEO & Policies */}
                  {custSubTab === "seo" ? (
                  <section role="tabpanel" className="space-y-4">
                    <h3 className={adminTheme.groupHeading}>SEO &amp; Business Policies</h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className={adminTheme.label}>SEO Title</label>
                        <input
                          value={custSeoTitle}
                          onChange={(e) => setCustSeoTitle(e.target.value)}
                          placeholder="Page title for search engines"
                          className={adminTheme.input}
                        />
                      </div>
                      <div>
                        <label className={adminTheme.label}>Shipping Policy Summary</label>
                        <input
                          value={custShippingNote}
                          onChange={(e) => setCustShippingNote(e.target.value)}
                          placeholder="Delivery and dispatch note"
                          className={adminTheme.input}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={adminTheme.label}>SEO Meta Description</label>
                        <input
                          value={custSeoDesc}
                          onChange={(e) => setCustSeoDesc(e.target.value)}
                          placeholder="Search engine description"
                          className={adminTheme.input}
                        />
                      </div>
                    </div>
                  </section>
                  ) : null}

                  {permissions.has("store:settings:write") ? (
                    <div className="flex justify-end border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
                      <button type="submit" className={adminTheme.primaryButton}>
                        <Save className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
                        <span>Save Website Settings</span>
                      </button>
                    </div>
                  ) : null}
                </form>
              </div>
            ) : null}

            {activeTab === "orders" ? (
              <OrdersManagement
                lang={lang}
                canWrite={permissions.has("store:orders:write")}
              />
            ) : null}

            {activeTab === "payments" ? (
              <PaymentsManagement
                lang={lang}
                canRefund={
                  permissions.has("store:orders:write") &&
                  (ctx.role?.id === "store_owner" || ctx.role?.id === "store_manager")
                }
              />
            ) : null}

            {activeTab === "payment-settings" ? (
              <PaymentSettingsPanel
                lang={lang}
                canWrite={permissions.has("store:settings:write")}
                isOwner={ctx.role?.id === "store_owner"}
              />
            ) : null}

            {activeTab === "customers" ? (
              <CustomersManagement
                lang={lang}
                canWrite={permissions.has("store:customers:write")}
              />
            ) : null}

            {activeTab === "staff" ? (
              <div className="space-y-4">
                {staffUsage ? (
                  <QuotaBanner
                    lang={lang}
                    resourceLabel="Staff Accounts"
                    usedLabel={String(staffUsage.used)}
                    limitLabel={staffUsage.limit === null ? "∞" : String(staffUsage.limit)}
                    remainingLabel={
                      staffUsage.remaining === null
                        ? "Unlimited"
                        : `${staffUsage.remaining} slot(s) (owner included)`
                    }
                    nearLimit={staffUsage.nearLimit}
                    limitReached={staffUsage.limitReached}
                    overQuota={staffUsage.overQuota}
                  />
                ) : null}

                <div className={`${adminTheme.cardPadded} flex flex-wrap items-center justify-between gap-4`}>
                  <div>
                    <h2 className={adminTheme.pageHeading}>
                      {DASHBOARD_COPY[lang].staff}
                    </h2>
                    <p className={`${adminTheme.mutedText} mt-1`}>
                      Invite store team members and manage role-based permissions. Your plan&apos;s staff limit includes the Store Owner plus active, invited, and suspended members.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={
                        staffUsage?.limitReached
                          ? adminTheme.badgeDanger
                          : adminTheme.badgeNeutral
                      }
                    >
                      {staffUsage
                        ? `${staffUsage.used} / ${staffUsage.limit ?? "∞"} members (${staffUsage.remaining ?? "∞"} remaining)`
                        : `${staffList.length} members`}
                    </span>
                  </div>
                </div>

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
                    setStatusMessage(
                      res.ok ? "Staff member invited/updated." : (res.data.error ?? "Failed.")
                    );
                    if (res.ok) {
                      setInviteEmail("");
                      setInviteName("");
                      await Promise.all([loadTabData("staff"), fetchAndApplyContext()]);
                    }
                  }}
                  className={`${adminTheme.cardPadded} space-y-4`}
                >
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className={adminTheme.label}>
                        Staff Email <span className="text-[#DC2626]">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="member@yourstore.com"
                        className={adminTheme.input}
                      />
                    </div>
                    <div>
                      <label className={adminTheme.label}>Full Name</label>
                      <input
                        value={inviteName}
                        onChange={(e) => setInviteName(e.target.value)}
                        placeholder="Staff member name"
                        className={adminTheme.input}
                      />
                    </div>
                    <div>
                      <label className={adminTheme.label}>Role</label>
                      <select
                        value={inviteRole}
                        onChange={(e) => setInviteRole(e.target.value)}
                        className={adminTheme.select}
                      >
                        <option value="store_manager">Store Manager (Configurable)</option>
                        <option value="product_manager">Product Manager</option>
                        <option value="order_manager">Order Manager</option>
                        <option value="store_owner">Store Owner</option>
                      </select>
                    </div>
                  </div>

                  {inviteRole === "store_manager" && availableTenantPerms.length > 0 ? (
                    <div className="space-y-2">
                      <p className={adminTheme.label}>Custom Permissions</p>
                      <div className="flex flex-wrap gap-2.5">
                        {availableTenantPerms.map((p) => (
                          <label
                            key={p.id}
                            className={`${adminTheme.subSurface} flex cursor-pointer items-center gap-2 px-3 py-1.5 text-[12px] text-[#0F172A] dark:text-[#F8FAFC]`}
                          >
                            <input
                              type="checkbox"
                              checked={inviteCustomPerms.includes(p.id)}
                              onChange={(e) =>
                                setInviteCustomPerms((prev) =>
                                  e.target.checked ? [...prev, p.id] : prev.filter((x) => x !== p.id)
                                )
                              }
                              className="accent-[#F97316]"
                            />
                            <span className={adminTheme.monoText}>{p.id}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={Boolean(staffUsage?.limitReached)}
                      title={
                        staffUsage?.limitReached
                          ? "Staff limit reached. Remove an unused member or upgrade your plan."
                          : undefined
                      }
                      className={`${adminTheme.primaryButton} disabled:cursor-not-allowed disabled:opacity-50`}
                    >
                      <UserPlus className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
                      <span>
                        {staffUsage?.limitReached ? "Staff Limit Reached" : "Invite / Assign Role"}
                      </span>
                    </button>
                  </div>
                </form>

                <div className={adminTheme.tableWrapper}>
                  {staffList.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
                      <Users className="h-10 w-10 text-[#CBD5E1] dark:text-[#334155]" />
                      <p className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        No staff members found
                      </p>
                      <p className={adminTheme.mutedText}>
                        Use the form above to invite store managers or team members.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[640px] text-left text-[13px]">
                        <thead className={adminTheme.tableHead}>
                          <tr>
                            <th className="px-4 py-3">Member</th>
                            <th className="px-4 py-3">Role</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                          {staffList.map((m) => (
                            <tr key={m.membershipId} className={adminTheme.tableRow}>
                              <td className="px-4 py-3">
                                <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                                  {m.fullName}
                                </p>
                                <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                                  {m.email}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-[#475569] dark:text-[#CBD5E1]">
                                {m.roleName}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={
                                    m.status === "active"
                                      ? adminTheme.badgeSuccess
                                      : adminTheme.badgeDanger
                                  }
                                >
                                  {m.status}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await adminApiFetch<{ error?: string }>(
                                        `/api/store-admin/staff/${m.membershipId}`,
                                        {
                                          method: "PATCH",
                                          body: JSON.stringify({
                                            status: m.status === "active" ? "suspended" : "active",
                                          }),
                                        }
                                      );
                                      if (!res.ok) {
                                        setStatusMessage(
                                          res.data?.error ?? "Could not update member status."
                                        );
                                        return;
                                      }
                                      setStatusMessage(
                                        m.status === "active"
                                          ? `${m.fullName} suspended.`
                                          : `${m.fullName} reactivated.`
                                      );
                                      await Promise.all([loadTabData("staff"), fetchAndApplyContext()]);
                                    }}
                                    className={
                                      m.status === "active"
                                        ? adminTheme.dangerCompactButton
                                        : adminTheme.compactButton
                                    }
                                  >
                                    {m.status === "active" ? "Suspend" : "Activate"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      m.userId === ctx.user?.id ||
                                      (m.roleId === "store_owner" && ownerMembershipCount <= 1)
                                    }
                                    title={
                                      m.userId === ctx.user?.id
                                        ? "You cannot remove your own membership."
                                        : m.roleId === "store_owner" && ownerMembershipCount <= 1
                                          ? "Last Store Owner cannot be removed."
                                          : "Remove store membership"
                                    }
                                    onClick={async () => {
                                      if (
                                        typeof window !== "undefined" &&
                                        !window.confirm(
                                          `Remove ${m.fullName} (${m.email}) from this store? Their account in other stores (if any) will not be deleted.`
                                        )
                                      ) {
                                        return;
                                      }
                                      const res = await adminApiFetch<{ error?: string }>(
                                        `/api/store-admin/staff/${m.membershipId}`,
                                        { method: "DELETE" }
                                      );
                                      if (!res.ok) {
                                        setStatusMessage(
                                          res.data?.error ?? "Could not remove staff member."
                                        );
                                        return;
                                      }
                                      setStatusMessage(
                                        `Removed ${m.fullName} from this store. Staff slot released.`
                                      );
                                      await Promise.all([loadTabData("staff"), fetchAndApplyContext()]);
                                    }}
                                    className={`${adminTheme.dangerCompactButton} disabled:cursor-not-allowed disabled:opacity-40`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Remove</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </section>
        </main>
      </div>
      <MediaPickerModal
        open={brandingPickerTarget !== null}
        lang={lang}
        uploadFolder="branding"
        uploadSubFolder={brandingPickerTarget === "favicon" ? "favicons" : "logos"}
        onSelect={(picked) => {
          const first = picked[0];
          if (!first) return;
          if (brandingPickerTarget === "favicon") {
            setCustFaviconUrl(first.url);
            setCustFaviconR2Key(first.r2Key);
            setCustFaviconPreviewBroken(false);
            setStatusMessage("Favicon selected from Media Library. Save settings to publish.");
          } else {
            setCustLogoUrl(first.url);
            setCustLogoR2Key(first.r2Key);
            setStatusMessage("Logo selected from Media Library. Save settings to apply.");
          }
        }}
        onClose={() => setBrandingPickerTarget(null)}
      />
    </div>
  );
}
