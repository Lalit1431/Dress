"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Calendar, SlidersHorizontal, Sparkles } from "lucide-react";
import { usePlatformAppearance } from "../PlatformThemeProvider";

export function PlatformHeroSection() {
  const { t } = usePlatformAppearance();

  return (
    <section
      id="home"
      data-parallax-stage
      className="platform-grid-bg relative flex min-h-[min(86svh,880px)] items-center overflow-hidden border-b border-[var(--platform-border)] bg-[var(--platform-bg)] py-14 sm:py-18 lg:py-20"
    >
      {/* Controlled orange radial ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 right-0 h-[620px] w-[620px] rounded-full bg-[#FF7900]/10 blur-3xl"
      />

      <div className="platform-container grid grid-cols-1 items-center gap-12 lg:grid-cols-12 xl:gap-16">
        {/* Left Copy */}
        <div className="flex flex-col gap-6 lg:col-span-6 lg:gap-7">
          <span
            data-hero-reveal
            className="inline-flex items-center gap-2 self-start rounded-full border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-4 py-1.5 text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase xl:text-[13px]"
          >
            <span className="h-2 w-2 rounded-full bg-[var(--platform-accent)]" aria-hidden="true" />
            <span>{t.hero.eyebrow}</span>
          </span>

          <h1
            data-hero-reveal
            className="platform-hero-h1 max-w-2xl text-balance text-[var(--platform-text)]"
          >
            {t.hero.titlePrefix}{" "}
            <span className="text-[var(--platform-accent-text)]">{t.hero.titleAccent}</span>
          </h1>

          <p
            data-hero-reveal
            className="platform-body-lg max-w-xl text-pretty text-[var(--platform-text-secondary)]"
          >
            {t.hero.description}
          </p>

          <div data-hero-reveal className="flex flex-wrap items-center gap-4 pt-1">
            <Link
              href="/templates"
              className="platform-cta-btn inline-flex items-center gap-2 rounded-[10px] bg-[var(--platform-accent)] font-semibold text-[var(--platform-on-accent)] shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:bg-[var(--platform-accent-hover)] focus:ring-2 focus:ring-[var(--platform-accent)] focus:ring-offset-2 focus:outline-none"
            >
              <span>{t.hero.primaryCta}</span>
              <ArrowUpRight className="h-[18px] w-[18px]" aria-hidden="true" />
            </Link>

            <a
              href="#contact"
              className="platform-cta-btn inline-flex items-center gap-2 rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] font-semibold text-[var(--platform-text)] transition-colors duration-150 hover:bg-[var(--platform-surface-subtle)] focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none"
            >
              <Calendar className="h-[18px] w-[18px] text-[var(--platform-accent-text)]" aria-hidden="true" />
              <span>{t.hero.secondaryCta}</span>
            </a>
          </div>

          <p
            data-hero-reveal
            className="flex items-center gap-2 border-t border-[var(--platform-border)] pt-5 text-[14px] text-[var(--platform-text-muted)]"
          >
            <Sparkles className="h-4 w-4 text-[var(--platform-accent)]" aria-hidden="true" />
            <span>{t.hero.footnote}</span>
          </p>
        </div>

        {/* Right Overlapping Mockup Composition (Proportional Wide Scale) */}
        <div className="relative flex min-h-[380px] items-center justify-center sm:min-h-[500px] lg:col-span-6 lg:min-h-[560px]">
          {/* Primary Browser Frame: Designer Dresses */}
          <div
            data-hero-mockup
            data-parallax-depth="8"
            className="relative z-10 w-full max-w-2xl overflow-hidden rounded-[16px] border border-[var(--platform-border)] bg-[var(--platform-card)] shadow-[var(--platform-shadow)] xl:max-w-[740px]"
          >
            <div className="flex h-9 items-center justify-between border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3.5">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--platform-border)]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--platform-border)]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--platform-border)]" />
              </div>
              <span className="font-[family-name:var(--font-admin-mono)] text-[11px] text-[var(--platform-text-muted)]">
                designer-dresses.demo
              </span>
              <span className="text-[11px] font-semibold text-[var(--platform-accent-text)]">
                {t.hero.mockupDesktopLabel}
              </span>
            </div>
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#f9f5ef]">
              <Image
                src="/images/platform/designer-dresses-desktop.webp"
                alt="Designer Dresses desktop website template screenshot"
                fill
                priority
                sizes="(max-width: 1024px) 92vw, 740px"
                className="object-cover object-top"
              />
            </div>
          </div>

          {/* Secondary Browser Frame: Rajwada Jewellery */}
          <div
            data-hero-mockup
            data-float-layer
            data-parallax-depth="-14"
            className="absolute -top-4 right-0 z-20 hidden w-64 overflow-hidden rounded-[12px] border border-[var(--platform-border)] bg-[var(--platform-card)] shadow-2xl sm:block xl:w-76"
          >
            <div className="flex h-6 items-center justify-between border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-2.5">
              <span className="font-[family-name:var(--font-admin-mono)] text-[10px] text-[var(--platform-text-muted)]">
                rajwada-jewellery.demo
              </span>
              <span className="h-2 w-2 rounded-full bg-[var(--platform-accent)]" aria-hidden="true" />
            </div>
            <div
              aria-label="Rajwada Jewellery website template preview"
              className="relative flex aspect-[16/10] w-full flex-col bg-[#541522] text-[#FFF8EC]"
            >
              <div className="flex items-center justify-between border-b border-[#C5A059]/30 bg-[#3D0D17] px-2.5 py-1 text-[6px] font-semibold tracking-wider text-[#DFC48C] uppercase">
                <span>RAJWADA JEWELLERY</span>
                <div className="flex gap-1.5 text-[#FFF8EC]/80">
                  <span>HOME</span>
                  <span>BRIDAL</span>
                </div>
                <span className="rounded bg-[#C5A059] px-1 py-0.5 text-[5px] text-[#171717]">
                  WHATSAPP
                </span>
              </div>
              <div className="m-2 grid flex-1 grid-cols-12 items-center gap-2 rounded-md border border-[#C5A059]/50 bg-[#3D0D17]/85 p-2">
                <div className="col-span-6 flex flex-col gap-1">
                  <span className="text-[5px] tracking-[0.16em] text-[#DFC48C] uppercase">
                    ROYAL MAHARASHTRIAN
                  </span>
                  <p className="font-display text-[10px] leading-tight text-[#DFC48C] uppercase xl:text-[11px]">
                    RAJWADA JEWELLERY
                  </p>
                  <div className="mt-0.5 flex gap-1">
                    <span className="rounded bg-[#C5A059] px-1.5 py-0.5 text-[5px] font-bold text-[#171717]">
                      EXPLORE
                    </span>
                    <span className="rounded border border-[#C5A059]/50 px-1.5 py-0.5 text-[5px] text-[#FFF8EC]">
                      ENQUIRY
                    </span>
                  </div>
                </div>
                <div className="relative col-span-6 aspect-[4/3] overflow-hidden rounded border border-[#C5A059]/40">
                  <Image
                    src="/images/jewellery/hero-luxury-bridal.jpg"
                    alt="Rajwada Jewellery website template preview"
                    fill
                    sizes="160px"
                    className="object-cover object-center"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Frame Mockup */}
          <div
            data-hero-mockup
            data-float-layer
            data-parallax-depth="16"
            className="absolute -bottom-5 left-0 z-30 hidden w-40 overflow-hidden rounded-[16px] border-2 border-[var(--platform-border)] bg-[var(--platform-card)] shadow-2xl sm:block xl:w-44"
          >
            <div className="flex h-5 items-center justify-center border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)]">
              <span className="h-1 w-8 rounded-full bg-[var(--platform-border)]" />
            </div>
            <div className="relative aspect-[9/15] w-full bg-[#f9f5ef]">
              <Image
                src="/images/platform/designer-dresses-mobile.webp"
                alt="Mobile responsive storefront template preview"
                fill
                sizes="176px"
                className="object-cover object-top"
              />
            </div>
          </div>

          {/* Floating Admin Preview Badge */}
          <div
            data-hero-mockup
            data-parallax-depth="-8"
            className="absolute right-2 -bottom-3 z-30 hidden items-center gap-3 rounded-[12px] border border-[var(--platform-border)] bg-[var(--platform-card)] px-4 py-3 shadow-xl sm:flex"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[var(--platform-accent-soft)] text-[var(--platform-accent-text)]">
              <SlidersHorizontal className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-[var(--platform-text)]">
                {t.hero.mockupAdminTitle}
              </p>
              <p className="text-[12px] text-[var(--platform-text-muted)]">
                {t.hero.mockupAdminSub}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
