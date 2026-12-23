"use client";

import React, { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight,
  Compass,
  Headphones,
  Languages,
  LayoutDashboard,
  MessageCircle,
  Smartphone,
  Sparkles,
  Tag,
  Target,
} from "lucide-react";
import { usePlatformAppearance } from "../PlatformThemeProvider";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export function AboutAgencySection() {
  const { lang } = usePlatformAppearance();
  const isMr = lang === "mr";
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!rootRef.current) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      gsap.utils.toArray<HTMLElement>("[data-about-reveal]").forEach((el) => {
        gsap.fromTo(
          el,
          { opacity: 0, y: 24 },
          {
            opacity: 1,
            y: 0,
            duration: 0.7,
            ease: "power2.out",
            scrollTrigger: {
              trigger: el,
              start: "top 85%",
              once: true,
            },
          }
        );
      });
    },
    { scope: rootRef }
  );

  return (
    <div ref={rootRef} className="bg-[var(--platform-bg)]">
      {/* 1. Hero */}
      <section className="relative overflow-hidden border-b border-[var(--platform-border)] bg-[var(--platform-bg)] pt-20 pb-16 sm:pt-24 lg:pt-28 lg:pb-24">
        <div className="platform-container grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="flex flex-col gap-6 lg:col-span-6">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--platform-accent-soft)] px-3.5 py-1 text-[12px] font-semibold tracking-[0.4px] text-[var(--platform-accent-text)] uppercase">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isMr ? "वेबभरारी बद्दल" : "About WebBharari"}</span>
            </span>

            <h1 className="platform-hero-h1 text-balance text-[var(--platform-text)]">
              {isMr
                ? "आम्ही वेबसाइट बनवतो. तुम्ही तुमचा व्यवसाय वाढवा."
                : "We Build Websites. You Build Your Business."}
            </h1>

            <p className="platform-body-lg max-w-xl text-[var(--platform-text-secondary)]">
              {isMr
                ? "भारतीय व्यावसायिक, बुटीक आणि ज्वेलर्ससाठी सुंदर, वेगवान आणि मोबाईल-फ्रेंडली वेबसाइट्स — कोणतीही तांत्रिक अडचण न घेता."
                : "We design, launch, and care for fast, mobile-ready websites tailored for Indian businesses — so you can focus on serving your customers."}
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                href="/templates"
                className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[10px] bg-[var(--platform-accent)] px-6 py-3 text-[14px] font-semibold leading-none text-[var(--platform-on-accent)] transition-colors hover:bg-[var(--platform-accent-hover)]"
              >
                <span>{isMr ? "आमचे काम पहा" : "Explore Our Work"}</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
              <Link
                href="/pricing"
                className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-6 py-3 text-[14px] font-semibold leading-none text-[var(--platform-text)] transition-colors hover:border-[var(--platform-accent)]"
              >
                <span>{isMr ? "पॅकेजेस पहा" : "View Pricing"}</span>
              </Link>
            </div>
          </div>

          {/* Website Previews + Responsive Device Mockup */}
          <div className="lg:col-span-6">
            <div className="relative rounded-[22px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-4 shadow-[var(--platform-shadow)] sm:p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="overflow-hidden rounded-[14px] border border-[var(--platform-border)] bg-white shadow-sm">
                  <div className="relative aspect-[16/10] w-full">
                    <Image
                      src="/images/platform/designer-dresses-desktop.webp"
                      alt="Fashion storefront preview"
                      fill
                      priority
                      sizes="(max-width: 1024px) 45vw, 320px"
                      className="object-cover object-top"
                    />
                  </div>
                  <p className="px-3 py-2 text-[12px] font-semibold text-slate-800">
                    {isMr ? "फॅशन बुटीक डिझाइन" : "Fashion Boutique"}
                  </p>
                </div>

                <div className="overflow-hidden rounded-[14px] border border-[var(--platform-border)] bg-[#3D0D17] shadow-sm">
                  <div className="relative aspect-[16/10] w-full">
                    <Image
                      src="/images/jewellery/hero-luxury-bridal.jpg"
                      alt="Jewellery storefront preview"
                      fill
                      priority
                      sizes="(max-width: 1024px) 45vw, 320px"
                      className="object-cover object-top"
                    />
                  </div>
                  <p className="px-3 py-2 text-[12px] font-semibold text-[#FFF8EC]">
                    {isMr ? "ज्वेलरी शोरूम डिझाइन" : "Jewellery Showroom"}
                  </p>
                </div>
              </div>

              {/* Mobile Mockup Strip */}
              <div className="mt-4 flex items-center justify-between gap-4 rounded-[12px] border border-[var(--platform-border)] bg-[var(--platform-card)] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--platform-accent-soft)] text-[var(--platform-accent-text)]">
                    <Smartphone className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[13px] font-semibold text-[var(--platform-text)]">
                    {isMr
                      ? "डेस्कटॉप, टॅबलेट आणि मोबाईलसाठी परिपूर्ण"
                      : "Crafted for Desktop, Tablet & Mobile"}
                  </span>
                </div>
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  {isMr ? "लाइव्ह डेमो" : "Live Demos"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Our Story */}
      <section
        data-about-reveal
        className="border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] py-16 lg:py-20"
      >
        <div className="platform-container mx-auto max-w-4xl text-center">
          <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase">
            {isMr ? "आमची ओळख" : "OUR STORY"}
          </span>
          <h2 className="platform-section-h2 mt-3 text-[var(--platform-text)]">
            {isMr
              ? "प्रत्येक भारतीय व्यवसायाला डिजिटल ओळख देण्याचा प्रयत्न."
              : "Helping Indian Businesses Step Online with Confidence."}
          </h2>
          <p className="platform-body-lg mt-5 text-[var(--platform-text-secondary)]">
            {isMr
              ? "अनेक उत्तम स्थानिक व्यवसाय केवळ तांत्रिक गुंतागुंतीमुळे स्वतःची वेबसाइट बनवू शकत नाहीत. WebBharari हीच दरी दूर करते — आम्ही तयार डिझाइन्स, तुमच्या ब्रँडनुसार बदल आणि संपूर्ण देखभाल एकाच ठिकाणी देतो."
              : "Many great local shops, boutiques, and showrooms delay going online because building a website feels complicated or expensive. WebBharari bridges that gap with ready-to-launch designs, personal branding, and reliable ongoing care."}
          </p>
        </div>
      </section>

      {/* 3. Mission & Vision */}
      <section
        data-about-reveal
        className="border-b border-[var(--platform-border)] bg-[var(--platform-bg)] py-16 lg:py-20"
      >
        <div className="platform-container grid grid-cols-1 gap-6 md:grid-cols-2">
          <article className="flex flex-col gap-4 rounded-[20px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-7 shadow-xs lg:p-9">
            <span className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[var(--platform-accent-soft)] text-[var(--platform-accent-text)]">
              <Target className="h-6 w-6" aria-hidden="true" />
            </span>
            <h3 className="font-[family-name:var(--font-platform-display)] text-[22px] font-bold text-[var(--platform-text)]">
              {isMr ? "आमचे ध्येय (Mission)" : "Our Mission"}
            </h3>
            <p className="platform-body text-[var(--platform-text-secondary)]">
              {isMr
                ? "लहान व मध्यम व्यवसायांना परवडणाऱ्या दरात आकर्षक, वेगवान आणि ग्राहकांशी थेट जोडणारी वेबसाइट उपलब्ध करून देणे."
                : "To make premium, high-trust business websites accessible and affordable for growing shops and brands across India."}
            </p>
          </article>

          <article className="flex flex-col gap-4 rounded-[20px] border border-slate-800 bg-[#0F172A] p-7 text-white shadow-md lg:p-9">
            <span className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#F97316]/20 text-[#FF9A62]">
              <Compass className="h-6 w-6" aria-hidden="true" />
            </span>
            <h3 className="font-[family-name:var(--font-platform-display)] text-[22px] font-bold text-white">
              {isMr ? "आमची दृष्टी (Vision)" : "Our Vision"}
            </h3>
            <p className="platform-body text-slate-300">
              {isMr
                ? "प्रत्येक स्थानिक व्यावसायिकाला स्वतःच्या भाषेत आणि स्वतःच्या ब्रँड नावाने ऑनलाइन व्यवसाय वाढवण्याचे स्वातंत्र्य देणे."
                : "A digital ecosystem where every local business owns its brand presence online — in the languages its customers speak."}
            </p>
          </article>
        </div>
      </section>

      {/* 4. Why Choose WebBharari (Bento Grid) */}
      <section
        data-about-reveal
        className="border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] py-16 lg:py-24"
      >
        <div className="platform-container flex flex-col gap-10">
          <header className="max-w-3xl">
            <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase">
              {isMr ? "वेबभरारी का निवडावे" : "WHY CHOOSE WEBBHARARI"}
            </span>
            <h2 className="platform-section-h2 mt-2.5 text-[var(--platform-text)]">
              {isMr
                ? "तुमच्या व्यवसायासाठी विचारपूर्वक तयार केलेले प्लॅटफॉर्म."
                : "Thoughtfully Crafted for Real Business Growth."}
            </h2>
          </header>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
            <article className="flex flex-col gap-3 rounded-[18px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-6 md:col-span-6 lg:p-7">
              <Sparkles className="h-6 w-6 text-[var(--platform-accent)]" aria-hidden="true" />
              <h3 className="font-[family-name:var(--font-platform-display)] text-[19px] font-bold text-[var(--platform-text)]">
                {isMr ? "प्रीमियम डिझाइन्स" : "Premium Industry Designs"}
              </h3>
              <p className="text-[14px] leading-relaxed text-[var(--platform-text-secondary)]">
                {isMr
                  ? "ग्राहकांचा विश्वास जिंकणाऱ्या स्वच्छ व आकर्षक वेबसाइट्स."
                  : "Curated layouts tailored to fashion, jewellery, and retail storefronts."}
              </p>
            </article>

            <article className="flex flex-col gap-3 rounded-[18px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-6 md:col-span-6 lg:p-7">
              <Tag className="h-6 w-6 text-[var(--platform-accent)]" aria-hidden="true" />
              <h3 className="font-[family-name:var(--font-platform-display)] text-[19px] font-bold text-[var(--platform-text)]">
                {isMr ? "पारदर्शक व परवडणारे दर" : "Transparent, Affordable Pricing"}
              </h3>
              <p className="text-[14px] leading-relaxed text-[var(--platform-text-secondary)]">
                {isMr
                  ? "Starter, Business आणि Premium पॅकेजेस — कोणतेही छुपे शुल्क नाही."
                  : "Clear one-time setup and monthly care plans with zero hidden surprises."}
              </p>
            </article>

            <article className="flex flex-col gap-3 rounded-[18px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-6 md:col-span-4">
              <Languages className="h-6 w-6 text-[var(--platform-accent)]" aria-hidden="true" />
              <h3 className="font-[family-name:var(--font-platform-display)] text-[18px] font-bold text-[var(--platform-text)]">
                {isMr ? "द्विभाषिक वेबसाइट्स" : "Bilingual Websites"}
              </h3>
              <p className="text-[14px] text-[var(--platform-text-secondary)]">
                {isMr
                  ? "इंग्रजी आणि मराठी भाषेत सहज अनुभव."
                  : "Serve customers comfortably in both English and मराठी."}
              </p>
            </article>

            <article className="flex flex-col gap-3 rounded-[18px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-6 md:col-span-4">
              <Smartphone className="h-6 w-6 text-[var(--platform-accent)]" aria-hidden="true" />
              <h3 className="font-[family-name:var(--font-platform-display)] text-[18px] font-bold text-[var(--platform-text)]">
                {isMr ? "मोबाईल रिस्पॉन्सिव्ह" : "Mobile Responsiveness"}
              </h3>
              <p className="text-[14px] text-[var(--platform-text-secondary)]">
                {isMr
                  ? "प्रत्येक फोन आणि स्क्रीनवर जलद व स्वच्छ मांडणी."
                  : "Designed mobile-first so shoppers browse effortlessly on any phone."}
              </p>
            </article>

            <article className="flex flex-col gap-3 rounded-[18px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-6 md:col-span-4">
              <LayoutDashboard className="h-6 w-6 text-[var(--platform-accent)]" aria-hidden="true" />
              <h3 className="font-[family-name:var(--font-platform-display)] text-[18px] font-bold text-[var(--platform-text)]">
                {isMr ? "वेबसाइट व्यवस्थापन" : "Easy Website Management"}
              </h3>
              <p className="text-[14px] text-[var(--platform-text-secondary)]">
                {isMr
                  ? "पात्र पॅकेजमध्ये उत्पादने व फोटो स्वतः अपडेट करा."
                  : "Update products, photos, and branding easily on eligible plans."}
              </p>
            </article>

            <article className="flex flex-col justify-between gap-4 rounded-[18px] border border-slate-800 bg-[#0F172A] p-6 text-white md:col-span-12 sm:flex-row sm:items-center lg:p-7">
              <div className="flex items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#F97316]/20 text-[#FF9A62]">
                  <Headphones className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-[family-name:var(--font-platform-display)] text-[19px] font-bold text-white">
                    {isMr ? "सातत्यपूर्ण देखभाल आणि सपोर्ट" : "Dedicated Ongoing Support"}
                  </h3>
                  <p className="mt-1 text-[14px] text-slate-300">
                    {isMr
                      ? "लाँच झाल्यानंतरही आम्ही तुमच्यासोबत आहोत — अपडेट्स, सुरक्षा आणि तांत्रिक मदतीसाठी."
                      : "We stay with you after launch for updates, security, and smooth day-to-day running."}
                  </p>
                </div>
              </div>
              <Link
                href="/templates"
                className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-[10px] bg-[#F97316] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#EA580C]"
              >
                <span>{isMr ? "टेम्पलेट्स पहा" : "Browse Templates"}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </article>
          </div>
        </div>
      </section>

      {/* 5. Built for Indian Businesses */}
      <section
        data-about-reveal
        className="border-b border-[var(--platform-border)] bg-[var(--platform-bg)] py-16 lg:py-20"
      >
        <div className="platform-container grid grid-cols-1 items-center gap-8 rounded-[22px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-7 lg:grid-cols-12 lg:p-10">
          <div className="flex flex-col gap-3 lg:col-span-7">
            <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase">
              {isMr ? "भारतीय बाजारपेठेसाठी" : "BUILT FOR INDIAN BUSINESSES"}
            </span>
            <h2 className="platform-section-h2 text-[var(--platform-text)]">
              {isMr
                ? "स्थानिक ग्राहकांच्या सवयींनुसार तयार."
                : "Designed Around How Your Customers Actually Shop."}
            </h2>
            <p className="platform-body text-[var(--platform-text-secondary)]">
              {isMr
                ? "ग्राहकांना WhatsApp वर थेट विचारणा करायला आवडते. म्हणूनच आमच्या वेबसाइट्सवर प्रत्येक उत्पादनासोबत थेट WhatsApp चौकशी आणि इंग्रजी-मराठी भाषा पर्याय दिला आहे."
                : "Indian shoppers love quick clarity on WhatsApp and familiar regional language support. Every WebBharari storefront is built around direct WhatsApp enquiries and seamless English & मराठी switching."}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
            <div className="rounded-[14px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-4">
              <MessageCircle className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              <p className="mt-2 text-[14px] font-bold text-[var(--platform-text)]">
                {isMr ? "थेट WhatsApp संपर्क" : "Direct WhatsApp"}
              </p>
              <p className="mt-1 text-[12px] text-[var(--platform-text-secondary)]">
                {isMr ? "उत्पादनाच्या तपशिलासह त्वरित चौकशी" : "Instant product-level buyer enquiries"}
              </p>
            </div>
            <div className="rounded-[14px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-4">
              <Languages className="h-5 w-5 text-[var(--platform-accent)]" aria-hidden="true" />
              <p className="mt-2 text-[14px] font-bold text-[var(--platform-text)]">
                {isMr ? "EN + मराठी" : "English & मराठी"}
              </p>
              <p className="mt-1 text-[12px] text-[var(--platform-text-secondary)]">
                {isMr ? "सहज भाषा निवड" : "Natural bilingual customer experience"}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
