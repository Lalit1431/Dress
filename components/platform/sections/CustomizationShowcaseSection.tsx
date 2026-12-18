"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, RotateCcw } from "lucide-react";
import { applyBrandCustomization, THEME_PRESETS } from "@/config/brand.config";
import { designerDressesBrand } from "@/clients/designer-dresses/brand.config";
import { usePlatformAppearance } from "../PlatformThemeProvider";

export function CustomizationShowcaseSection() {
  const { t } = usePlatformAppearance();
  const [businessName, setBusinessName] = useState("Aaradhya Silk & Bridal");
  const [tagline, setTagline] = useState("Curated Handloom Sarees & Bridal Couture");
  const [presetId, setPresetId] = useState<string>("burgundy-gold");
  const [storeLanguage, setStoreLanguage] = useState("English + मराठी");
  const [whatsappNumber, setWhatsappNumber] = useState("+91 98XXX XXXXX");

  const activePreset = useMemo(
    () => THEME_PRESETS.find((p) => p.id === presetId) ?? THEME_PRESETS[0],
    [presetId]
  );

  const previewBrand = useMemo(
    () =>
      applyBrandCustomization(designerDressesBrand, {
        businessName: businessName.trim() || "Your Brand Name",
        tagline: tagline.trim() || designerDressesBrand.tagline,
        primaryColor: activePreset.colors.primary,
        secondaryColor: activePreset.colors.secondary,
        accentColor: activePreset.colors.accent,
        backgroundColor: activePreset.colors.background,
        whatsappNumber,
      }),
    [businessName, tagline, activePreset, whatsappNumber]
  );

  const handleReset = () => {
    setBusinessName("Aaradhya Silk & Bridal");
    setTagline("Curated Handloom Sarees & Bridal Couture");
    setPresetId("burgundy-gold");
    setStoreLanguage("English + मराठी");
    setWhatsappNumber("+91 98XXX XXXXX");
  };

  return (
    <section
      data-scroll-reveal
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] py-20 lg:py-24"
    >
      <div className="platform-container grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-5">
          <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase xl:text-[13px]">
            {t.customization.eyebrow}
          </span>
          <h2 className="platform-section-h2 text-balance text-[var(--platform-text)]">
            {t.customization.title}
          </h2>
          <p className="platform-body-lg text-[var(--platform-text-secondary)]">
            {t.customization.description}
          </p>

          <div className="flex flex-col gap-4 rounded-[14px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-5 shadow-xs">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-[var(--platform-text)]">
                {t.customization.businessNameLabel}
              </span>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-2 text-[14px] text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-[var(--platform-text)]">
                {t.customization.taglineLabel}
              </span>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-2 text-[14px] text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <span className="mb-1.5 block text-[12px] font-semibold text-[var(--platform-text)]">
                  {t.customization.accentLabel}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {THEME_PRESETS.slice(0, 4).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setPresetId(preset.id)}
                      aria-label={preset.name}
                      aria-pressed={presetId === preset.id}
                      style={{ backgroundColor: preset.colors.primary }}
                      className={`h-7 w-7 cursor-pointer rounded-full border-2 transition-transform ${
                        presetId === preset.id
                          ? "scale-110 border-[var(--platform-accent)]"
                          : "border-[var(--platform-border)]"
                      }`}
                    />
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-[var(--platform-text)]">
                  {t.customization.languageLabel}
                </span>
                <select
                  value={storeLanguage}
                  onChange={(e) => setStoreLanguage(e.target.value)}
                  className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-2 text-[13px] text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
                >
                  <option>English + मराठी</option>
                  <option>English Only</option>
                  <option>मराठी Only</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-[var(--platform-text)]">
                {t.customization.whatsappLabel}
              </span>
              <input
                type="tel"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-2 text-[13px] text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
              />
            </label>

            <p className="text-[11px] text-[var(--platform-text-muted)]">
              {t.customization.isolationNote}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href="/contact"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-[8px] bg-[var(--platform-accent)] px-4 py-2.5 text-[13px] font-semibold text-[var(--platform-on-accent)] transition-colors hover:bg-[var(--platform-accent-hover)]"
              >
                <span>{t.customization.ctaBtn}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--platform-text)] hover:bg-[var(--platform-surface-subtle)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.customization.resetBtn}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Isolated Live Brand Preview Frame */}
        <div className="lg:col-span-7">
          <div
            style={{
              backgroundColor: previewBrand.colors.background,
              color: "#242124",
            }}
            className="overflow-hidden rounded-[16px] border border-[var(--platform-border)] p-5 shadow-[var(--platform-shadow)] transition-colors duration-200"
          >
            <div
              style={{ borderColor: previewBrand.colors.accent }}
              className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-3.5"
            >
              <div className="flex items-center gap-2.5">
                <span
                  style={{ backgroundColor: previewBrand.colors.primary, color: "#FFFFFF" }}
                  className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[14px] font-bold"
                >
                  {(previewBrand.businessName[0] || "B").toUpperCase()}
                </span>
                <div>
                  <p className="font-display text-[16px] font-semibold">
                    {previewBrand.businessName}
                  </p>
                  <p className="text-[11px] opacity-75">{previewBrand.tagline}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  style={{
                    borderColor: previewBrand.colors.primary,
                    color: previewBrand.colors.primary,
                  }}
                  className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                >
                  {storeLanguage}
                </span>
                <span
                  style={{ backgroundColor: previewBrand.colors.accent, color: "#1B191B" }}
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                >
                  {previewBrand.contact.whatsappNumber}
                </span>
              </div>
            </div>

            <div className="relative aspect-video w-full overflow-hidden rounded-[10px]">
              <Image
                src="/images/hero/hero-1-main.jpg"
                alt="Customized storefront preview"
                fill
                sizes="(max-width: 1024px) 92vw, 680px"
                className="object-cover"
              />
              <div
                style={{
                  background: `linear-gradient(90deg, ${previewBrand.colors.secondary}dd 0%, ${previewBrand.colors.primary}88 55%, transparent 100%)`,
                }}
                className="absolute inset-0 flex flex-col justify-center p-6 text-white sm:p-8"
              >
                <span
                  style={{ color: previewBrand.colors.accent }}
                  className="text-[11px] font-semibold tracking-[0.22em] uppercase"
                >
                  {activePreset.name}
                </span>
                <p className="mt-2 max-w-sm font-display text-2xl font-normal sm:text-3xl">
                  {previewBrand.businessName}
                </p>
                <p className="mt-1.5 max-w-sm text-xs opacity-90 sm:text-sm">
                  {previewBrand.tagline}
                </p>
                <span
                  style={{ backgroundColor: previewBrand.colors.accent, color: "#1A1718" }}
                  className="mt-4 inline-flex self-start rounded px-4 py-2 text-xs font-semibold"
                >
                  Explore Collection
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
