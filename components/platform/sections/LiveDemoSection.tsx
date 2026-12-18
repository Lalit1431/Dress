"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, Monitor, RotateCcw, Smartphone, Tablet } from "lucide-react";
import { THEME_PRESETS } from "@/config/brand.config";
import { PACKAGES_CONFIG, PACKAGE_ORDER } from "@/config/packages.config";
import { PLATFORM_TEMPLATE_SHOWCASE } from "@/config/platform-marketing.config";
import { cn } from "@/lib/utils";
import type { PackageType } from "@/types/platform";
import { usePlatformAppearance } from "../PlatformThemeProvider";

type ViewportDevice = "desktop" | "tablet" | "mobile";

const LIVE_TEMPLATES = PLATFORM_TEMPLATE_SHOWCASE.filter(
  (t) => t.status === "available" && t.demoPath
);

export function LiveDemoSection() {
  const { lang, t } = usePlatformAppearance();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [device, setDevice] = useState<ViewportDevice>("desktop");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    LIVE_TEMPLATES[0]?.id ?? "designer-dresses"
  );
  const [selectedThemeId, setSelectedThemeId] = useState<string>(
    LIVE_TEMPLATES[0]?.defaultThemePresetId ?? "burgundy-gold"
  );
  const [selectedPackage, setSelectedPackage] = useState<PackageType>("premium");

  const activeTemplate =
    LIVE_TEMPLATES.find((item) => item.id === selectedTemplateId) ?? LIVE_TEMPLATES[0];

  const embedPath = activeTemplate?.demoPath
    ? `${activeTemplate.demoPath}?embed=1&pkg=${encodeURIComponent(
        selectedPackage
      )}&theme=${encodeURIComponent(selectedThemeId)}`
    : "/demo/designer-dresses?embed=1";

  const fullDemoPath = activeTemplate?.demoPath
    ? `${activeTemplate.demoPath}?pkg=${encodeURIComponent(
        selectedPackage
      )}&theme=${encodeURIComponent(selectedThemeId)}`
    : "/demo/designer-dresses";

  const syncIframeState = (pkg: PackageType, themeId: string, tplId: string) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const tplObj = LIVE_TEMPLATES.find((item) => item.id === tplId);
    win.postMessage(
      {
        type: "ddo-demo-sync",
        packageType: pkg,
        themeId,
        demoTemplate: tplObj?.demoTemplateParam ?? "fashion",
      },
      window.location.origin
    );
  };

  useEffect(() => {
    syncIframeState(selectedPackage, selectedThemeId, selectedTemplateId);
  }, [selectedPackage, selectedThemeId, selectedTemplateId]);

  const handleResetDemo = () => {
    const defTpl = LIVE_TEMPLATES[0];
    setDevice("desktop");
    setSelectedTemplateId(defTpl?.id ?? "designer-dresses");
    setSelectedThemeId(defTpl?.defaultThemePresetId ?? "burgundy-gold");
    setSelectedPackage("premium");
  };

  return (
    <section
      id="live-demo"
      data-scroll-reveal
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] py-20 lg:py-24"
    >
      <div className="platform-container flex flex-col gap-10">
        <header className="mx-auto flex max-w-3xl flex-col gap-3 text-center">
          <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase xl:text-[13px]">
            {t.liveDemo.eyebrow}
          </span>
          <h2 className="platform-section-h2 text-balance text-[var(--platform-text)]">
            {t.liveDemo.title}
          </h2>
          <p className="platform-body-lg text-[var(--platform-text-secondary)]">
            {t.liveDemo.description}
          </p>
        </header>

        {/* Interactive Embedded Storefront Browser Frame */}
        <div className="overflow-hidden rounded-[16px] border border-[var(--platform-border)] bg-[var(--platform-card)] shadow-[var(--platform-shadow)]">
          {/* Control Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--platform-border)] bg-[var(--platform-bg)] p-3.5 sm:px-5">
            {/* Viewport Switcher */}
            <div
              role="group"
              aria-label="Preview device viewport"
              className="inline-flex items-center gap-1 rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-1"
            >
              {[
                { id: "desktop" as const, label: t.liveDemo.desktop, Icon: Monitor },
                { id: "tablet" as const, label: t.liveDemo.tablet, Icon: Tablet },
                { id: "mobile" as const, label: t.liveDemo.mobile, Icon: Smartphone },
              ].map((item) => {
                const active = device === item.id;
                const Icon = item.Icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDevice(item.id)}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[12px] font-semibold transition-colors",
                      active
                        ? "bg-[var(--platform-accent)] text-[var(--platform-on-accent)]"
                        : "text-[var(--platform-text-secondary)] hover:text-[var(--platform-text)]"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Template / Theme / Package Selectors */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label={t.liveDemo.templateLabel}
                value={selectedTemplateId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedTemplateId(nextId);
                  const matched = LIVE_TEMPLATES.find((tpl) => tpl.id === nextId);
                  if (matched?.defaultThemePresetId) {
                    setSelectedThemeId(matched.defaultThemePresetId);
                  }
                }}
                className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
              >
                {LIVE_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {lang === "mr" ? tpl.nameMr : tpl.name}
                  </option>
                ))}
              </select>

              <select
                aria-label={t.liveDemo.themeLabel}
                value={selectedThemeId}
                onChange={(e) => setSelectedThemeId(e.target.value)}
                className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
              >
                {THEME_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>

              <select
                aria-label={t.liveDemo.packageLabel}
                value={selectedPackage}
                onChange={(e) => setSelectedPackage(e.target.value as PackageType)}
                className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
              >
                {PACKAGE_ORDER.map((pkgId) => (
                  <option key={pkgId} value={pkgId}>
                    {PACKAGES_CONFIG[pkgId].name} ({PACKAGES_CONFIG[pkgId].pricing.oneTimeLabel})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--platform-text)] transition-colors hover:bg-[var(--platform-surface-subtle)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.liveDemo.resetDemo}</span>
              </button>
              <Link
                href={fullDemoPath}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--platform-accent)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--platform-on-accent)] transition-colors hover:bg-[var(--platform-accent-hover)]"
              >
                <span>{t.liveDemo.openFullDemo}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Isolated Live Iframe Viewport */}
          <div className="platform-grid-bg flex justify-center p-4 sm:p-6 lg:p-8">
            <div
              className={cn(
                "w-full overflow-hidden rounded-[12px] border border-[var(--platform-border)] bg-white shadow-xl transition-all duration-300",
                device === "desktop" && "max-w-full",
                device === "tablet" && "max-w-[768px]",
                device === "mobile" && "max-w-[390px]"
              )}
            >
              <iframe
                ref={iframeRef}
                key={activeTemplate?.id}
                src={embedPath}
                title={`Interactive live preview — ${activeTemplate?.name ?? "Storefront"}`}
                onLoad={() => syncIframeState(selectedPackage, selectedThemeId, selectedTemplateId)}
                className="h-[560px] w-full border-0 bg-ivory sm:h-[660px] lg:h-[740px]"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
