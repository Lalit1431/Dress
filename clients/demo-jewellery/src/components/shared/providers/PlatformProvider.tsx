"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { APP_CONFIG } from "@/config/app.config";
import { activeClientConfig } from "@/config/active-client";
import {
  THEME_PRESETS,
  applyBrandCustomization,
  buildThemeCssVariables,
} from "@/config/brand.config";
import { isPlatformMarketingPath } from "@/lib/routing/platform-mode";
import { getPackageFeatures } from "@/config/features.config";
import { PACKAGES_CONFIG } from "@/config/packages.config";
import { policyPages, type PolicyPageContent } from "@/data/policies";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import type { ResolvedTemplateMetadata } from "@/lib/templates/contracts";
import {
  applyBusinessModeToEntitlements,
  resolveTenantTemplateSelection,
} from "@/lib/templates/metadata";
import { TemplateOverrideProvider } from "@/lib/templates/component-registry";
import type {
  BrandHighlightItem,
  SerializedStorefrontPayload,
  StorefrontDesignVariant,
} from "@/lib/storefront/tenant-data";
import {
  fetchPublicBusiness,
  fetchPublicCategories,
  fetchPublicProducts,
  mapPublicBusinessToRuntime,
  mapPublicCategoryToItem,
  mapPublicProductToProduct,
  type RuntimeCategoryItem,
  type RuntimeProduct,
} from "@/lib/storefront/public-api";
import type {
  AppMode,
  BrandConfig,
  BrandCustomizationOverride,
  BusinessMode,
  FeatureKey,
  JewelleryStyleMode,
  PackageDefinition,
  PackageType,
} from "@/types/platform";
import type { InstagramPost, OccasionItem, Product } from "@/types";

export type DemoTemplateType = "fashion" | "jewellery";

const DEMO_PACKAGE_STORAGE_KEY = "ddo_demo_package_v1";
const DEMO_BRAND_STORAGE_KEY = "ddo_demo_brand_v1";
const DEMO_TEMPLATE_STORAGE_KEY = "ddo_demo_template_v1";
const DEMO_JEWELLERY_STYLE_KEY = "ddo_demo_jewellery_style_v1";

const DEFAULT_HIGHLIGHTS: BrandHighlightItem[] = [
  {
    id: "collections",
    title: "Designer Ethnic Collections",
    detail: "Curated bridal, festive & couture silhouettes",
    icon: "sparkles",
  },
  {
    id: "shipping",
    title: "Worldwide Shipping",
    detail: "Dispatched globally across 25+ destinations",
    icon: "globe",
  },
  {
    id: "wholesale",
    title: "Wholesale Opportunities",
    detail: "Partner pricing for boutiques & resellers",
    icon: "briefcase",
  },
  {
    id: "whatsapp",
    title: "WhatsApp Assistance",
    detail: "Personal styling & direct order support",
    icon: "message",
  },
];

