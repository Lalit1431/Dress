"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { APP_CONFIG } from "@/config/app.config";
import { activeClientConfig } from "@/config/active-client";
import { demoJewelleryClientConfig } from "@/clients/demo-jewellery/client.config";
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
import type { CategoryItem, InstagramPost, OccasionItem, Product } from "@/types";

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
  categories: CategoryItem[];
  occasions: OccasionItem[];
  products: Product[];
  instagramPosts: InstagramPost[];
  brandHighlights: BrandHighlightItem[];
  policies: Record<string, PolicyPageContent>;
  enabledFeatures: ReadonlySet<FeatureKey>;
  hasFeature: (feature: FeatureKey) => boolean;
  isHydrated: boolean;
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
    !isTenantRuntime && isDemo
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

  const activeStaticClient = useDemoJewelleryPreset ? demoJewelleryClientConfig : activeClientConfig;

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
    if (isTenantRuntime && initialStorefront) {
      return new Set<FeatureKey>(initialStorefront.enabledFeatures);
    }
    const baseEntitlements = getPackageFeatures(effectivePackage);
    return new Set<FeatureKey>(
      applyBusinessModeToEntitlements(baseEntitlements, resolvedTemplate.businessMode)
    );
  }, [isTenantRuntime, initialStorefront, effectivePackage, resolvedTemplate.businessMode]);

  useEffect(() => {
    if (typeof document === "undefined" || !isDemo || isTenantRuntime) return;
    if (brandOverride?.businessName?.trim()) {
      document.title = `${effectiveBrand.businessName} — Live Demo`;
    }
  }, [isDemo, isTenantRuntime, brandOverride?.businessName, effectiveBrand.businessName]);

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
      clientId: initialStorefront?.tenantSlug ?? activeStaticClient.clientId,
      tenantId: initialStorefront?.tenantId ?? activeStaticClient.clientId,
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
      brand: effectiveBrand,
      brandCustomization: isDemo && !isTenantRuntime ? brandOverride : null,
      applyDemoBrandCustomization,
      resetDemoBrandCustomization,
      categories:
        useStaticDemoOverride || !initialStorefront
          ? activeStaticClient.categories
          : initialStorefront.categories,
      occasions:
        useStaticDemoOverride || !initialStorefront
          ? activeStaticClient.occasions
          : initialStorefront.occasions,
      products:
        useStaticDemoOverride || !initialStorefront
          ? activeStaticClient.products
          : initialStorefront.products,
      instagramPosts:
        useStaticDemoOverride || !initialStorefront
          ? activeStaticClient.brand.homepage.instagramPosts
          : initialStorefront.instagramPosts,
      brandHighlights: initialStorefront?.brandHighlights ?? DEFAULT_HIGHLIGHTS,
      policies: initialStorefront?.policies ?? policyPages,
      enabledFeatures,
      hasFeature: checkFeature,
      isHydrated,
    }),
    [
      initialStorefront,
      effectiveMode,
      isDemo,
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
