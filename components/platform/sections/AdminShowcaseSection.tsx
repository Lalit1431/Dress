"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  FolderKanban,
  LayoutDashboard,
  Package,
  Palette,
  ShoppingBag,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { usePlatformAppearance } from "../PlatformThemeProvider";

type PreviewTab = "overview" | "products" | "appearance";

const SAMPLE_PRODUCTS = [
  {
    name: "Royal Bridal Nath",
    nameMr: "शाही वधू नथ",
    category: "Nath",
    categoryMr: "नथ",
    status: "Published",
    statusMr: "लाइव्ह",
    stock: "In Stock",
    stockMr: "उपलब्ध",
  },
  {
    name: "Silk Festive Lehenga",
    nameMr: "सिल्क फेस्टिव्ह लेहेंगा",
    category: "Bridal",
    categoryMr: "ब्रायडल",
    status: "Published",
    statusMr: "लाइव्ह",
    stock: "Low Stock",
    stockMr: "मर्यादित",
  },
  {
    name: "Kolhapuri Saaj Set",
    nameMr: "कोल्हापुरी साज सेट",
    category: "Heritage",
    categoryMr: "पारंपरिक",
    status: "Published",
    statusMr: "लाइव्ह",
    stock: "In Stock",
    stockMr: "उपलब्ध",
  },
] as const;