interface PlatformContextValue {
  source: "d1_tenant" | "static_fallback";
  mode: AppMode;
  isDemoMode: boolean;
  isProductionMode: boolean;
  clientId: string;
  tenantId: string;
  packageType: PackageType;
  packageInfo: PackageDefinition;
  designVariant: StorefrontDesignVariant;
  resolvedTemplate: ResolvedTemplateMetadata;
  businessMode: BusinessMode;
  defaultLocale: string;
  supportedLocales: string[];
  demoTemplate: DemoTemplateType;
  setDemoTemplate: (tpl: DemoTemplateType) => void;
  demoJewelleryStyle: JewelleryStyleMode;
  setDemoJewelleryStyle: (style: JewelleryStyleMode) => void;
  setDemoPackage: (pkg: PackageType) => void;
  resetDemo: () => void;
  brand: BrandConfig;
  brandCustomization: BrandCustomizationOverride | null;
  applyDemoBrandCustomization: (override: BrandCustomizationOverride) => void;
  resetDemoBrandCustomization: () => void;
  categories: RuntimeCategoryItem[];
  occasions: OccasionItem[];
  products: Product[];
  homepageProducts: RuntimeProduct[];
  homepageProductsStatus: "idle" | "loading" | "ready" | "error";
  homepageProductsError: string | null;
  instagramPosts: InstagramPost[];
  brandHighlights: BrandHighlightItem[];
  policies: Record<string, PolicyPageContent>;
  enabledFeatures: ReadonlySet<FeatureKey>;
  hasFeature: (feature: FeatureKey) => boolean;
  isHydrated: boolean;
  runtimeStatus: "loading" | "ready" | "error";
  runtimeError: string | null;
  logoUrl?: string;
  registerRuntimeProducts: (items: RuntimeProduct[]) => void;
  evictRuntimeProduct: (slugOrId: string) => void;
  ensureHomepageProducts: (force?: boolean) => Promise<void>;
  refreshStorefront: () => Promise<void>;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

function resolveProductionPackage(): PackageType {
  if (
    process.env.NEXT_PUBLIC_DEFAULT_PACKAGE === "starter" ||
    process.env.NEXT_PUBLIC_DEFAULT_PACKAGE === "business" ||
    process.env.NEXT_PUBLIC_DEFAULT_PACKAGE === "premium"
  ) {
    return process.env.NEXT_PUBLIC_DEFAULT_PACKAGE;
  }
  return activeClientConfig.purchasedPackage;
}

function isValidPackage(val: unknown): val is PackageType {
  return val === "starter" || val === "business" || val === "premium";
}

export function PlatformProvider({
  children,
  initialStorefront,
}: {
  children?: React.ReactNode;
  initialStorefront?: SerializedStorefrontPayload | null;
}) {
  const isTenantRuntime = initialStorefront?.source === "d1_tenant";
  const effectiveMode: AppMode = isTenantRuntime
    ? "production"
    : initialStorefront?.mode ?? APP_CONFIG.mode;
  const isDemo = effectiveMode === "demo";
  const liveTenantSlug = !isDemo && !isTenantRuntime ? APP_CONFIG.tenantSlug : "";
  const isLiveApiMode = Boolean(liveTenantSlug);

  const [runtimeState, setRuntimeState] = useState<{
    status: "loading" | "ready" | "error";
    error: string | null;
    tenantSlug: string | null;
    packageType: PackageType | null;
    brand: BrandConfig | null;
    logoUrl: string | null;
    seoTitle: string | null;
    resolvedTemplate: ResolvedTemplateMetadata | null;
    enabledFeatures: ReadonlySet<FeatureKey> | null;
    categories: RuntimeCategoryItem[];
    products: RuntimeProduct[];
    policies: Record<string, PolicyPageContent> | null;
  }>(() => ({
    status: isLiveApiMode ? "loading" : "ready",
    error: null,
    tenantSlug: liveTenantSlug || null,
    packageType: null,
    brand: null,
    logoUrl: null,
    seoTitle: null,
    resolvedTemplate: null,
    enabledFeatures: null,
    categories: [],
    products: [],
    policies: null,
  }));

  const [homepageQuery, setHomepageQuery] = useState<{
    status: "idle" | "loading" | "ready" | "error";
    error: string | null;
    items: RuntimeProduct[];
    tenantSlug: string | null;
  }>({
    status: "idle",
    error: null,
    items: [],
    tenantSlug: null,
  });

  const bizReqSeqRef = useRef(0);
  const homepageReqSeqRef = useRef(0);
  const homepageInFlightRef = useRef<Promise<void> | null>(null);
  const homepageInFlightTenantRef = useRef<string | null>(null);
  const homepageStatusRef = useRef(homepageQuery.status);
  const homepageTenantRef = useRef(homepageQuery.tenantSlug);

  useEffect(() => {
    homepageStatusRef.current = homepageQuery.status;
    homepageTenantRef.current = homepageQuery.tenantSlug;
  }, [homepageQuery.status, homepageQuery.tenantSlug]);

  const mergeRuntimeProduct = (
    existing: RuntimeProduct | undefined,
    incoming: RuntimeProduct
  ): RuntimeProduct => {
    if (!existing) return incoming;
    return {
      ...existing,
      ...incoming,
      // Preserve richer PDP variants when merging a partial list response
      variants: incoming.variants !== undefined ? incoming.variants : existing.variants,
    };
  };

  const registerRuntimeProducts = useCallback((items: RuntimeProduct[]) => {
    if (!items || items.length === 0) return;
    setRuntimeState((prev) => {
      const byId = new Map(prev.products.map((p) => [p.id, p]));
      let changed = false;
      for (const item of items) {
        const existing = byId.get(item.id);
        const merged = mergeRuntimeProduct(existing, item);
        if (!existing || JSON.stringify(existing) !== JSON.stringify(merged)) {
          byId.set(item.id, merged);
          changed = true;
        }
      }
      if (!changed) return prev;
      return { ...prev, products: Array.from(byId.values()) };
    });
  }, []);

  const evictRuntimeProduct = useCallback((slugOrId: string) => {
    if (!slugOrId) return;
    setRuntimeState((prev) => {
      const next = prev.products.filter((p) => p.id !== slugOrId && p.slug !== slugOrId);
      if (next.length === prev.products.length) return prev;
      return { ...prev, products: next };
    });
    setHomepageQuery((prev) => {
      const next = prev.items.filter((p) => p.id !== slugOrId && p.slug !== slugOrId);
      if (next.length === prev.items.length) return prev;
      return { ...prev, items: next };
    });
  }, []);

  const ensureHomepageProducts = useCallback(
    async (force = false) => {
      if (!isLiveApiMode || !liveTenantSlug) return;
      if (
        !force &&
        homepageTenantRef.current === liveTenantSlug &&
        homepageStatusRef.current === "ready"
      ) {
        return;
      }
      if (
        !force &&
        homepageInFlightRef.current &&
        homepageInFlightTenantRef.current === liveTenantSlug
      ) {
        return homepageInFlightRef.current;
      }

      const seq = ++homepageReqSeqRef.current;
      setHomepageQuery((prev) => ({
        status: prev.items.length > 0 && prev.tenantSlug === liveTenantSlug ? prev.status : "loading",
        error: null,
        items: prev.tenantSlug === liveTenantSlug ? prev.items : [],
        tenantSlug: liveTenantSlug,
      }));

      const promise = fetchPublicProducts(liveTenantSlug, { page: 1, pageSize: 12 })
        .then((res) => {
          if (seq !== homepageReqSeqRef.current) return;
          const mapped = res.items.map((p) => mapPublicProductToProduct(p, liveTenantSlug));
          setHomepageQuery({
            status: "ready",
            error: null,
            items: mapped,
            tenantSlug: liveTenantSlug,
          });
          registerRuntimeProducts(mapped);
        })
        .catch((err) => {
          if (seq !== homepageReqSeqRef.current) return;
          const message =
            err instanceof Error ? err.message : "Unable to load featured products.";
          setHomepageQuery((prev) => ({
            status: "error",
            error: message,
            items: prev.tenantSlug === liveTenantSlug ? prev.items : [],
            tenantSlug: liveTenantSlug,
          }));
        })
        .finally(() => {
          if (homepageInFlightRef.current === promise) {
            homepageInFlightRef.current = null;
            homepageInFlightTenantRef.current = null;
          }
        });

      homepageInFlightRef.current = promise;
      homepageInFlightTenantRef.current = liveTenantSlug;
      return promise;
    },
    [isLiveApiMode, liveTenantSlug, registerRuntimeProducts]
  );

  const loadLiveStorefront = useCallback(
    async (signal?: AbortSignal, options?: { markLoading?: boolean }) => {
      if (!liveTenantSlug) return;
      const seq = ++bizReqSeqRef.current;
      if (options?.markLoading) {
        setRuntimeState((prev) => ({
          ...prev,
          status: prev.brand ? prev.status : "loading",
          error: null,
        }));
      }
      try {
        const [biz, cats] = await Promise.all([
          fetchPublicBusiness(liveTenantSlug, signal),
          fetchPublicCategories(liveTenantSlug, signal),
        ]);
        if (signal?.aborted || seq !== bizReqSeqRef.current) return;

        const mappedBiz = mapPublicBusinessToRuntime(biz, activeClientConfig.brand);
        const mappedCats = cats.items.map((c) => mapPublicCategoryToItem(c, liveTenantSlug));

        setRuntimeState((prev) => ({
          status: "ready",
          error: null,
          tenantSlug: mappedBiz.tenantSlug,
          packageType: mappedBiz.packageType,
          brand: mappedBiz.brand,
          logoUrl: mappedBiz.logoUrl ?? null,
          seoTitle: mappedBiz.seoTitle,
          resolvedTemplate: mappedBiz.resolvedTemplate,
          enabledFeatures: mappedBiz.enabledFeatures,
          categories: mappedCats,
          products: prev.products,
          policies: mappedBiz.policies,
        }));

        if (
          homepageTenantRef.current === liveTenantSlug &&
          homepageStatusRef.current === "ready"
        ) {
          void ensureHomepageProducts(true);
        }
      } catch (err) {
        if (signal?.aborted || seq !== bizReqSeqRef.current) return;
        const message =
          err instanceof Error ? err.message : "Unable to load storefront data from API.";
        setRuntimeState((prev) => ({
          ...prev,
          status: "error",
          error: message,
          categories: [],
        }));
      }
    },
    [liveTenantSlug, ensureHomepageProducts]
  );

  useEffect(() => {
    if (!isLiveApiMode) return;
    const controller = new AbortController();
    let active = true;

    void (async () => {
      try {
        const [biz, cats] = await Promise.all([
          fetchPublicBusiness(liveTenantSlug, controller.signal),
          fetchPublicCategories(liveTenantSlug, controller.signal),
        ]);
        if (!active || controller.signal.aborted) return;

        const mappedBiz = mapPublicBusinessToRuntime(biz, activeClientConfig.brand);
        const mappedCats = cats.items.map((c) => mapPublicCategoryToItem(c, liveTenantSlug));

        setRuntimeState((prev) => ({
          status: "ready",
          error: null,
          tenantSlug: mappedBiz.tenantSlug,
          packageType: mappedBiz.packageType,
          brand: mappedBiz.brand,
          logoUrl: mappedBiz.logoUrl ?? null,
          seoTitle: mappedBiz.seoTitle,
          resolvedTemplate: mappedBiz.resolvedTemplate,
          enabledFeatures: mappedBiz.enabledFeatures,
          categories: mappedCats,
          products: prev.products,
          policies: mappedBiz.policies,
        }));
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        const message =
          err instanceof Error ? err.message : "Unable to load storefront data from API.";
        setRuntimeState((prev) => ({
          ...prev,
          status: "error",
          error: message,
          categories: [],
        }));
      }
    })();

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void loadLiveStorefront();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      controller.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isLiveApiMode, liveTenantSlug, loadLiveStorefront]);

  const refreshStorefront = useCallback(async () => {
    await loadLiveStorefront(undefined, { markLoading: true });
  }, [loadLiveStorefront]);

  const initialPkg: PackageType = isTenantRuntime
    ? initialStorefront.packageType
    : isDemo
      ? initialStorefront?.packageType ?? APP_CONFIG.defaultPackage
      : resolveProductionPackage();

  const [storedPackage, setStoredPackage, isHydrated] = useLocalStorage<PackageType>(
    DEMO_PACKAGE_STORAGE_KEY,
    initialPkg
  );
  const defaultDemoTemplate: DemoTemplateType =
    activeClientConfig.brand.industry === "jewellery" ? "jewellery" : "fashion";
  const [storedDemoTemplate, setStoredDemoTemplate] = useLocalStorage<DemoTemplateType>(
    DEMO_TEMPLATE_STORAGE_KEY,
    defaultDemoTemplate
  );
  const [storedJewelleryStyle, setStoredJewelleryStyle] = useLocalStorage<JewelleryStyleMode>(
    DEMO_JEWELLERY_STYLE_KEY,
    "luxury"
  );
  const [fashionBrandOverride, setFashionBrandOverride] =
    useLocalStorage<BrandCustomizationOverride | null>(`${DEMO_BRAND_STORAGE_KEY}_fashion`, null);
  const [jewelleryBrandOverride, setJewelleryBrandOverride] =
    useLocalStorage<BrandCustomizationOverride | null>(`${DEMO_BRAND_STORAGE_KEY}_jewellery`, null);

  const pathname = usePathname();
  const isPlatformRoute = isPlatformMarketingPath(pathname, {
    isTenantRuntime,
    isProductionMode: !isDemo,
  });

  const [demoQuerySync, setDemoQuerySync] = useState<{
    packageType?: PackageType;
    demoTemplate?: DemoTemplateType;
    themeId?: string;
    isEmbedded?: boolean;
  } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || isTenantRuntime || !isDemo) return;
    let active = true;

