"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
} from "react";
import { APP_CONFIG } from "@/config/app.config";
import { activeClientConfig } from "@/config/active-client";
import {
  applyBrandCustomization,
  buildThemeCssVariables,
} from "@/config/brand.config";
import { getPackageFeatures, hasFeature } from "@/config/features.config";
import { PACKAGES_CONFIG } from "@/config/packages.config";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import type {
  AppMode,
  BrandConfig,
  BrandCustomizationOverride,
  FeatureKey,
  PackageDefinition,
  PackageType,
} from "@/types/platform";
import type { CategoryItem, OccasionItem, Product } from "@/types";

const DEMO_PACKAGE_STORAGE_KEY = "ddo_demo_package_v1";
const DEMO_BRAND_STORAGE_KEY = "ddo_demo_brand_v1";

interface PlatformContextValue {
  mode: AppMode;
  isDemoMode: boolean;
  isProductionMode: boolean;
  clientId: string;
  packageType: PackageType;
  packageInfo: PackageDefinition;
  setDemoPackage: (pkg: PackageType) => void;
  resetDemo: () => void;
  brand: BrandConfig;
  brandCustomization: BrandCustomizationOverride | null;
  applyDemoBrandCustomization: (override: BrandCustomizationOverride) => void;
  resetDemoBrandCustomization: () => void;
  categories: CategoryItem[];
  occasions: OccasionItem[];
  products: Product[];
  enabledFeatures: ReadonlySet<FeatureKey>;
  hasFeature: (feature: FeatureKey) => boolean;
  isHydrated: boolean;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

function resolveProductionPackage(): PackageType {
  // In production mode, honor build-time default package or client config (never browser storage)
  if (
    process.env.NEXT_PUBLIC_DEFAULT_PACKAGE === "basic" ||
    process.env.NEXT_PUBLIC_DEFAULT_PACKAGE === "premium" ||
    process.env.NEXT_PUBLIC_DEFAULT_PACKAGE === "advanced"
  ) {
    return process.env.NEXT_PUBLIC_DEFAULT_PACKAGE;
  }
  return activeClientConfig.purchasedPackage;
}

function isValidPackage(val: unknown): val is PackageType {
  return val === "basic" || val === "premium" || val === "advanced";
}

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const isDemo = APP_CONFIG.mode === "demo";
  const initialPkg: PackageType = isDemo
    ? APP_CONFIG.defaultPackage
    : resolveProductionPackage();

  const [storedPackage, setStoredPackage, isHydrated] = useLocalStorage<PackageType>(
    DEMO_PACKAGE_STORAGE_KEY,
    initialPkg
  );
  const [brandOverride, setBrandOverride] = useLocalStorage<BrandCustomizationOverride | null>(
    DEMO_BRAND_STORAGE_KEY,
    null
  );

  const effectivePackage: PackageType =
    isDemo && isValidPackage(storedPackage) ? storedPackage : initialPkg;

  const effectiveBrand = useMemo<BrandConfig>(() => {
    if (!isDemo || !brandOverride) {
      return activeClientConfig.brand;
    }
    return applyBrandCustomization(activeClientConfig.brand, brandOverride);
  }, [isDemo, brandOverride]);

  // Apply dynamic CSS custom properties for active brand colors
  useEffect(() => {
    const vars = buildThemeCssVariables(effectiveBrand.colors);
    const root = document.documentElement;
    Object.entries(vars).forEach(([key, value]) => {
      root.style.setProperty(key, value);
    });
  }, [effectiveBrand.colors]);

  const setDemoPackage = useCallback(
    (pkg: PackageType) => {
      if (!isDemo) return;
      setStoredPackage(pkg);
    },
    [isDemo, setStoredPackage]
  );

  const applyDemoBrandCustomization = useCallback(
    (override: BrandCustomizationOverride) => {
      if (!isDemo) return;
      setBrandOverride(override);
    },
    [isDemo, setBrandOverride]
  );

  const resetDemoBrandCustomization = useCallback(() => {
    if (!isDemo) return;
    setBrandOverride(null);
  }, [isDemo, setBrandOverride]);

  const resetDemo = useCallback(() => {
    if (!isDemo) return;
    setStoredPackage(APP_CONFIG.defaultPackage);
    setBrandOverride(null);
  }, [isDemo, setStoredPackage, setBrandOverride]);

  const enabledFeatures = useMemo(
    () => new Set(getPackageFeatures(effectivePackage)),
    [effectivePackage]
  );

  const checkFeature = useCallback(
    (feature: FeatureKey) => hasFeature(effectivePackage, feature),
    [effectivePackage]
  );

  const value = useMemo<PlatformContextValue>(
    () => ({
      mode: APP_CONFIG.mode,
      isDemoMode: isDemo,
      isProductionMode: !isDemo,
      clientId: activeClientConfig.clientId,
      packageType: effectivePackage,
      packageInfo: PACKAGES_CONFIG[effectivePackage],
      setDemoPackage,
      resetDemo,
      brand: effectiveBrand,
      brandCustomization: isDemo ? brandOverride : null,
      applyDemoBrandCustomization,
      resetDemoBrandCustomization,
      categories: activeClientConfig.categories,
      occasions: activeClientConfig.occasions,
      products: activeClientConfig.products,
      enabledFeatures,
      hasFeature: checkFeature,
      isHydrated,
    }),
    [
      isDemo,
      effectivePackage,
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

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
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
