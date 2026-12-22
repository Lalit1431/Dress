"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, MessageCircle, Sparkles } from "lucide-react";
import { useBrand, useFeatures, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { OverrideSlotRenderer } from "@/lib/templates/component-registry";
import { useJewelleryHeroTimeline } from "@/hooks/useJewelleryHeroTimeline";
import { Button } from "@/components/shared/ui/Button";
import { CategoryImageFrame } from "@/components/shared/ui/CategoryImageFrame";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { buildGeneralWhatsAppUrl, cn } from "@/lib/utils";
import {
  resolveCategoryJewelleryLine,
  resolveJewelleryConfig,
} from "@/lib/storefront/jewellery-helpers";

interface JewelleryHeroSectionProps {
  activeLine?: "luxury" | "fashion";
  onLineChange?: (line: "luxury" | "fashion") => void;
}

export function JewelleryHeroSection({
  activeLine: controlledLine,
  onLineChange,
}: JewelleryHeroSectionProps) {
  const { brand } = useBrand();
  const { isDemoMode } = usePackage();
  const { categories, products } = usePlatform();
  const { hasFeature } = useFeatures();
  const canAnimate = hasFeature("heroAnimations");

  const jCfg = useMemo(() => resolveJewelleryConfig(brand), [brand]);
  const [uncontrolledLine, setUncontrolledLine] = useState<"luxury" | "fashion">(
    jCfg.defaultActiveTab
  );

  const activeLine =
    jCfg.styleMode === "luxury"
      ? "luxury"
      : jCfg.styleMode === "fashion"
        ? "fashion"
        : controlledLine ?? uncontrolledLine;

  const setActiveLine = (line: "luxury" | "fashion") => {
    if (onLineChange) {
      onLineChange(line);
    } else {
      setUncontrolledLine(line);
    }
  };

  const { containerRef, sealSpinRef } = useJewelleryHeroTimeline({ enabled: canAnimate });

  const isLuxuryView = activeLine === "luxury";
  const heroTitle = isLuxuryView ? jCfg.luxuryHeroTitle : jCfg.fashionHeroTitle;
  const heroSubtitle = isLuxuryView ? jCfg.luxuryHeroSubtitle : jCfg.fashionHeroSubtitle;
  const heroImage = isLuxuryView ? jCfg.luxuryHeroImage : jCfg.fashionHeroImage;
  const heroAlt = isLuxuryView ? jCfg.luxuryHeroAlt : jCfg.fashionHeroAlt;

  const insetImage = isLuxuryView
    ? "/images/jewellery/cat-diamond-jewellery.jpg"
    : "/images/jewellery/cat-oxidised-jewellery.jpg";
  const insetLabel = isLuxuryView
    ? "22K Gold · IGI Diamond · Polki Bridal"
    : "Artificial Kundan · 925 Oxidised · 18K Vermeil";

  const whatsappUrl = buildGeneralWhatsAppUrl(
    `Hello ${brand.businessName}, I would like to book a private video consultation for ${isLuxuryView ? "Luxury Gold, Diamond & Bridal" : "Fashion, Oxidised & Western"} Jewellery.`,
    {
      brandName: brand.businessName,
      whatsappDigits: brand.contact.whatsappDigits,
    }
  );

  const primaryHref = isLuxuryView
    ? categories.find((c) => c.slug === "bridal-jewellery")?.slug
      ? "/collections/bridal-jewellery"
      : "/collections/all"
    : categories.find((c) => c.slug === "western-jewellery")?.slug
      ? "/collections/western-jewellery"
      : "/collections/all";

  const stripCategories = useMemo(() => {
    if (jCfg.styleMode === "luxury") {
      const filtered = categories.filter((c) => resolveCategoryJewelleryLine(c) !== "fashion");
      return filtered.length > 0 ? filtered : categories;
    }
    if (jCfg.styleMode === "fashion") {
      const filtered = categories.filter((c) => resolveCategoryJewelleryLine(c) !== "luxury");
      return filtered.length > 0 ? filtered : categories;
    }
    return categories;
  }, [categories, jCfg.styleMode]);

  const badgeText = `${brand.shortName.toUpperCase()} • LUXURY & BIJOUTERIE • `;

  return (
    <section
      ref={containerRef}
      aria-label={`${brand.businessName} Jewellery Hero`}
      className="relative overflow-hidden border-b border-gold/30 bg-ivory"
    >
      {/* Subtle faceted champagne gold & emerald light ambience */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_18%,rgba(19,78,58,0.09),transparent_48%),radial-gradient(circle_at_88%_14%,rgba(200,164,93,0.18),transparent_44%),linear-gradient(120deg,rgba(255,255,255,0.6)_0%,rgba(250,247,240,0.45)_55%,rgba(241,236,224,0.75)_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-[14%] h-72 w-72 rounded-full border border-gold/25 opacity-60"
      />

      <div className="relative mx-auto max-w-[1440px] px-4 pt-8 pb-10 sm:px-6 sm:pt-12 lg:px-12 lg:pt-14 lg:pb-12">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Column: Jewellery Editorial Headline, Style Switcher & CTAs */}
          <div className="relative z-10 order-2 lg:order-1 lg:col-span-6 lg:pr-4">
            <div data-j-hero-eyebrow className="flex items-center gap-3 will-change-transform">
              <OverrideSlotRenderer
                slot="HeroAnimation"
                fallback={<span className="h-px w-10 bg-gold" aria-hidden="true" />}
              />
              <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-burgundy">
                {jCfg.heroEyebrow}
              </p>
            </div>

            {/* Interactive Luxury vs Fashion Line Switcher when both are enabled */}
            {jCfg.styleMode === "both" ? (
              <div data-j-hero-mode className="mt-5 will-change-transform">
                <div
                  role="tablist"
                  aria-label="Jewellery Collection World"
                  className="inline-flex flex-wrap gap-1.5 rounded-full border border-gold/40 bg-white/80 p-1 shadow-xs backdrop-blur-xs"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isLuxuryView}
                    data-testid="jewellery-hero-tab-luxury"
                    onClick={() => setActiveLine("luxury")}
                    className={cn(
                      "cursor-pointer rounded-full px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] transition-all duration-300 sm:text-[11px]",
                      isLuxuryView
                        ? "bg-burgundy text-ivory shadow-xs"
                        : "text-charcoal/80 hover:text-burgundy"
                    )}
                  >
                    Luxury · Gold, Diamond &amp; Bridal
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!isLuxuryView}
                    data-testid="jewellery-hero-tab-fashion"
                    onClick={() => setActiveLine("fashion")}
                    className={cn(
                      "cursor-pointer rounded-full px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] transition-all duration-300 sm:text-[11px]",
                      !isLuxuryView
                        ? "bg-burgundy text-ivory shadow-xs"
                        : "text-charcoal/80 hover:text-burgundy"
                    )}
                  >
                    Fashion · Artificial, Oxidised &amp; Western
                  </button>
                </div>
              </div>
            ) : (
              <div data-j-hero-mode className="mt-4 will-change-transform">
                <span className="inline-flex items-center gap-2 rounded-full border border-gold/45 bg-white/85 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-burgundy">
                  <Sparkles className="h-3 w-3 text-gold" aria-hidden="true" />
                  <span>
                    {jCfg.styleMode === "luxury"
                      ? "Fine Luxury · Gold · Diamond · Bridal"
                      : "Contemporary Fashion · Artificial · Oxidised · Western"}
                  </span>
                </span>
              </div>
            )}

            {/* Editorial Headline */}
            <h1 className="font-display mt-5 text-[clamp(2.25rem,4.7vw,4.35rem)] leading-[1.06] font-normal tracking-[-0.02em] text-charcoal">
              <span className="block overflow-hidden pb-1">
                <span data-j-hero-title-line className="block will-change-transform">
                  {heroTitle}
                </span>
              </span>
              <span className="mt-1 flex items-center gap-3 overflow-hidden">
                <span
                  data-j-hero-facet
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center text-gold will-change-transform"
                  aria-hidden="true"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                    <path d="M12 1L14.8 9.2L23 12L14.8 14.8L12 23L9.2 14.8L1 12L9.2 9.2L12 1Z" />
                  </svg>
                </span>
                <span
                  data-j-hero-title-line
                  className="font-editorial text-[clamp(1.65rem,3vw,2.65rem)] font-normal italic text-burgundy will-change-transform"
                >
                  {isLuxuryView ? "Crafted for Milestones" : "Styled for Every Day"}
                </span>
              </span>
            </h1>

            <p
              data-j-hero-subtitle
              className="mt-5 max-w-xl text-sm leading-relaxed text-muted-text sm:text-base will-change-transform"
            >
              {heroSubtitle}
            </p>

            {/* Primary CTAs */}
            <div
              data-j-hero-cta
              className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4 will-change-transform"
            >
              <Button asChild size="lg" className="group">
                <Link href={primaryHref}>
                  <span>{isLuxuryView ? "Explore Fine Vault" : "Shop Fashion Edit"}</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Link>
              </Button>

              <Button asChild variant="secondary" size="lg">
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Book Video Viewing</span>
                </a>
              </Button>
            </div>

            {/* Signature Metrics Strip */}
            <div
              data-j-hero-cta
              className="mt-8 grid max-w-lg grid-cols-3 gap-4 border-t border-gold/25 pt-5 text-left will-change-transform"
            >
              <div>
                <p className="font-display text-lg text-charcoal sm:text-xl">BIS 916</p>
                <p className="mt-0.5 text-[10px] uppercase tracking-[0.16em] text-muted-text">
                  Hallmarked Gold
                </p>
              </div>
              <div>
                <p className="font-display text-lg text-charcoal sm:text-xl">IGI VVS</p>
                <p className="mt-0.5 text-[10px] uppercase tracking-[0.16em] text-muted-text">
                  Diamond Clarity
                </p>
              </div>
              <div>
                <p className="font-display text-lg text-charcoal sm:text-xl">18K / 925</p>
                <p className="mt-0.5 text-[10px] uppercase tracking-[0.16em] text-muted-text">
                  Vermeil &amp; Silver
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Arched Vault Frame + Inset Jewel Detail + Orbital Maison Seal */}
          <div className="relative order-1 mx-auto w-full max-w-[440px] lg:order-2 lg:col-span-6 lg:max-w-[540px]">
            {/* Ambient Faceted Accent Star */}
            <div
              data-j-hero-facet
              aria-hidden="true"
              className="pointer-events-none absolute -top-4 left-6 z-20 text-gold will-change-transform"
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current drop-shadow-xs">
                <path d="M12 1L14.5 9.5L23 12L14.5 14.5L12 23L9.5 14.5L1 12L9.5 9.5L12 1Z" />
              </svg>
            </div>

            {/* Primary Arch Showcase Container */}
            <div
              data-j-hero-frame
              className="group relative rounded-t-[240px] rounded-b-sm border border-gold/45 bg-deep-burgundy p-2.5 shadow-[0_28px_70px_-24px_rgba(10,45,33,0.42)] will-change-transform sm:p-3.5"
            >
              <div className="relative aspect-[3/4] w-full overflow-hidden rounded-t-[228px] rounded-b-xs bg-ivory-muted">
                <Image
                  key={heroImage}
                  src={heroImage}
                  alt={heroAlt}
                  fill
                  preload
                  fetchPriority="high"
                  sizes="(max-width: 768px) 92vw, 46vw"
                  className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                />

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-deep-burgundy/65 via-transparent to-transparent"
                />

                <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-2 text-ivory sm:inset-x-6 sm:bottom-5">
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-gold-light">
                      {isLuxuryView ? "High Jewellery Vault" : "Studio Fashion Edit"}
                    </p>
                    <p className="font-display mt-0.5 text-lg sm:text-xl">
                      {isLuxuryView ? "Bridal Polki & 22K Gold" : "Oxidised, AD & Vermeil"}
                    </p>
                  </div>
                  <Link
                    href={buildCollectionHref("all", { isDemoMode })}
                    aria-label="Explore full jewellery collection"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gold/60 bg-deep-burgundy/80 text-gold-light backdrop-blur-xs transition-colors hover:bg-gold hover:text-deep-burgundy"
                  >
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>

            {/* Overlapping Secondary Detail Card */}
            <div
              data-j-hero-inset
              className="border-gold/55 absolute -bottom-4 -left-2 z-20 hidden w-44 border bg-white p-2 shadow-xl sm:block md:-left-8 md:w-48 will-change-transform"
            >
              <div data-j-hero-float>
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-ivory-muted">
                  <Image
                    key={insetImage}
                    src={insetImage}
                    alt={insetLabel}
                    fill
                    sizes="200px"
                    className="object-cover object-center transition-transform duration-500 hover:scale-105"
                  />
                </div>
                <p className="mt-2 px-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-burgundy">
                  Curated Line
                </p>
                <p className="px-1 pb-0.5 text-[11px] font-medium leading-snug text-charcoal">
                  {insetLabel}
                </p>
              </div>
            </div>

            {/* Rotating Maison Seal Badge */}
            <div
              data-j-hero-seal
              onMouseEnter={() => sealSpinRef.current?.pause()}
              onMouseLeave={() => sealSpinRef.current?.resume()}
              className="absolute -right-2 top-8 z-20 hidden h-26 w-26 cursor-default items-center justify-center rounded-full border border-gold/50 bg-ivory/95 p-1 shadow-lg backdrop-blur-xs sm:flex md:-right-6 will-change-transform"
            >
              <svg
                data-j-hero-seal-ring
                viewBox="0 0 120 120"
                className="h-full w-full text-burgundy"
                aria-hidden="true"
              >
                <defs>
                  <path
                    id="jewellery-seal-path"
                    d="M 60,60 m -44,0 a 44,44 0 1,1 88,0 a 44,44 0 1,1 -88,0"
                  />
                </defs>
                <text className="fill-current text-[8.5px] font-semibold tracking-[2.4px] uppercase">
                  <textPath href="#jewellery-seal-path">{badgeText}</textPath>
                </text>
              </svg>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-gold/50 bg-deep-burgundy text-gold-light">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Stage 5: Horizontal Scrollable Jewellery Category Rail */}
        {stripCategories.length > 0 ? (
          <div className="mt-12 border-t border-gold/25 pt-6">
            <div className="no-scrollbar flex items-center gap-3 overflow-x-auto pb-1 lg:grid lg:grid-cols-6 lg:gap-4 lg:overflow-visible">
              {stripCategories.map((cat) => {
                const count = !isDemoMode
                  ? (cat.count ?? 0)
                  : (cat.count ?? products.filter((p) => p.categorySlug === cat.slug).length);
                const line = resolveCategoryJewelleryLine(cat);
                return (
                  <Link
                    key={cat.slug}
                    href={buildCollectionHref(cat.slug, { isDemoMode })}
                    data-j-hero-cat
                    className="group flex min-w-[210px] shrink-0 items-center gap-3 rounded-full border border-gold/30 bg-white/85 p-2 pr-4 transition-all duration-300 hover:border-burgundy hover:bg-white hover:shadow-sm lg:min-w-0 will-change-transform"
                  >
                    <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full border border-gold/35 bg-ivory-muted">
                      <CategoryImageFrame
                        src={cat.image}
                        alt={cat.title}
                        sizes="48px"
                        iconClassName="h-4 w-4"
                        className="object-cover object-center transition-transform duration-500 group-hover:scale-110"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-burgundy">
                        {line === "fashion" ? "Fashion" : line === "luxury" ? "Luxury" : "Edit"}
                        {count > 0 ? ` · ${count}` : ""}
                      </p>
                      <p className="truncate font-display text-sm text-charcoal group-hover:text-burgundy">
                        {cat.title}
                      </p>
                    </div>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-gold transition-transform duration-300 group-hover:translate-x-1 group-hover:text-burgundy"
                      aria-hidden="true"
                    />
                  </Link>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
