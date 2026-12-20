"use client";

import React, { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight,
  Cloud,
  Globe,
  Languages,
  LayoutDashboard,
  Lock,
  MessageCircle,
  Palette,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { usePlatformAppearance } from "../PlatformThemeProvider";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export function FeaturesBentoSection() {
  const { lang, t } = usePlatformAppearance();
  const isMr = lang === "mr";
  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      if (!sectionRef.current) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      gsap.fromTo(
        "[data-bento-card]",
        { opacity: 0, y: 22 },
        {
          opacity: 1,
          y: 0,
          duration: 0.65,
          stagger: 0.07,
          ease: "power2.out",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 82%",
            once: true,
          },
        }
      );
    },
    { scope: sectionRef }
  );

  const cardBase =
    "group flex flex-col justify-between gap-6 overflow-hidden rounded-[20px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-6 shadow-xs transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--platform-accent)]/50 hover:shadow-[var(--platform-shadow)] lg:p-7";

  return (
    <section
      ref={sectionRef}
      id="features"
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg)] pt-20 pb-20 sm:pt-24 lg:pt-28 lg:pb-24"
    >
      <div className="platform-container flex flex-col gap-12 lg:gap-14">
        {/* Centered Header */}
        <header className="mx-auto flex max-w-3xl flex-col items-center gap-3.5 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--platform-accent-soft)] px-3.5 py-1 text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.featuresSection.eyebrow}</span>
          </span>
          <h2 className="platform-section-h2 text-balance text-[var(--platform-text)]">
            {isMr
              ? "ऑनलाइन वाढीसाठी आवश्यक सर्व काही."
              : "Everything You Need to Grow Online."}
          </h2>
          <p className="platform-body-lg text-[var(--platform-text-secondary)]">
            {t.featuresSection.subtitle}
          </p>
        </header>

        {/* 12-Column Asymmetric Bento Grid */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
          {/* 1. Premium Website Designs (7 cols) */}
          <article data-bento-card className={`${cardBase} md:col-span-7`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-[family-name:var(--font-platform-display)] text-[20px] font-bold text-[var(--platform-text)] lg:text-[22px]">
                  {isMr ? "प्रीमियम वेबसाइट डिझाइन्स" : "Premium Website Designs"}
                </h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--platform-text-secondary)]">
                  {isMr
                    ? "फॅशन आणि राजवाडा ज्वेलरीसाठी तयार लक्झरी टेम्पलेट्स."
                    : "Editorial Fashion and Rajwada Jewellery storefronts crafted for instant brand trust."}
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-1 text-[11px] font-semibold text-[var(--platform-text-secondary)]">
                {t.featuresSection.includedBadge}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-[14px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-3">
              <div className="overflow-hidden rounded-[10px] border border-[var(--platform-border)] bg-white">
                <div className="relative aspect-[16/10] w-full">
                  <Image
                    src="/images/platform/designer-dresses-desktop.webp"
                    alt="Designer Dresses template preview"
                    fill
                    sizes="(max-width: 768px) 45vw, 320px"
                    className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
                <p className="truncate px-2.5 py-1.5 text-[11px] font-semibold text-slate-800">
                  {isMr ? "डिझायनर ड्रेसेस" : "Designer Dresses"}
                </p>
              </div>

              <div className="overflow-hidden rounded-[10px] border border-[var(--platform-border)] bg-[#3D0D17]">
                <div className="relative aspect-[16/10] w-full">
                  <Image
                    src="/images/jewellery/hero-luxury-bridal.jpg"
                    alt="Rajwada Jewellery template preview"
                    fill
                    sizes="(max-width: 768px) 45vw, 320px"
                    className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
                <p className="truncate px-2.5 py-1.5 text-[11px] font-semibold text-[#FFF8EC]">
                  Rajwada Jewellery
                </p>
              </div>
            </div>
          </article>

          {/* 2. Responsive Design (5 cols) */}
          <article data-bento-card className={`${cardBase} md:col-span-5`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-[family-name:var(--font-platform-display)] text-[20px] font-bold text-[var(--platform-text)] lg:text-[22px]">
                  {isMr ? "रिस्पॉन्सिव्ह डिझाइन" : "Responsive Design"}
                </h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--platform-text-secondary)]">
                  {isMr
                    ? "डेस्कटॉप, टॅबलेट आणि मोबाईलवर परिपूर्ण मांडणी."
                    : "Pixel-accurate layouts across desktop, tablet, and mobile screens."}
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--platform-accent-soft)] text-[var(--platform-accent-text)]">
                <Smartphone className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>

            {/* CSS Device Mockups */}
            <div
              aria-hidden="true"
              className="flex items-end justify-center gap-3 rounded-[14px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-4 pt-5 pb-0"
            >
              {/* Desktop */}
              <div className="h-28 w-40 rounded-t-[10px] border border-b-0 border-slate-700 bg-[#0F172A] p-2 shadow-sm">
                <div className="flex gap-1 pb-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-500" />
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-500" />
                </div>
                <div className="h-9 rounded-[4px] bg-[#F97316]/25" />
                <div className="mt-1.5 grid grid-cols-3 gap-1">
                  <div className="h-8 rounded-[3px] bg-slate-800" />
                  <div className="h-8 rounded-[3px] bg-slate-800" />
                  <div className="h-8 rounded-[3px] bg-slate-800" />
                </div>
              </div>
              {/* Tablet */}
              <div className="h-24 w-20 rounded-t-[10px] border border-b-0 border-slate-700 bg-[#1E293B] p-1.5 shadow-sm">
                <div className="h-7 rounded-[4px] bg-[#F97316]/30" />
                <div className="mt-1.5 grid grid-cols-2 gap-1">
                  <div className="h-9 rounded-[3px] bg-slate-700" />
                  <div className="h-9 rounded-[3px] bg-slate-700" />
                </div>
              </div>
              {/* Mobile */}
              <div className="h-20 w-12 rounded-t-[10px] border border-b-0 border-[#F97316]/60 bg-[#0F172A] p-1.5 shadow-sm">
                <div className="mx-auto mb-1 h-1 w-4 rounded-full bg-slate-600" />
                <div className="h-6 rounded-[3px] bg-[#F97316]/35" />
                <div className="mt-1 h-6 rounded-[3px] bg-slate-800" />
              </div>
            </div>
          </article>

          {/* 3. Product Catalogue (4 cols) */}
          <article data-bento-card className={`${cardBase} md:col-span-4`}>
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--platform-accent-soft)] text-[var(--platform-accent-text)]">
                <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="rounded-full border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--platform-text-secondary)]">
                {t.featuresSection.includedBadge}
              </span>
            </div>

            <div>
              <h3 className="font-[family-name:var(--font-platform-display)] text-[19px] font-bold text-[var(--platform-text)]">
                {isMr ? "उत्पादन कॅटलॉग" : "Product Catalogue"}
              </h3>
              <p className="mt-1.5 text-[14px] text-[var(--platform-text-secondary)]">
                {isMr
                  ? "श्रेणी फिल्टर्ससह आकर्षक उत्पादन गॅलरी."
                  : "Organized product gallery with category filters and detail pages."}
              </p>
            </div>

            <div
              aria-hidden="true"
              className="rounded-[12px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-3"
            >
              <div className="mb-2.5 flex gap-1.5">
                <span className="rounded-full bg-[var(--platform-accent)] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  {isMr ? "सर्व" : "All"}
                </span>
                <span className="rounded-full border border-[var(--platform-border)] bg-[var(--platform-card)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--platform-text-secondary)]">
                  {isMr ? "ब्रायडल" : "Bridal"}
                </span>
                <span className="rounded-full border border-[var(--platform-border)] bg-[var(--platform-card)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--platform-text-secondary)]">
                  {isMr ? "नथ" : "Nath"}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-1.5"
                  >
                    <div className="aspect-square rounded-[5px] bg-gradient-to-br from-[#541522]/20 to-[#C5A059]/30" />
                    <div className="mt-1.5 h-1.5 w-3/4 rounded-full bg-[var(--platform-border)]" />
                  </div>
                ))}
              </div>
            </div>
          </article>

          {/* 4. WhatsApp Enquiries (4 cols) */}
          <article data-bento-card className={`${cardBase} md:col-span-4`}>
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="rounded-full border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--platform-text-secondary)]">
                {t.featuresSection.includedBadge}
              </span>
            </div>

            <div>
              <h3 className="font-[family-name:var(--font-platform-display)] text-[19px] font-bold text-[var(--platform-text)]">
                {isMr ? "थेट WhatsApp चौकशी" : "WhatsApp Enquiries"}
              </h3>
              <p className="mt-1.5 text-[14px] text-[var(--platform-text-secondary)]">
                {isMr
                  ? "उत्पादनाच्या नावासह थेट WhatsApp वर ग्राहक संपर्क."
                  : "Buyers send pre-filled product enquiries straight to your WhatsApp."}
              </p>
            </div>

            <div
              aria-hidden="true"
              className="flex flex-col gap-2 rounded-[12px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-3 text-[11px]"
            >
              <div className="self-end rounded-[10px] rounded-tr-xs bg-emerald-600 px-3 py-2 text-white shadow-xs transition-transform duration-300 group-hover:-translate-y-0.5">
                {isMr
                  ? "मला Royal Bridal Nath बद्दल माहिती हवी आहे."
                  : "Hi! I'd like details for Royal Bridal Nath."}
              </div>
              <div className="self-start rounded-[10px] rounded-tl-xs border border-[var(--platform-border)] bg-[var(--platform-card)] px-3 py-1.5 text-[var(--platform-text-secondary)]">
                {isMr ? "नक्कीच! तपशील पाठवत आहोत." : "Sure! Sharing details & pricing."}
              </div>
            </div>
          </article>

          {/* 5. English & Marathi (4 cols) */}
          <article data-bento-card className={`${cardBase} md:col-span-4`}>
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--platform-accent-soft)] text-[var(--platform-accent-text)]">
                <Languages className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="rounded-full bg-[var(--platform-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--platform-accent-text)]">
                {t.featuresSection.bilingualBadge}
              </span>
            </div>

            <div>
              <h3 className="font-[family-name:var(--font-platform-display)] text-[19px] font-bold text-[var(--platform-text)]">
                {isMr ? "इंग्रजी आणि मराठी सपोर्ट" : "English & Marathi"}
              </h3>
              <p className="mt-1.5 text-[14px] text-[var(--platform-text-secondary)]">
                {isMr
                  ? "एका क्लिकवर संपूर्ण वेबसाइट इंग्रजी व मराठीत."
                  : "Switch storefronts seamlessly between English and मराठी."}
              </p>
            </div>

            <div
              aria-hidden="true"
              className="flex items-center justify-between gap-2 rounded-[12px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-3"
            >
              <div className="flex flex-col">
                <span className="text-[11px] font-semibold text-[var(--platform-text)]">
                  Rajwada Jewellery
                </span>
                <span className="text-[12px] font-medium text-[var(--platform-accent-text)]">
                  राजवाडा ज्वेलरी
                </span>
              </div>
              <div className="inline-flex rounded-full border border-[var(--platform-border)] bg-[var(--platform-card)] p-0.5 text-[10px] font-semibold">
                <span className="rounded-full bg-[var(--platform-accent)] px-2.5 py-1 text-white">
                  EN
                </span>
                <span className="px-2.5 py-1 text-[var(--platform-text-secondary)]">
                  मराठी
                </span>
              </div>
            </div>
          </article>

          {/* 6. Store Management — Large Navy Feature Card (8 cols) */}
          <article
            data-bento-card
            className="group flex flex-col justify-between gap-6 overflow-hidden rounded-[22px] border border-slate-800 bg-[#0F172A] p-6 text-white shadow-md transition-all duration-300 hover:-translate-y-0.5 hover:border-[#F97316]/60 lg:p-8 md:col-span-8"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-lg">
                <div className="mb-2 inline-flex items-center gap-2 text-[11px] font-semibold tracking-wider text-[#FF9A62] uppercase">
                  <LayoutDashboard className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
                  <span>{isMr ? "स्टोअर मॅनेजमेंट" : "Store Management"}</span>
                </div>
                <h3 className="font-[family-name:var(--font-platform-display)] text-[22px] font-bold text-white lg:text-[24px]">
                  {isMr
                    ? "सहज Store Admin डॅशबोर्ड"
                    : "Unified Store Admin Dashboard"}
                </h3>
                <p className="mt-1.5 text-[14px] text-slate-300">
                  {isMr
                    ? "उत्पादने, फोटो, दर आणि वेबसाइट रंग स्वतः अपडेट करा."
                    : "Manage products, categories, photos, and store appearance from one clean workspace."}
                </p>
              </div>
              <span className="rounded-full bg-[#F97316]/20 px-3 py-1 text-[11px] font-semibold text-[#FF9A62] ring-1 ring-[#F97316]/40">
                {t.featuresSection.packageDependentBadge}
              </span>
            </div>

            <div
              aria-hidden="true"
              className="grid grid-cols-1 gap-3 rounded-[14px] border border-slate-800 bg-[#1E293B]/80 p-4 sm:grid-cols-3"
            >
              <div className="rounded-[10px] border border-slate-700/70 bg-[#0F172A] p-3">
                <p className="text-[11px] text-slate-400">
                  {isMr ? "एकूण उत्पादने" : "Active Products"}
                </p>
                <p className="mt-1 text-[20px] font-bold text-white">48</p>
              </div>
              <div className="rounded-[10px] border border-slate-700/70 bg-[#0F172A] p-3">
                <p className="text-[11px] text-slate-400">
                  {isMr ? "कलेक्शन्स" : "Collections"}
                </p>
                <p className="mt-1 text-[20px] font-bold text-[#FF9A62]">09</p>
              </div>
              <div className="rounded-[10px] border border-slate-700/70 bg-[#0F172A] p-3">
                <p className="text-[11px] text-slate-400">
                  {isMr ? "स्टोअर स्थिती" : "Storefront"}
                </p>
                <p className="mt-1 text-[14px] font-semibold text-emerald-400">
                  {isMr ? "● लाइव्ह" : "● Live"}
                </p>
              </div>
            </div>
          </article>

          {/* 7. SEO (4 cols) */}
          <article data-bento-card className={`${cardBase} md:col-span-4`}>
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--platform-accent-soft)] text-[var(--platform-accent-text)]">
                <Search className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="rounded-full border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--platform-text-secondary)]">
                {t.featuresSection.includedBadge}
              </span>
            </div>

            <div>
              <h3 className="font-[family-name:var(--font-platform-display)] text-[19px] font-bold text-[var(--platform-text)]">
                {isMr ? "SEO तयार रचना" : "Search Engine Ready (SEO)"}
              </h3>
              <p className="mt-1.5 text-[14px] text-[var(--platform-text-secondary)]">
                {isMr
                  ? "Google वर सहज सापडण्यासाठी स्वच्छ मेटाडेटा."
                  : "Clean metadata and semantic structure for better search visibility."}
              </p>
            </div>

            <div
              aria-hidden="true"
              className="rounded-[12px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-3 text-left"
            >
              <p className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                https://yourbrand.com
              </p>
              <p className="mt-0.5 truncate text-[13px] font-semibold text-blue-600 dark:text-blue-400">
                {isMr
                  ? "तुमचा ब्रँड — लक्झरी ऑनलाइन स्टोअर"
                  : "Your Brand — Luxury Bridal & Fashion"}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--platform-text-secondary)]">
                {isMr
                  ? "उत्पादने पहा आणि थेट WhatsApp वर चौकशी करा."
                  : "Explore curated collections and enquire directly on WhatsApp."}
              </p>
            </div>
          </article>

          {/* 8. Custom Branding & Domain (6 cols) */}
          <article data-bento-card className={`${cardBase} md:col-span-6`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--platform-accent-soft)] text-[var(--platform-accent-text)]">
                  <Palette className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-[family-name:var(--font-platform-display)] text-[19px] font-bold text-[var(--platform-text)]">
                    {isMr ? "कस्टम ब्रँडिंग व डोमेन" : "Custom Branding & Domain"}
                  </h3>
                  <p className="text-[13px] text-[var(--platform-text-secondary)]">
                    {isMr
                      ? "तुमचा लोगो, रंग आणि स्वतःचे डोमेन नाव."
                      : "Your own logo, colour palette, and custom domain."}
                  </p>
                </div>
              </div>
            </div>

            <div
              aria-hidden="true"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-3.5"
            >
              <div className="flex items-center gap-2 rounded-full border border-[var(--platform-border)] bg-[var(--platform-card)] px-3 py-1.5 text-[12px] font-medium text-[var(--platform-text)]">
                <Lock className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                <span>shop.yourbrand.com</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-6 w-6 rounded-full border border-white/40 bg-[#0F172A] shadow-xs" />
                <span className="h-6 w-6 rounded-full border border-white/40 bg-[#F97316] shadow-xs" />
                <span className="h-6 w-6 rounded-full border border-white/40 bg-[#541522] shadow-xs" />
                <span className="h-6 w-6 rounded-full border border-white/40 bg-[#C5A059] shadow-xs" />
              </div>
            </div>
          </article>

          {/* 9. Managed Cloud Hosting & Support (6 cols) */}
          <article data-bento-card className={`${cardBase} md:col-span-6`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--platform-accent-soft)] text-[var(--platform-accent-text)]">
                  <Cloud className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-[family-name:var(--font-platform-display)] text-[19px] font-bold text-[var(--platform-text)]">
                    {isMr
                      ? "मॅनेज्ड क्लाउड होस्टिंग व सपोर्ट"
                      : "Managed Cloud Hosting & Support"}
                  </h3>
                  <p className="text-[13px] text-[var(--platform-text-secondary)]">
                    {isMr
                      ? "वेगवान, सुरक्षित होस्टिंग आणि नियमित देखभाल."
                      : "Fast edge delivery, SSL security, and ongoing maintenance."}
                  </p>
                </div>
              </div>
            </div>

            <div
              aria-hidden="true"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-3.5"
            >
              <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--platform-text)]">
                <Globe className="h-4 w-4 text-[var(--platform-accent)]" aria-hidden="true" />
                <span>{isMr ? "ग्लोबल एज नेटवर्क" : "Global Edge Network"}</span>
              </div>
              <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                {isMr ? "SSL सुरक्षित · सक्रिय" : "SSL Secured · Active"}
              </span>
            </div>
          </article>
        </div>

        {/* Bottom Premium CTA */}
        <div className="flex flex-col items-center justify-between gap-5 rounded-[20px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-6 text-center sm:flex-row sm:text-left lg:px-9 lg:py-7">
          <div>
            <h3 className="font-[family-name:var(--font-platform-display)] text-[20px] font-bold text-[var(--platform-text)] lg:text-[22px]">
              {isMr
                ? "तुमच्या व्यवसायासाठी योग्य डिझाइन पहा"
                : "Ready to See It in Action?"}
            </h3>
            <p className="mt-1 text-[14px] text-[var(--platform-text-secondary)]">
              {isMr
                ? "लाइव्ह टेम्पलेट्स तपासा आणि पारदर्शक पॅकेज दरांची तुलना करा."
                : "Explore live Fashion & Jewellery templates or compare transparent plans."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/templates"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[10px] bg-[var(--platform-accent)] px-6 py-3 text-[14px] font-semibold leading-none text-[var(--platform-on-accent)] transition-colors hover:bg-[var(--platform-accent-hover)]"
            >
              <span>{t.nav.templates}</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
            <Link
              href="/pricing"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-card)] px-6 py-3 text-[14px] font-semibold leading-none text-[var(--platform-text)] transition-colors hover:border-[var(--platform-accent)]"
            >
              <span>{t.nav.pricing}</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