export function AdminShowcaseSection() {
  const { lang, t } = usePlatformAppearance();
  const [activeTab, setActiveTab] = useState<PreviewTab>("overview");
  const isMr = lang === "mr";

  const sidebarItems: Array<{
    id: PreviewTab;
    label: string;
    Icon: typeof LayoutDashboard;
  }> = [
    { id: "overview", label: isMr ? "आढावा" : "Overview", Icon: LayoutDashboard },
    { id: "products", label: isMr ? "उत्पादने" : "Products", Icon: Package },
    { id: "appearance", label: isMr ? "थीम व रंग" : "Appearance", Icon: Palette },
  ];

  return (
    <section
      data-scroll-reveal
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg)] py-20 lg:py-28"
    >
      <div className="platform-container grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        {/* Left Copy Column */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase sm:text-[13px]">
            {t.adminShowcase.eyebrow}
          </span>
          <h2 className="platform-section-h2 text-balance text-[var(--platform-text)]">
            {t.adminShowcase.title}
          </h2>
          <p className="platform-body-lg text-[var(--platform-text-secondary)]">
            {t.adminShowcase.description}
          </p>

          <ul className="grid grid-cols-1 gap-3 text-[15px] text-[var(--platform-text)] sm:grid-cols-2 lg:text-[16px]">
            {t.adminShowcase.modules.map((mod) => (
              <li key={mod} className="flex items-center gap-2.5">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-[var(--platform-accent)]"
                  aria-hidden="true"
                />
                <span>{mod}</span>
              </li>
            ))}
          </ul>

          <div className="pt-2">
            <Link
              href="/demo/admin"
              className="platform-cta-btn rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-6 text-[var(--platform-text)] transition-colors hover:border-[var(--platform-accent)] hover:bg-[var(--platform-surface-subtle)]"
            >
              <span>{t.adminShowcase.previewCta}</span>
              <ArrowRight
                className="h-4 w-4 text-[var(--platform-accent)]"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>

        {/* Right Realistic Store Admin Dashboard Preview */}
        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-[18px] border border-[var(--platform-border)] bg-[var(--platform-card)] shadow-[var(--platform-shadow)]">
            {/* Workspace Browser Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-4 py-3 sm:px-5">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                </div>
                <span className="text-[13px] font-semibold text-[var(--platform-text)]">
                  {t.adminShowcase.workspaceLabel}
                </span>
              </div>
              <span className="rounded-full bg-[var(--platform-accent-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--platform-accent-text)]">
                {t.adminShowcase.badge}
              </span>
            </div>

            {/* Dashboard Shell: Navy Sidebar + Main Content */}
            <div className="grid grid-cols-1 sm:grid-cols-12">
              {/* Navy Sidebar */}
              <aside className="flex flex-row gap-1.5 overflow-x-auto border-b border-slate-800 bg-[#0F172A] p-3 text-slate-200 sm:col-span-4 sm:flex-col sm:justify-between sm:border-r sm:border-b-0 sm:p-4">
                <div className="flex flex-row gap-1.5 sm:flex-col">
                  <div className="mb-2 hidden items-center gap-2 px-2.5 py-1.5 sm:flex">
                    <span className="flex h-6 w-6 items-center justify-center rounded-[6px] bg-[#F97316] text-[11px] font-bold text-white">
                      S
                    </span>
                    <span className="truncate text-[13px] font-semibold text-white">
                      {isMr ? "सॅम्पल स्टोअर" : "Sample Store"}
                    </span>
                  </div>

                  {sidebarItems.map((item) => {
                    const Icon = item.Icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={cn(
                          "flex shrink-0 cursor-pointer items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-[12px] font-medium transition-colors",
                          active
                            ? "bg-[#F97316] text-white"
                            : "text-slate-300 hover:bg-[#1E293B] hover:text-white"
                        )}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}

                  <div className="hidden flex-col gap-1 pt-1 opacity-70 sm:flex">
                    <div className="flex items-center gap-2.5 rounded-[8px] px-3 py-1.5 text-[12px] text-slate-400">
                      <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isMr ? "श्रेणी" : "Categories"}</span>
                    </div>
                    <div className="flex items-center gap-2.5 rounded-[8px] px-3 py-1.5 text-[12px] text-slate-400">
                      <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isMr ? "ऑर्डर्स" : "Orders"}</span>
                    </div>
                    <div className="flex items-center gap-2.5 rounded-[8px] px-3 py-1.5 text-[12px] text-slate-400">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isMr ? "स्टाफ" : "Staff"}</span>
                    </div>
                  </div>
                </div>

                <div className="hidden rounded-[10px] border border-slate-800 bg-[#1E293B]/70 p-2.5 text-[11px] text-slate-300 sm:block">
                  <p className="font-semibold text-white">
                    {isMr ? "स्टोअर स्थिती: लाइव्ह" : "Store Status: Live"}
                  </p>
                  <p className="mt-0.5 text-slate-400">
                    {isMr ? "नमुना डॅशबोर्ड प्रिव्ह्यू" : "Sample dashboard preview"}
                  </p>
                </div>
              </aside>

              {/* Main Workspace Panel */}
              <div className="flex flex-col gap-4 bg-[var(--platform-bg)] p-4 sm:col-span-8 sm:p-5">
                {/* KPI Strip */}
                <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                  <div className="rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-3">
                    <p className="text-[11px] font-medium text-[var(--platform-text-muted)]">
                      {isMr ? "एकूण उत्पादने" : "Products"}
                    </p>
                    <p className="mt-1 font-[family-name:var(--font-platform-display)] text-[18px] font-bold text-[var(--platform-text)] sm:text-[20px]">
                      48
                    </p>
                  </div>
                  <div className="rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-3">
                    <p className="text-[11px] font-medium text-[var(--platform-text-muted)]">
                      {isMr ? "चौकशी" : "Enquiries"}
                    </p>
                    <p className="mt-1 font-[family-name:var(--font-platform-display)] text-[18px] font-bold text-[var(--platform-accent-text)] sm:text-[20px]">
                      126
                    </p>
                  </div>
                  <div className="rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-3">
                    <p className="text-[11px] font-medium text-[var(--platform-text-muted)]">
                      {isMr ? "श्रेणी" : "Collections"}
                    </p>
                    <p className="mt-1 font-[family-name:var(--font-platform-display)] text-[18px] font-bold text-[var(--platform-text)] sm:text-[20px]">
                      09
                    </p>
                  </div>
                </div>

                {/* Tab-Specific Realistic Content */}
                {activeTab === "appearance" ? (
                  <div className="flex flex-col gap-3 rounded-[12px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-[13px] font-semibold text-[var(--platform-text)]">
                        {isMr ? "ब्रँड रंग आणि लोगो" : "Brand Colours & Logo"}
                      </p>
                      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        {isMr ? "जतन केलेले" : "Saved"}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="flex items-center gap-2 rounded-[8px] border border-[var(--platform-border)] p-2">
                        <span className="h-5 w-5 rounded-full bg-[#541522]" />
                        <span className="text-[11px] font-medium text-[var(--platform-text-secondary)]">
                          {isMr ? "मुख्य रंग" : "Primary"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 rounded-[8px] border border-[var(--platform-border)] p-2">
                        <span className="h-5 w-5 rounded-full bg-[#C5A059]" />
                        <span className="text-[11px] font-medium text-[var(--platform-text-secondary)]">
                          {isMr ? "अ‍ॅक्सेंट" : "Accent"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 rounded-[8px] border border-[var(--platform-border)] p-2">
                        <span className="h-5 w-5 rounded-full border border-slate-300 bg-[#FFF8EC]" />
                        <span className="text-[11px] font-medium text-[var(--platform-text-secondary)]">
                          {isMr ? "पार्श्वभूमी" : "Canvas"}
                        </span>
                      </div>
                    </div>
                    <p className="text-[12px] text-[var(--platform-text-secondary)]">
                      {isMr
                        ? "स्टोअर लोगो, बॅनर फोटो आणि इंग्रजी/मराठी मजकूर एका क्लिकवर अपडेट करा."
                        : "Update store logo, homepage banners, and English/Marathi labels in one place."}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-[12px] border border-[var(--platform-border)] bg-[var(--platform-card)]">
                    <div className="flex items-center justify-between border-b border-[var(--platform-border)] px-3.5 py-2.5">
                      <span className="text-[12px] font-semibold text-[var(--platform-text)]">
                        {activeTab === "products"
                          ? isMr
                            ? "कॅटलॉग यादी (नमुना)"
                            : "Catalogue Items (Sample)"
                          : isMr
                            ? "अलीकडील उत्पादने (नमुना)"
                            : "Recent Catalogue Updates (Sample)"}
                      </span>
                      <span className="rounded-md bg-[var(--platform-accent)] px-2 py-0.5 text-[11px] font-semibold text-[var(--platform-on-accent)]">
                        {isMr ? "+ नवीन जोडा" : "+ Add Item"}
                      </span>
                    </div>
                    <div className="divide-y divide-[var(--platform-border)]">
                      {SAMPLE_PRODUCTS.map((item) => (
                        <div
                          key={item.name}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-[12px]"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[var(--platform-text)]">
                              {isMr ? item.nameMr : item.name}
                            </p>
                            <p className="text-[11px] text-[var(--platform-text-muted)]">
                              {isMr ? item.categoryMr : item.category}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                              {isMr ? item.statusMr : item.status}
                            </span>
                            <span className="hidden rounded-full border border-[var(--platform-border)] px-2 py-0.5 text-[10px] font-medium text-[var(--platform-text-secondary)] sm:inline-block">
                              {isMr ? item.stockMr : item.stock}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
