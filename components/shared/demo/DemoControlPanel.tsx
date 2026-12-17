"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  ChevronUp,
  EyeOff,
  LayoutDashboard,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useBrand, usePackage } from "@/components/shared/providers/PlatformProvider";
import { PACKAGES_CONFIG, PACKAGE_ORDER } from "@/config/packages.config";
import { THEME_PRESETS } from "@/config/brand.config";
import { cn } from "@/lib/utils";
import type { BrandCustomizationOverride } from "@/types/platform";

export function DemoControlPanel() {
  const {
    isDemoMode,
    packageType,
    packageInfo,
    demoTemplate,
    setDemoTemplate,
    demoJewelleryStyle,
    setDemoJewelleryStyle,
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
  const [isHidden, setIsHidden] = useState(false);
  const [isEmbedded, setIsEmbedded] = useState(false);
  const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
  const [isMobileExpanded, setIsMobileExpanded] = useState(false);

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
      presetId: brandCustomization?.presetId,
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

  if (!isDemoMode || isEmbedded) {
    return null;
  }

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
    setIsCustomizerOpen(false);
  };

  if (isHidden) {
    return (
      <button
        type="button"
        onClick={() => setIsHidden(false)}
        aria-label="Show Demo Control Panel"
        data-testid="demo-panel-restore"
        className="fixed bottom-20 left-3 z-40 inline-flex cursor-pointer items-center gap-2 rounded-full border border-gold/60 bg-charcoal px-3.5 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-ivory shadow-lg transition-transform hover:scale-105 lg:bottom-5 lg:left-5"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-gold-light" aria-hidden="true" />
        <span>Demo ({packageInfo.name})</span>
        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    );
  }

  return (
    <>
      {/* Floating Demo Control Bar */}
      <aside
        aria-label="Live Demo Control Panel"
        data-testid="demo-control-panel"
        className="fixed bottom-20 left-3 right-3 z-40 mx-auto max-w-5xl rounded-2xl border border-gold/45 bg-charcoal/95 px-3 py-2.5 text-ivory shadow-[0_20px_50px_-15px_rgba(0,0,0,0.55)] backdrop-blur-md lg:bottom-5 lg:left-5 lg:right-auto lg:mx-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Demo Mode Badge + Active Pricing */}
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/20 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-gold-light ring-1 ring-gold/40">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              <span>Demo Mode</span>
            </span>

            <div className="hidden text-[11px] sm:block" data-testid="demo-active-pricing">
              <span className="font-semibold text-ivory">{packageInfo.pricing.oneTimeLabel}</span>
              <span className="mx-1.5 text-ivory/40">·</span>
              <span className="text-gold-light">{packageInfo.pricing.monthlyLabel}</span>
            </div>

            <button
              type="button"
              onClick={() => setIsMobileExpanded((p) => !p)}
              className="ml-1 inline-flex cursor-pointer items-center gap-1 rounded-full border border-ivory/20 px-2.5 py-1 text-[10px] uppercase tracking-wider text-ivory/90 sm:hidden"
            >
              <span>{packageInfo.name}</span>
              <ChevronUp
                className={cn("h-3 w-3 transition-transform", isMobileExpanded && "rotate-180")}
              />
            </button>
          </div>

          {/* Segmented Template Switcher (Fashion / Jewellery) */}
          <div
            role="group"
            aria-label="Select demo website template"
            className="flex items-center rounded-full border border-ivory/15 bg-black/35 p-0.5"
          >
            <button
              type="button"
              aria-pressed={demoTemplate === "fashion"}
              data-testid="demo-template-fashion"
              onClick={() => setDemoTemplate("fashion")}
              className={cn(
                "cursor-pointer rounded-full px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] transition-all",
                demoTemplate === "fashion"
                  ? "bg-ivory text-charcoal shadow-xs"
                  : "text-ivory/80 hover:text-ivory"
              )}
            >
              Fashion
            </button>
            <button
              type="button"
              aria-pressed={demoTemplate === "jewellery"}
              data-testid="demo-template-jewellery"
              onClick={() => setDemoTemplate("jewellery")}
              className={cn(
                "cursor-pointer rounded-full px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] transition-all",
                demoTemplate === "jewellery"
                  ? "bg-ivory text-charcoal shadow-xs"
                  : "text-ivory/80 hover:text-ivory"
              )}
            >
              Jewellery
            </button>
          </div>

          {demoTemplate === "jewellery" ? (
            <select
              aria-label="Jewellery showcase style focus"
              data-testid="demo-jewellery-style"
              value={demoJewelleryStyle}
              onChange={(e) =>
                setDemoJewelleryStyle(e.target.value as "both" | "luxury" | "fashion")
              }
              className="cursor-pointer rounded-full border border-gold/40 bg-black/45 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.1em] text-gold-light focus:outline-none"
            >
              <option value="both">Luxury + Fashion</option>
              <option value="luxury">Luxury Only</option>
              <option value="fashion">Fashion Only</option>
            </select>
          ) : null}

          {/* Segmented Package Switcher */}
          <div
            role="group"
            aria-label="Select demo package"
            className="flex items-center rounded-full border border-ivory/15 bg-black/35 p-0.5"
          >
            {PACKAGE_ORDER.map((pkgId) => {
              const def = PACKAGES_CONFIG[pkgId];
              const isActive = packageType === pkgId;
              return (
                <button
                  key={pkgId}
                  type="button"
                  aria-pressed={isActive}
                  data-testid={`demo-switch-${pkgId}`}
                  onClick={() => setDemoPackage(pkgId)}
                  className={cn(
                    "cursor-pointer rounded-full px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] transition-all sm:px-3.5",
                    isActive
                      ? "bg-gold text-charcoal shadow-xs"
                      : "text-ivory/80 hover:text-ivory"
                  )}
                >
                  {def.name}
                </button>
              );
            })}
          </div>

          {/* Action Buttons */}
          <div
            className={cn(
              "w-full flex-wrap items-center gap-1.5 border-t border-ivory/10 pt-2 sm:flex sm:w-auto sm:border-t-0 sm:pt-0",
              isMobileExpanded ? "flex" : "hidden sm:flex"
            )}
          >
            <Link
              href="/templates"
              className="inline-flex items-center gap-1 rounded-full border border-ivory/25 px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-ivory transition-colors hover:border-gold hover:text-gold-light"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              <span>Platform</span>
            </Link>
            {packageType === "advanced" ? (
              <Link
                href="/demo/admin"
                data-testid="demo-open-admin"
                className="inline-flex items-center gap-1.5 rounded-full bg-burgundy px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ivory ring-1 ring-gold/40 transition-colors hover:bg-deep-burgundy"
              >
                <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Admin Preview</span>
              </Link>
            ) : null}

            <Link
              href="/demo/pricing"
              data-testid="demo-compare-packages"
              className="inline-flex items-center rounded-full border border-ivory/25 px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-ivory transition-colors hover:border-gold hover:text-gold-light"
            >
              Compare Packages
            </Link>

            <button
              type="button"
              data-testid="demo-customize-brand"
              onClick={openCustomizer}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.12em] transition-colors",
                brandCustomization
                  ? "border-gold bg-gold/20 text-gold-light"
                  : "border-ivory/25 text-ivory hover:border-gold hover:text-gold-light"
              )}
            >
              <Palette className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Customize Brand</span>
            </button>

            <button
              type="button"
              data-testid="demo-reset"
              onClick={resetDemo}
              title="Reset Demo Package & Branding"
              aria-label="Reset Demo"
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-ivory/20 px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-ivory/80 transition-colors hover:border-gold hover:text-ivory"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span className="hidden md:inline">Reset</span>
            </button>

            <button
              type="button"
              data-testid="demo-hide-panel"
              onClick={() => setIsHidden(true)}
              title="Hide Demo Panel"
              aria-label="Hide Demo Panel"
              className="inline-flex cursor-pointer items-center justify-center rounded-full border border-ivory/20 p-1.5 text-ivory/75 transition-colors hover:border-gold hover:text-ivory"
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
                  {THEME_PRESETS.map((preset) => (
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
