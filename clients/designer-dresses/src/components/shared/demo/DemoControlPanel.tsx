"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  EyeOff,
  LayoutDashboard,
  Monitor,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tablet,
  Upload,
  X,
} from "lucide-react";
import { useBrand, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { PACKAGES_CONFIG, PACKAGE_ORDER } from "@/config/packages.config";
import {
  getDefaultThemeForTemplate,
  getThemesForTemplate,
  THEME_PRESETS,
} from "@/config/brand.config";
import { cn } from "@/lib/utils";
import type { BrandCustomizationOverride, PackageType } from "@/types/platform";

export type DemoViewportDevice = "desktop" | "tablet" | "mobile";

interface DemoControlPanelProps {
  device?: DemoViewportDevice;
  onDeviceChange?: (device: DemoViewportDevice) => void;
}

export function DemoControlPanel({
  device: controlledDevice,
  onDeviceChange,
}: DemoControlPanelProps = {}) {
  const { source } = usePlatform();
  const {
    isDemoMode,
    packageType,
    packageInfo,
    demoTemplate,
    setDemoTemplate,
    demoJewelleryStyle,
    setDemoJewelleryStyle,
    resolvedTemplate,
    setDemoPackage,
    resetDemo,
  } = usePackage();
  const {
    brand,
    brandCustomization,
    applyDemoBrandCustomization,
    resetDemoBrandCustomization,
  } = useBrand();

  const pathname = usePathname();
  const router = useRouter();
  const [isHidden, setIsHidden] = useState(false);
  const [isEmbedded, setIsEmbedded] = useState(false);
  const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
  const [isMobileExpanded, setIsMobileExpanded] = useState(false);
  const [localDevice, setLocalDevice] = useState<DemoViewportDevice>("desktop");

  const activeDevice = controlledDevice ?? localDevice;
  const setDevice = (next: DemoViewportDevice) => {
    if (onDeviceChange) onDeviceChange(next);
    else setLocalDevice(next);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      const sp = new URLSearchParams(window.location.search);
      setIsEmbedded(sp.get("embed") === "1");
    });
    return () => {
      active = false;
    };
  }, [pathname]);

  // Local draft state for Brand Customizer
  const [draft, setDraft] = useState<BrandCustomizationOverride>({
    businessName: brand.businessName,
    logoUrl: brand.logoUrl ?? "",
    primaryColor: brand.colors.primary,
    secondaryColor: brand.colors.secondary,
    accentColor: brand.colors.accent,
    backgroundColor: brand.colors.background,
    tagline: brand.tagline,
    whatsappNumber: brand.contact.whatsappNumber,
    instagramUrl: brand.social.instagramUrl,
  });

  // Sync draft right when opening customizer (avoids setState in effect)
  const openCustomizer = () => {
    setDraft({
      businessName: brand.businessName,
      logoUrl: brand.logoUrl ?? "",
      primaryColor: brand.colors.primary,
      secondaryColor: brand.colors.secondary,
      accentColor: brand.colors.accent,
      backgroundColor: brand.colors.background,
      tagline: brand.tagline,
      whatsappNumber: brand.contact.whatsappNumber,
      instagramUrl: brand.social.instagramUrl,
      presetId: activeThemeId,
    });
    setIsCustomizerOpen(true);
  };

  useEffect(() => {
    if (!isCustomizerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsCustomizerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCustomizerOpen]);

  if (!isDemoMode || isEmbedded || source === "d1_tenant") {
    return null;
  }

  const availableThemes = getThemesForTemplate(demoTemplate);
  const activeThemeId: string = availableThemes.some(
    (t) => t.id === (brandCustomization?.presetId || brand.homepage.themeId)
  )
    ? brandCustomization?.presetId ||
      brand.homepage.themeId ||
      getDefaultThemeForTemplate(demoTemplate)
    : getDefaultThemeForTemplate(demoTemplate);

  const syncUrlParams = (updates: { pkg?: PackageType; theme?: string }) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (updates.pkg) url.searchParams.set("pkg", updates.pkg);
    if (updates.theme) url.searchParams.set("theme", updates.theme);
    window.history.replaceState({}, "", url.toString());
  };

  const handleThemeChange = (nextThemeId: string) => {
    applyDemoBrandCustomization({
      ...brandCustomization,
      presetId: nextThemeId,
      primaryColor: undefined,
      secondaryColor: undefined,
      accentColor: undefined,
      backgroundColor: undefined,
    });
    syncUrlParams({ theme: nextThemeId });
  };

  const handlePackageChange = (nextPkg: PackageType) => {
    setDemoPackage(nextPkg);
    syncUrlParams({ pkg: nextPkg });
  };

  const handleResetAll = () => {
    resetDemo();
    setDevice("desktop");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("pkg");
      url.searchParams.delete("theme");
      window.history.replaceState({}, "", url.toString());
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDraft((prev) => ({ ...prev, logoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApplyBrand = (e: React.FormEvent) => {
    e.preventDefault();
    applyDemoBrandCustomization(draft);
    if (draft.presetId) {
      syncUrlParams({ theme: draft.presetId });
    }
    setIsCustomizerOpen(false);
  };

  if (isHidden) {
    return (
      <div className="sticky top-0 z-[55] flex justify-end px-4 py-1.5 pointer-events-none">
        <button
          type="button"
          onClick={() => setIsHidden(false)}
          aria-label="Show Demo Control Panel"
          data-testid="demo-panel-restore"
          className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-700 bg-[#0F172A] px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-lg transition-colors hover:border-[#F97316]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#F97316]" aria-hidden="true" />
          <span>Demo ({packageInfo.name})</span>
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Compact Sticky Top Demo Control Bar (WebBharari Navy / Orange / White) */}
      <aside
        aria-label="Live Demo Control Panel"
        data-testid="demo-control-panel"
        className="sticky top-0 z-[55] w-full border-b border-slate-800 bg-[#0F172A] text-white shadow-md"
      >
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2.5 px-3 py-2 sm:px-5">
          {/* Left: Platform Back + Demo Badge + Pricing */}
          <div className="flex items-center gap-2">
            <Link
              href="/templates"
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-slate-700 bg-[#1E293B] px-2.5 text-[11px] font-semibold text-slate-200 transition-colors hover:border-[#F97316] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Platform</span>
            </Link>

            <span className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-[#F97316]/15 px-2.5 text-[11px] font-semibold text-[#FF9A62] ring-1 ring-[#F97316]/40">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#F97316]" aria-hidden="true" />
              <span>Demo Mode</span>
            </span>

            <div className="hidden text-[11px] xl:block" data-testid="demo-active-pricing">
              <span className="font-semibold text-white">{packageInfo.pricing.oneTimeLabel}</span>
              <span className="mx-1.5 text-slate-500">·</span>
              <span className="text-slate-300">{packageInfo.pricing.monthlyLabel}</span>
            </div>

            <button
              type="button"
              onClick={() => setIsMobileExpanded((p) => !p)}
              className="ml-1 inline-flex h-8 cursor-pointer items-center gap-1 rounded-[8px] border border-slate-700 bg-[#1E293B] px-2.5 text-[11px] font-semibold text-slate-200 lg:hidden"
            >
              <span>Controls</span>
              <ChevronUp
                className={cn("h-3.5 w-3.5 transition-transform", !isMobileExpanded && "rotate-180")}
              />
            </button>
          </div>

          {/* Center: Viewport Switcher + Template / Theme / Package Selectors */}
          <div
            className={cn(
              "w-full flex-wrap items-center gap-2 lg:flex lg:w-auto",
              isMobileExpanded ? "flex" : "hidden lg:flex"
            )}
          >
            {/* Responsive Viewport Switcher */}
            <div
              role="group"
              aria-label="Preview device viewport"
              className="inline-flex h-8 items-center gap-0.5 rounded-[8px] border border-slate-700 bg-[#1E293B] p-0.5"
            >
              {(
                [
                  { id: "desktop", label: "Desktop", Icon: Monitor },
                  { id: "tablet", label: "Tablet", Icon: Tablet },
                  { id: "mobile", label: "Mobile", Icon: Smartphone },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = activeDevice === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDevice(id)}
                    className={cn(
                      "inline-flex h-7 cursor-pointer items-center gap-1 rounded-[6px] px-2.5 text-[11px] font-semibold transition-colors",
                      active
                        ? "bg-[#F97316] text-white"
                        : "text-slate-300 hover:text-white"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Template Dropdown */}
            <select
              aria-label="Select demo website template"
              data-testid="demo-template-select"
              value={demoTemplate}
              onChange={(e) => {
                const nextTpl = e.target.value as "fashion" | "jewellery";
                setDemoTemplate(nextTpl);
                const nextDefault = getDefaultThemeForTemplate(nextTpl);
                const isCompatible = getThemesForTemplate(nextTpl).some(
                  (t) => t.id === activeThemeId
                );
                const nextTheme = isCompatible ? activeThemeId : nextDefault;
                if (!isCompatible) {
                  applyDemoBrandCustomization({
                    ...brandCustomization,
                    presetId: nextDefault,
                    primaryColor: undefined,
                    secondaryColor: undefined,
                    accentColor: undefined,
                    backgroundColor: undefined,
                  });
                }
                if (pathname?.startsWith("/demo/")) {
                  const targetRoute =
                    nextTpl === "jewellery"
                      ? "/demo/jewellery-maison"
                      : "/demo/designer-dresses";
                  const params = new URLSearchParams();
                  params.set("pkg", packageType);
                  params.set("theme", nextTheme);
                  router.push(`${targetRoute}?${params.toString()}`);
                } else {
                  syncUrlParams({ theme: nextTheme });
                }
              }}
              className="h-9 w-full min-w-0 cursor-pointer rounded-[8px] border border-slate-700 bg-[#1E293B] px-2.5 text-[11px] font-semibold text-white focus:border-[#F97316] focus:outline-none sm:h-8 sm:w-auto"
            >
              <option value="fashion">Fashion — Designer Dresses</option>
              <option value="jewellery">Jewellery — Rajwada Jewellery</option>
            </select>

            {demoTemplate === "jewellery" && resolvedTemplate?.templateVersion === "1.0.0" ? (
              <select
                aria-label="Jewellery showcase style focus"
                data-testid="demo-jewellery-style"
                value={demoJewelleryStyle}
                onChange={(e) =>
                  setDemoJewelleryStyle(e.target.value as "both" | "luxury" | "fashion")
                }
                className="h-8 cursor-pointer rounded-[8px] border border-slate-700 bg-[#1E293B] px-2.5 text-[11px] font-semibold text-slate-200 focus:border-[#F97316] focus:outline-none"
              >
                <option value="both">Luxury + Fashion</option>
                <option value="luxury">Luxury Only</option>
                <option value="fashion">Fashion Only</option>
              </select>
            ) : null}

            {/* Theme Dropdown */}
            <select
              aria-label="Select demo theme"
              value={activeThemeId}
              onChange={(e) => handleThemeChange(e.target.value)}
              className="h-9 w-full min-w-0 cursor-pointer rounded-[8px] border border-slate-700 bg-[#1E293B] px-2.5 text-[11px] font-semibold text-white focus:border-[#F97316] focus:outline-none sm:h-8 sm:w-auto"
            >
              {availableThemes.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
            </select>

            {/* Package Dropdown */}
            <select
              aria-label="Select demo package"
              data-testid="demo-package-select"
              value={packageType}
              onChange={(e) => handlePackageChange(e.target.value as PackageType)}
              className="h-9 w-full min-w-0 cursor-pointer rounded-[8px] border border-slate-700 bg-[#1E293B] px-2.5 text-[11px] font-semibold text-white focus:border-[#F97316] focus:outline-none sm:h-8 sm:w-auto"
            >
              {PACKAGE_ORDER.map((pkgId) => {
                const def = PACKAGES_CONFIG[pkgId];
                return (
                  <option key={pkgId} value={pkgId}>
                    {def.name} ({def.pricing.oneTimeLabel})
                  </option>
                );
              })}
            </select>
          </div>

          {/* Right: Action Buttons */}
          <div
            className={cn(
              "w-full flex-wrap items-center gap-1.5 border-t border-slate-800 pt-2 lg:flex lg:w-auto lg:border-t-0 lg:pt-0",
              isMobileExpanded ? "flex" : "hidden lg:flex"
            )}
          >
            {packageType === "advanced" ? (
              <Link
                href="/demo/admin"
                data-testid="demo-open-admin"
                className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-[#F97316] px-3 text-[11px] font-semibold text-white transition-colors hover:bg-[#EA580C]"
              >
                <LayoutDashboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Admin Preview</span>
              </Link>
            ) : null}

            <Link
              href="/demo/pricing"
              data-testid="demo-compare-packages"
              className="inline-flex h-8 items-center rounded-[8px] border border-slate-700 bg-[#1E293B] px-3 text-[11px] font-semibold text-slate-200 transition-colors hover:border-[#F97316] hover:text-white"
            >
              Compare Packages
            </Link>

            <button
              type="button"
              data-testid="demo-customize-brand"
              onClick={openCustomizer}
              className={cn(
                "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border px-3 text-[11px] font-semibold transition-colors",
                brandCustomization
                  ? "border-[#F97316] bg-[#F97316]/15 text-[#FF9A62]"
                  : "border-slate-700 bg-[#1E293B] text-slate-200 hover:border-[#F97316] hover:text-white"
              )}
            >
              <Palette className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Customize Brand</span>
            </button>

            <button
              type="button"
              data-testid="demo-reset"
              onClick={handleResetAll}
              title="Reset Demo Package & Branding"
              aria-label="Reset Demo"
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[8px] border border-slate-700 bg-[#1E293B] px-2.5 text-[11px] font-semibold text-slate-300 transition-colors hover:border-[#F97316] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">Reset</span>
            </button>

            <button
              type="button"
              data-testid="demo-hide-panel"
              onClick={() => setIsHidden(true)}
              title="Hide Demo Panel"
              aria-label="Hide Demo Panel"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[8px] border border-slate-700 bg-[#1E293B] text-slate-300 transition-colors hover:border-[#F97316] hover:text-white"
            >
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Brand Customization Drawer */}
      {isCustomizerOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-charcoal/55 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Live Brand Customization"
          onClick={() => setIsCustomizerOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col bg-ivory text-charcoal shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gold/25 px-6 py-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-burgundy">
                  Live Client Presentation
                </p>
                <h2 className="font-display text-xl text-charcoal">Customize Demo Brand</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsCustomizerOpen(false)}
                aria-label="Close brand customizer"
                className="flex h-8 w-8 cursor-pointer items-center justify-center border border-charcoal/20 text-charcoal hover:border-burgundy hover:text-burgundy"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleApplyBrand}
              className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
            >
              {/* Theme Presets */}
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-charcoal">
                  Theme Presets
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {availableThemes.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`preset-${preset.id}`}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          presetId: preset.id,
                          primaryColor: preset.colors.primary,
                          secondaryColor: preset.colors.secondary,
                          accentColor: preset.colors.accent,
                          backgroundColor: preset.colors.background,
                        }))
                      }
                      className={cn(
                        "flex cursor-pointer flex-col items-start border p-2.5 text-left transition-colors",
                        draft.presetId === preset.id
                          ? "border-burgundy bg-white ring-1 ring-burgundy"
                          : "border-gold/30 bg-white hover:border-burgundy"
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: preset.colors.primary }}
                        />
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: preset.colors.accent }}
                        />
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: preset.colors.background }}
                        />
                      </div>
                      <span className="mt-1.5 text-[11px] font-medium text-charcoal">
                        {preset.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Business Identity */}
              <div className="space-y-3 border-t border-gold/20 pt-4">
                <div>
                  <label
                    htmlFor="custom-brand-name"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-charcoal"
                  >
                    Business Name
                  </label>
                  <input
                    id="custom-brand-name"
                    type="text"
                    value={draft.businessName ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, businessName: e.target.value }))
                    }
                    className="mt-1 h-10 w-full border border-charcoal/20 bg-white px-3 text-sm focus:border-burgundy focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="custom-brand-tagline"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-charcoal"
                  >
                    Tagline
                  </label>
                  <input
                    id="custom-brand-tagline"
                    type="text"
                    value={draft.tagline ?? ""}
                    onChange={(e) => setDraft((prev) => ({ ...prev, tagline: e.target.value }))}
                    className="mt-1 h-10 w-full border border-charcoal/20 bg-white px-3 text-sm focus:border-burgundy focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="custom-brand-logo-upload"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-charcoal"
                  >
                    Brand Logo (Optional Upload / Preview)
                  </label>
                  <div className="mt-1.5 flex items-center gap-3">
                    <label
                      htmlFor="custom-brand-logo-upload"
                      className="inline-flex cursor-pointer items-center gap-2 border border-charcoal/25 bg-white px-3.5 py-2 text-xs font-medium text-charcoal hover:border-burgundy"
                    >
                      <Upload className="h-3.5 w-3.5 text-burgundy" aria-hidden="true" />
                      <span>Upload Logo</span>
                      <input
                        id="custom-brand-logo-upload"
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="sr-only"
                      />
                    </label>
                    {draft.logoUrl ? (
                      <button
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, logoUrl: "" }))}
                        className="cursor-pointer text-[11px] text-burgundy underline"
                      >
                        Remove Logo
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Color Pickers */}
              <div className="grid grid-cols-2 gap-3 border-t border-gold/20 pt-4">
                <div>
                  <label htmlFor="color-primary" className="block text-[10px] font-semibold uppercase tracking-wider text-charcoal">
                    Primary Colour
                  </label>
                  <div className="mt-1 flex items-center gap-2 border border-charcoal/20 bg-white p-1.5">
                    <input
                      id="color-primary"
                      type="color"
                      value={draft.primaryColor ?? "#651C32"}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          presetId: undefined,
                          primaryColor: e.target.value,
                        }))
                      }
                      className="h-7 w-9 cursor-pointer border-0 bg-transparent"
                    />
                    <span className="text-xs text-muted-text">{draft.primaryColor}</span>
                  </div>
                </div>

                <div>
                  <label htmlFor="color-secondary" className="block text-[10px] font-semibold uppercase tracking-wider text-charcoal">
                    Secondary Colour
                  </label>
                  <div className="mt-1 flex items-center gap-2 border border-charcoal/20 bg-white p-1.5">
                    <input
                      id="color-secondary"
                      type="color"
                      value={draft.secondaryColor ?? "#EAC9CE"}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          presetId: undefined,
                          secondaryColor: e.target.value,
                        }))
                      }
                      className="h-7 w-9 cursor-pointer border-0 bg-transparent"
                    />
                    <span className="text-xs text-muted-text">{draft.secondaryColor}</span>
                  </div>
                </div>

                <div>
                  <label htmlFor="color-accent" className="block text-[10px] font-semibold uppercase tracking-wider text-charcoal">
                    Accent Colour
                  </label>
                  <div className="mt-1 flex items-center gap-2 border border-charcoal/20 bg-white p-1.5">
                    <input
                      id="color-accent"
                      type="color"
                      value={draft.accentColor ?? "#C5A46D"}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          presetId: undefined,
                          accentColor: e.target.value,
                        }))
                      }
                      className="h-7 w-9 cursor-pointer border-0 bg-transparent"
                    />
                    <span className="text-xs text-muted-text">{draft.accentColor}</span>
                  </div>
                </div>

                <div>
                  <label htmlFor="color-bg" className="block text-[10px] font-semibold uppercase tracking-wider text-charcoal">
                    Background
                  </label>
                  <div className="mt-1 flex items-center gap-2 border border-charcoal/20 bg-white p-1.5">
                    <input
                      id="color-bg"
                      type="color"
                      value={draft.backgroundColor ?? "#F9F5EF"}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          presetId: undefined,
                          backgroundColor: e.target.value,
                        }))
                      }
                      className="h-7 w-9 cursor-pointer border-0 bg-transparent"
                    />
                    <span className="text-xs text-muted-text">{draft.backgroundColor}</span>
                  </div>
                </div>
              </div>

              {/* Contact / Social */}
              <div className="space-y-3 border-t border-gold/20 pt-4">
                <div>
                  <label
                    htmlFor="custom-whatsapp"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-charcoal"
                  >
                    Demo Store WhatsApp Number
                  </label>
                  <input
                    id="custom-whatsapp"
                    type="text"
                    value={draft.whatsappNumber ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, whatsappNumber: e.target.value }))
                    }
                    className="mt-1 h-10 w-full border border-charcoal/20 bg-white px-3 text-sm focus:border-burgundy focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="custom-instagram"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-charcoal"
                  >
                    Instagram URL
                  </label>
                  <input
                    id="custom-instagram"
                    type="url"
                    value={draft.instagramUrl ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, instagramUrl: e.target.value }))
                    }
                    className="mt-1 h-10 w-full border border-charcoal/20 bg-white px-3 text-sm focus:border-burgundy focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 border-t border-gold/20 pt-4">
                <button
                  type="submit"
                  data-testid="brand-apply-btn"
                  className="flex-1 cursor-pointer bg-burgundy py-3 text-xs font-semibold uppercase tracking-[0.16em] text-ivory transition-colors hover:bg-deep-burgundy"
                >
                  Apply Changes
                </button>
                <button
                  type="button"
                  data-testid="brand-reset-btn"
                  onClick={() => {
                    resetDemoBrandCustomization();
                    setIsCustomizerOpen(false);
                  }}
                  className="cursor-pointer border border-charcoal/25 bg-white px-4 py-3 text-xs font-medium uppercase tracking-[0.14em] text-charcoal hover:border-burgundy hover:text-burgundy"
                >
                  Reset Branding
                </button>
              </div>
              <p className="text-[11px] text-muted-text">
                Changes are stored only in your browser for this presentation and do not modify production files.
              </p>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