    const parseSearchParams = () => {
      const sp = new URLSearchParams(window.location.search);
      const pkgParam = sp.get("pkg");
      const tplParam = sp.get("tpl");
      const themeParam = sp.get("theme");
      const embedParam = sp.get("embed");
      if (!active) return;
      setDemoQuerySync({
        packageType: isValidPackage(pkgParam) ? pkgParam : undefined,
        demoTemplate:
          tplParam === "jewellery" || tplParam === "fashion" ? tplParam : undefined,
        themeId: themeParam?.trim() || undefined,
        isEmbedded: embedParam === "1",
      });
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const payload = event.data as {
        type?: string;
        packageType?: string;
        demoTemplate?: string;
        themeId?: string;
      } | null;
      if (!payload || payload.type !== "ddo-demo-sync") return;
      setDemoQuerySync((prev) => ({
        isEmbedded: prev?.isEmbedded ?? false,
        packageType: isValidPackage(payload.packageType)
          ? payload.packageType
          : prev?.packageType,
        demoTemplate:
          payload.demoTemplate === "jewellery" || payload.demoTemplate === "fashion"
            ? payload.demoTemplate
            : prev?.demoTemplate,
        themeId: typeof payload.themeId === "string" ? payload.themeId : prev?.themeId,
      }));
    };

