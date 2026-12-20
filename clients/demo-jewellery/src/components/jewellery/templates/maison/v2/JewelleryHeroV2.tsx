"use client";

import React, { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ArrowRight, MessageCircle, Sparkles } from "lucide-react";
import { useBrand, useFeatures } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import {
  JewelleryCornerFiligree,
  JewelleryFiligreeCrest,
} from "@/components/jewellery/shared/JewelleryFiligreeFrame";
import { useJewelleryLocale } from "@/components/jewellery/shared/JewelleryLocaleContext";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";

gsap.registerPlugin(useGSAP);

export function JewelleryHeroV2() {
  const { brand, isDemoMode } = useBrand();
  const { hasFeature } = useFeatures();
  const { locale, copy } = useJewelleryLocale();
  const rootRef = useRef<HTMLElement>(null);

  const canAnimate = hasFeature("gsapAnimations");
  const jCfg = brand.homepage.jewelleryTemplate;

  const eyebrow =
    locale === "mr" && jCfg?.heroEyebrowMr
      ? jCfg.heroEyebrowMr
      : jCfg?.heroEyebrow || brand.tagline;

  const headline =
    locale === "mr"
      ? brand.businessNameMr || brand.businessName
      : brand.businessName;

  const subtitle =
    locale === "mr"
      ? jCfg?.luxuryHeroSubtitleMr || brand.descriptionMr || brand.description
      : jCfg?.luxuryHeroSubtitle || brand.description;

  const heroImage = jCfg?.luxuryHeroImage || "/images/jewellery/hero-luxury-bridal.jpg";
  const heroAlt = jCfg?.luxuryHeroAlt || `${brand.businessName} Royal Maharashtrian Bridal showcase`;

  const whatsappUrl = buildGeneralWhatsAppUrl(undefined, {
    brandName: brand.businessName,
    whatsappDigits: brand.contact.whatsappDigits,
    defaultMessage: brand.contact.whatsappDefaultMessage,
  });

  useGSAP(
    () => {
      if (!canAnimate || !rootRef.current) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.fromTo(
        "[data-jv2-stagger]",
        { opacity: 0, y: 24 },
        { opacity: 1, y: 0, duration: 0.85, stagger: 0.1 }
      ).fromTo(
        "[data-jv2-visual]",
        { opacity: 0, scale: 0.96 },
        { opacity: 1, scale: 1, duration: 1.0 },
        "-=0.65"
      );
    },
    { scope: rootRef, dependencies: [canAnimate] }
  );

  return (
    <section
      ref={rootRef}
      aria-label="Royal Maharashtrian Bridal Hero"
      className="relative overflow-hidden bg-burgundy px-4 py-8 text-ivory sm:px-6 sm:py-10 lg:px-12 lg:py-10"
    >
      {/* Velvet Radial Ambient Depth */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_72%_45%,rgba(197,160,89,0.16),transparent_48%),linear-gradient(135deg,rgba(0,0,0,0.32)_0%,transparent_52%,rgba(0,0,0,0.42)_100%)]"
        aria-hidden="true"
      />

      {/* Framed Antique Gold Royal Card (matching reference composition) */}
      <div className="relative mx-auto max-w-[1440px] overflow-hidden rounded-2xl border border-gold/60 bg-deep-burgundy/85 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.65)]">
        {/* Top & Bottom Centered Filigree Crests */}
        <div className="flex justify-center pt-3">
          <JewelleryFiligreeCrest className="opacity-85" />
        </div>

        <JewelleryCornerFiligree
          position="bottom-left"
          className="absolute bottom-2 left-2 z-10 hidden sm:block"
        />
        <JewelleryCornerFiligree
          position="top-right"
          className="absolute top-2 right-2 z-10 hidden sm:block"
        />

        <div className="grid items-center gap-8 px-6 py-8 sm:px-10 sm:py-12 lg:grid-cols-12 lg:gap-10 lg:px-14 lg:py-14">
          {/* Left Editorial Column */}
          <div className="relative z-10 flex flex-col items-start lg:col-span-6">
            {jCfg?.isDemoCatalog ? (
              <span
                data-jv2-stagger
                className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-gold/50 bg-burgundy/80 px-3 py-1 text-[10px] font-semibold tracking-[0.2em] text-gold-light uppercase"
              >
                <Sparkles className="h-3 w-3 text-gold" aria-hidden="true" />
                <span>{copy.hero.demoBadge}</span>
              </span>
            ) : null}

            <p
              data-jv2-stagger
              className="text-[11px] font-semibold tracking-[0.28em] text-gold-light uppercase sm:text-xs"
            >
              {eyebrow}
            </p>

            <h1
              data-jv2-stagger
              className="font-display mt-3 text-[clamp(2.25rem,4.8vw,4.5rem)] leading-[1.06] font-normal tracking-[0.04em] text-gold-light uppercase"
            >
              {headline}
            </h1>

            <p
              data-jv2-stagger
              className="mt-5 max-w-xl text-sm leading-relaxed text-ivory/85 sm:text-base"
            >
              {subtitle}
            </p>

            <div data-jv2-stagger className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                href={buildCollectionHref("all", { isDemoMode })}
                className="inline-flex min-h-[48px] items-center gap-2.5 rounded-md bg-gold px-7 py-3 text-xs font-semibold tracking-[0.18em] text-charcoal uppercase shadow-md transition-colors hover:bg-gold-light"
              >
                <span>{copy.hero.cta}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-md border border-gold/55 bg-burgundy/75 px-6 py-3 text-xs font-semibold tracking-[0.16em] text-ivory uppercase transition-colors hover:border-gold-light hover:bg-burgundy"
              >
                <MessageCircle className="h-4 w-4 text-gold-light" aria-hidden="true" />
                <span>{copy.hero.secondaryCta}</span>
              </a>
            </div>
          </div>

          {/* Right Framed Bridal Jewellery Visual */}
          <div data-jv2-visual className="relative lg:col-span-6">
            <div className="relative mx-auto aspect-[4/3] w-full max-w-[600px] overflow-hidden rounded-xl border border-gold/45 bg-deep-burgundy shadow-2xl">
              <Image
                src={heroImage}
                alt={heroAlt}
                fill
                priority
                sizes="(max-width: 1024px) 92vw, 45vw"
                className="object-cover object-center"
              />
              <div
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-deep-burgundy/55 via-transparent to-transparent"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-center pb-3">
          <JewelleryFiligreeCrest className="opacity-85" />
        </div>
      </div>
    </section>
  );
}