    void Promise.resolve().then(parseSearchParams);
    window.addEventListener("message", onMessage);
    return () => {
      active = false;
      window.removeEventListener("message", onMessage);
    };
  }, [pathname, isTenantRuntime, isDemo]);

  const routeForcedTemplate: DemoTemplateType | undefined =
    pathname?.startsWith("/demo/jewellery-maison")
      ? "jewellery"
      : pathname?.startsWith("/demo/designer-dresses") ||
          pathname?.startsWith("/demo/fashion-couture") ||
          pathname?.startsWith("/demo/basic-essential")
        ? "fashion"
        : undefined;

  const routeForcedPackage: PackageType | undefined = pathname?.startsWith("/demo/basic-essential")
    ? "starter"
    : undefined;

  const effectivePackage: PackageType =
    isLiveApiMode && runtimeState.packageType
      ? runtimeState.packageType
      : !isTenantRuntime && isDemo
        ? demoQuerySync?.packageType ??
          routeForcedPackage ??
          (isValidPackage(storedPackage) ? storedPackage : initialPkg)
        : initialPkg;

  const activeDemoTemplate: DemoTemplateType =
    !isTenantRuntime && isDemo
      ? demoQuerySync?.demoTemplate ??
        routeForcedTemplate ??
        (storedDemoTemplate === "jewellery" ? "jewellery" : defaultDemoTemplate)
      : defaultDemoTemplate;

  // Keep localStorage & demo routing cookie synchronized whenever a /demo/* route forces a template
  useEffect(() => {
    if (typeof document === "undefined" || isTenantRuntime || !isDemo) return;
    const effectiveTpl = routeForcedTemplate ?? activeDemoTemplate;
    document.cookie = `${DEMO_TEMPLATE_STORAGE_KEY}=${effectiveTpl}; Path=/; SameSite=Lax`;
    if (routeForcedTemplate && storedDemoTemplate !== routeForcedTemplate) {
      setStoredDemoTemplate(routeForcedTemplate);
    }
  }, [
    isTenantRuntime,
    isDemo,
    routeForcedTemplate,
    activeDemoTemplate,
    storedDemoTemplate,
    setStoredDemoTemplate,
  ]);

  const brandOverride =
    activeDemoTemplate === "jewellery" ? jewelleryBrandOverride : fashionBrandOverride;
  const setBrandOverride =
    activeDemoTemplate === "jewellery" ? setJewelleryBrandOverride : setFashionBrandOverride;

  const useDemoJewelleryPreset =
    !isTenantRuntime &&
    isDemo &&
    activeDemoTemplate === "jewellery" &&
    activeClientConfig.brand.industry !== "jewellery";

  const useStaticDemoOverride =
    !isTenantRuntime &&
    isDemo &&
    ((activeDemoTemplate === "jewellery" && initialStorefront?.brand.industry !== "jewellery") ||
      (activeDemoTemplate === "fashion" && initialStorefront?.brand.industry === "jewellery"));

  const activeStaticClient = useDemoJewelleryPreset ? activeClientConfig : activeClientConfig;

  const activeJewelleryStyle: JewelleryStyleMode =
    !isTenantRuntime &&
    isDemo &&
    (storedJewelleryStyle === "luxury" || storedJewelleryStyle === "fashion")
      ? storedJewelleryStyle
      : "luxury";

  const baseBrand =
    useStaticDemoOverride || !initialStorefront
      ? activeStaticClient.brand
      : initialStorefront.brand;
  const syncedThemeId = demoQuerySync?.themeId;
  const effectiveBrand = useMemo<BrandConfig>(() => {
    let resolved =
      isTenantRuntime || !isDemo || !brandOverride
        ? baseBrand
        : applyBrandCustomization(baseBrand, brandOverride);

    if (!isTenantRuntime && isDemo && syncedThemeId) {
      const matchedPreset = THEME_PRESETS.find((p) => p.id === syncedThemeId);
      if (matchedPreset) {
        resolved = applyBrandCustomization(resolved, {
          presetId: matchedPreset.id,
          primaryColor: matchedPreset.colors.primary,
          secondaryColor: matchedPreset.colors.secondary,
          accentColor: matchedPreset.colors.accent,
          backgroundColor: matchedPreset.colors.background,
        });
      }
    }

    if (
      !isTenantRuntime &&
      isDemo &&
      (activeDemoTemplate === "jewellery" || resolved.industry === "jewellery") &&
      resolved.homepage.templateVersion === "1.0.0"
    ) {
      return {
        ...resolved,
        homepage: {
          ...resolved.homepage,
          jewelleryTemplate: {
            styleMode: activeJewelleryStyle,
            ...(resolved.homepage.jewelleryTemplate ?? {}),
            ...(storedJewelleryStyle ? { styleMode: activeJewelleryStyle } : {}),
          },
        },
      };
    }
    return resolved;
  }, [
    isTenantRuntime,
    isDemo,
    brandOverride,
    baseBrand,
    syncedThemeId,
    activeDemoTemplate,
    activeJewelleryStyle,
    storedJewelleryStyle,
  ]);

  // Apply dynamic CSS custom properties for active tenant/demo brand colors (never mutate platform marketing routes)
  useEffect(() => {
    if (isPlatformRoute) return;
    const vars = buildThemeCssVariables(effectiveBrand.colors);
    const root = document.documentElement;
    Object.entries(vars).forEach(([key, value]) => {
      root.style.setProperty(key, value);
    });
  }, [effectiveBrand.colors, isPlatformRoute]);

  const setDemoPackage = useCallback(
    (pkg: PackageType) => {
      if (!isDemo || isTenantRuntime) return;
      setDemoQuerySync((prev) => (prev ? { ...prev, packageType: undefined } : prev));
      setStoredPackage(pkg);
    },
    [isDemo, isTenantRuntime, setStoredPackage]
  );

  const applyDemoBrandCustomization = useCallback(
    (override: BrandCustomizationOverride) => {
      if (!isDemo || isTenantRuntime) return;
      setDemoQuerySync((prev) => (prev ? { ...prev, themeId: undefined } : prev));
      setBrandOverride(override);
    },
    [isDemo, isTenantRuntime, setBrandOverride]
  );

  const resetDemoBrandCustomization = useCallback(() => {
    if (!isDemo || isTenantRuntime) return;
    setDemoQuerySync((prev) => (prev ? { ...prev, themeId: undefined } : prev));
    setBrandOverride(null);
  }, [isDemo, isTenantRuntime, setBrandOverride]);

  const resetDemo = useCallback(() => {
    if (!isDemo || isTenantRuntime) return;
    setDemoQuerySync((prev) =>
      prev ? { ...prev, packageType: undefined, themeId: undefined } : prev
    );
    setStoredPackage(APP_CONFIG.defaultPackage);
    setStoredDemoTemplate(defaultDemoTemplate);
    setStoredJewelleryStyle("luxury");
    setFashionBrandOverride(null);
    setJewelleryBrandOverride(null);
    if (typeof document !== "undefined") {
      document.cookie = `${DEMO_TEMPLATE_STORAGE_KEY}=${defaultDemoTemplate}; Path=/; SameSite=Lax`;
    }
  }, [
    isDemo,
    isTenantRuntime,
    setStoredPackage,
    setStoredDemoTemplate,
    defaultDemoTemplate,
    setStoredJewelleryStyle,
    setFashionBrandOverride,
    setJewelleryBrandOverride,
  ]);

  const setDemoTemplate = useCallback(
    (tpl: DemoTemplateType) => {
      if (!isDemo || isTenantRuntime) return;
      setStoredDemoTemplate(tpl);
      if (typeof document !== "undefined") {
        document.cookie = `${DEMO_TEMPLATE_STORAGE_KEY}=${tpl}; Path=/; SameSite=Lax`;
      }
    },
    [isDemo, isTenantRuntime, setStoredDemoTemplate]
  );

  const setDemoJewelleryStyle = useCallback(
    (style: JewelleryStyleMode) => {
      if (!isDemo || isTenantRuntime) return;
      setStoredJewelleryStyle(style);
    },
    [isDemo, isTenantRuntime, setStoredJewelleryStyle]
  );

  // Resolve serializable template selection & businessMode consistently for D1, static export & Demo Mode
  const resolvedTemplate: ResolvedTemplateMetadata = useMemo(() => {
    if (isLiveApiMode && runtimeState.resolvedTemplate) {
      return runtimeState.resolvedTemplate;
    }
    if (
      isTenantRuntime &&
      initialStorefront?.resolvedTemplate &&
      initialStorefront.resolvedTemplate.designVariant === initialStorefront.designVariant
    ) {
      return initialStorefront.resolvedTemplate;
    }

    const fallbackTenantId = initialStorefront?.tenantId ?? activeStaticClient.clientId;
    const baseEntitlements =
      isTenantRuntime && initialStorefront
        ? initialStorefront.enabledFeatures
        : getPackageFeatures(effectivePackage);
    const demoDesignVariant: StorefrontDesignVariant | undefined =
      isTenantRuntime && initialStorefront
        ? initialStorefront.designVariant
        : isDemo
          ? activeDemoTemplate === "jewellery" || effectiveBrand.homepage.designVariant === "jewellery"
            ? "jewellery"
            : effectivePackage === "starter"
              ? "basic"
              : "premium"
          : effectiveBrand.homepage.designVariant;

    return resolveTenantTemplateSelection({
      tenantId: fallbackTenantId,
      industryType: effectiveBrand.industry,
      packageType: effectivePackage,
      entitledFeatures: baseEntitlements,
      designVariant: demoDesignVariant,
      templateId:
        !isTenantRuntime && isDemo && activeDemoTemplate === "jewellery"
          ? "jewellery-maison"
          : !isTenantRuntime && isDemo && effectivePackage === "starter"
            ? "basic-essential"
            : effectiveBrand.homepage.templateId,
      templateVersion: effectiveBrand.homepage.templateVersion,
      themeId: effectiveBrand.homepage.themeId,
      businessMode: effectiveBrand.homepage.businessMode,
      defaultLocale: effectiveBrand.homepage.defaultLocale,
      supportedLocales: effectiveBrand.homepage.supportedLocales,
      overrideBindings: effectiveBrand.homepage.overrideBindings,
    });
  }, [
    isLiveApiMode,
    runtimeState.resolvedTemplate,
    isTenantRuntime,
    initialStorefront,
    effectivePackage,
    isDemo,
    activeDemoTemplate,
    effectiveBrand,
    activeStaticClient.clientId,
  ]);

  // In D1 multi-tenant mode, enabledFeatures come strictly from server `package_features` + businessMode
  const enabledFeatures = useMemo(() => {
    if (isLiveApiMode && runtimeState.enabledFeatures) {
      return runtimeState.enabledFeatures;
    }
    if (isTenantRuntime && initialStorefront) {
      return new Set<FeatureKey>(initialStorefront.enabledFeatures);
    }
    const baseEntitlements = getPackageFeatures(effectivePackage);
    return new Set<FeatureKey>(
      applyBusinessModeToEntitlements(baseEntitlements, resolvedTemplate.businessMode)
    );
  }, [
    isLiveApiMode,
    runtimeState.enabledFeatures,
    isTenantRuntime,
    initialStorefront,
    effectivePackage,
    resolvedTemplate.businessMode,
  ]);

  useEffect(() => {
    if (typeof document === "undefined") return;

    const applyDocumentFavicon = (href: string) => {
      if (!href || !document.head) return;
      const cleanPath = href.toLowerCase().split("?")[0];
      const mime = cleanPath.endsWith(".png")
        ? "image/png"
        : cleanPath.endsWith(".webp")
          ? "image/webp"
          : cleanPath.endsWith(".svg")
            ? "image/svg+xml"
            : cleanPath.endsWith(".ico")
              ? "image/x-icon"
              : undefined;

      const existingIcons = document.head.querySelectorAll<HTMLLinkElement>(
        'link[rel="icon"], link[rel="shortcut icon"]'
      );

      // Update existing icon links in place instead of removing React/Next.js-managed <head> nodes.
      if (existingIcons.length > 0) {
        existingIcons.forEach((link) => {
          if (link.getAttribute("href") !== href) {
            link.href = href;
          }
          if (mime) {
            if (link.type !== mime) link.type = mime;
          } else if (link.hasAttribute("type")) {
            link.removeAttribute("type");
          }
        });
        return;
      }

      for (const rel of ["icon", "shortcut icon"] as const) {
        const link = document.createElement("link");
        link.rel = rel;
        link.setAttribute("data-wb-managed", "favicon");
        if (mime) link.type = mime;
        link.href = href;
        document.head.appendChild(link);
      }
    };

    if (isLiveApiMode && runtimeState.brand) {
      const vars = buildThemeCssVariables(runtimeState.brand.colors);
      for (const [k, v] of Object.entries(vars)) {
        document.documentElement.style.setProperty(k, v);
      }
      document.title = runtimeState.seoTitle || runtimeState.brand.businessName;
      applyDocumentFavicon(runtimeState.brand.faviconUrl || activeStaticClient.brand.faviconUrl);
      return;
    }

    if (isLiveApiMode && runtimeState.status === "error") {
      applyDocumentFavicon(activeStaticClient.brand.faviconUrl);
      return;
    }

    if (!isDemo || isTenantRuntime) {
      applyDocumentFavicon(effectiveBrand.faviconUrl || activeStaticClient.brand.faviconUrl);
      return;
    }

    if (brandOverride?.businessName?.trim()) {
      document.title = `${effectiveBrand.businessName} — Live Demo`;
    }
    applyDocumentFavicon(effectiveBrand.faviconUrl || activeStaticClient.brand.faviconUrl);
  }, [
    isLiveApiMode,
    runtimeState.brand,
    runtimeState.seoTitle,
    runtimeState.status,
    isDemo,
    isTenantRuntime,
    brandOverride?.businessName,
    effectiveBrand.businessName,
    effectiveBrand.faviconUrl,
    activeStaticClient.brand.faviconUrl,
  ]);

  const checkFeature = useCallback(
    (feature: FeatureKey) => enabledFeatures.has(feature),
    [enabledFeatures]
  );

  // Separate configurable design variant from package entitlements in D1 mode;
  // in Demo mode, switching packages previews the corresponding showcase cleanly.
  const designVariant: StorefrontDesignVariant = resolvedTemplate.designVariant;

  const value = useMemo<PlatformContextValue>(
    () => ({
      source: initialStorefront?.source ?? "static_fallback",
      mode: effectiveMode,
      isDemoMode: isDemo,
      isProductionMode: !isDemo,
      clientId: runtimeState.tenantSlug ?? initialStorefront?.tenantSlug ?? activeStaticClient.clientId,
      tenantId: runtimeState.tenantSlug ?? initialStorefront?.tenantId ?? activeStaticClient.clientId,
      packageType: effectivePackage,
      packageInfo: PACKAGES_CONFIG[effectivePackage],
      designVariant,
      resolvedTemplate,
      businessMode: resolvedTemplate.businessMode,
      defaultLocale: resolvedTemplate.defaultLocale,
      supportedLocales: resolvedTemplate.supportedLocales,
      demoTemplate: activeDemoTemplate,
      setDemoTemplate,
      demoJewelleryStyle: activeJewelleryStyle,
      setDemoJewelleryStyle,
      setDemoPackage,
      resetDemo,
      brand: isLiveApiMode && runtimeState.brand ? runtimeState.brand : effectiveBrand,
      brandCustomization: isDemo && !isTenantRuntime ? brandOverride : null,
      applyDemoBrandCustomization,
      resetDemoBrandCustomization,
      categories: isLiveApiMode
        ? runtimeState.categories
        : useStaticDemoOverride || !initialStorefront
          ? activeStaticClient.categories
          : initialStorefront.categories,
      occasions: isLiveApiMode
        ? []
        : useStaticDemoOverride || !initialStorefront
          ? activeStaticClient.occasions
          : initialStorefront.occasions,
      products: isLiveApiMode
        ? runtimeState.products
        : useStaticDemoOverride || !initialStorefront
          ? activeStaticClient.products
          : initialStorefront.products,
      homepageProducts: isLiveApiMode ? homepageQuery.items : [],
      homepageProductsStatus: isLiveApiMode ? homepageQuery.status : "ready",
      homepageProductsError: isLiveApiMode ? homepageQuery.error : null,
      instagramPosts:
        useStaticDemoOverride || !initialStorefront
          ? activeStaticClient.brand.homepage.instagramPosts
          : initialStorefront.instagramPosts,
      brandHighlights: initialStorefront?.brandHighlights ?? DEFAULT_HIGHLIGHTS,
      policies: runtimeState.policies ?? initialStorefront?.policies ?? policyPages,
      enabledFeatures,
      hasFeature: checkFeature,
      isHydrated,
      runtimeStatus: isLiveApiMode ? runtimeState.status : "ready",
      runtimeError: isLiveApiMode ? runtimeState.error : null,
      logoUrl: runtimeState.logoUrl ?? undefined,
      registerRuntimeProducts,
      evictRuntimeProduct,
      ensureHomepageProducts,
      refreshStorefront,
    }),
    [
      initialStorefront,
      effectiveMode,
      isDemo,
      isLiveApiMode,
      runtimeState,
      homepageQuery,
      registerRuntimeProducts,
      evictRuntimeProduct,
      ensureHomepageProducts,
      refreshStorefront,
      isTenantRuntime,
      activeStaticClient,
      effectivePackage,
      designVariant,
      resolvedTemplate,
      activeDemoTemplate,
      setDemoTemplate,
      activeJewelleryStyle,
      setDemoJewelleryStyle,
      setDemoPackage,
      resetDemo,
      effectiveBrand,
      brandOverride,
      applyDemoBrandCustomization,
      resetDemoBrandCustomization,
      useStaticDemoOverride,
      enabledFeatures,
      checkFeature,
      isHydrated,
    ]
  );

  return (
    <PlatformContext.Provider value={value}>
      <TemplateOverrideProvider bindings={resolvedTemplate.overrideBindings}>
        {children}
      </TemplateOverrideProvider>
    </PlatformContext.Provider>
  );
}

/** Semantic provider aliases requested by the platform architecture */
export const PackageProvider = PlatformProvider;
export const BrandProvider = PlatformProvider;
export const FeatureProvider = PlatformProvider;

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw new Error("usePlatform must be used inside PlatformProvider");
  }
  return ctx;
}

export function usePackage() {
  const ctx = usePlatform();
  return {
    packageType: ctx.packageType,
    packageInfo: ctx.packageInfo,
    designVariant: ctx.designVariant,
    resolvedTemplate: ctx.resolvedTemplate,
    businessMode: ctx.businessMode,
    defaultLocale: ctx.defaultLocale,
    supportedLocales: ctx.supportedLocales,
    demoTemplate: ctx.demoTemplate,
    setDemoTemplate: ctx.setDemoTemplate,
    demoJewelleryStyle: ctx.demoJewelleryStyle,
    setDemoJewelleryStyle: ctx.setDemoJewelleryStyle,
    setDemoPackage: ctx.setDemoPackage,
    resetDemo: ctx.resetDemo,
    isDemoMode: ctx.isDemoMode,
    isProductionMode: ctx.isProductionMode,
    isHydrated: ctx.isHydrated,
  };
}

export function useBrand() {
  const ctx = usePlatform();
  return {
    brand: ctx.brand,
    brandCustomization: ctx.brandCustomization,
    applyDemoBrandCustomization: ctx.applyDemoBrandCustomization,
    resetDemoBrandCustomization: ctx.resetDemoBrandCustomization,
    isDemoMode: ctx.isDemoMode,
  };
}

export function useFeatures() {
  const ctx = usePlatform();
  return {
    enabledFeatures: ctx.enabledFeatures,
    hasFeature: ctx.hasFeature,
    packageType: ctx.packageType,
  };
}
