"use client";

import React from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { useBrand, usePackage } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";

export function FashionEditorialHeaderOverride() {
  const { brand } = useBrand();
  const { isDemoMode } = usePackage();
  return (
    <header
      data-override-slot="Header"
      data-override-key="fashion-minimal-header"
      className="border-gold/30 bg-ivory sticky top-0 z-40 border-b backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-[1440px] items-center justify-between px-4 py-4 sm:px-6 lg:px-12">
        <Link href="/" className="font-display text-charcoal text-lg tracking-[0.14em] uppercase">
          {brand.logoTextTop}
        </Link>
        <nav aria-label="Override navigation" className="flex items-center gap-6 text-xs uppercase tracking-[0.18em]">
          <Link href={buildCollectionHref("all", { isDemoMode })} className="hover:text-burgundy">
            Collections
          </Link>
          <Link href="/about" className="hover:text-burgundy">
            Story
          </Link>
          <Link href="/contact" className="hover:text-burgundy">
            Contact
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function FashionSignatureHeroOverride() {
  const { brand } = useBrand();
  const { isDemoMode } = usePackage();
  return (
    <section
      data-override-slot="Hero"
      data-override-key="fashion-royal-hero"
      className="border-gold/30 bg-deep-burgundy text-ivory border-b py-16 sm:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-4 text-center sm:px-6 lg:px-12">
        <p className="text-gold-light text-[11px] font-semibold tracking-[0.3em] uppercase">
          Bespoke Editorial Hero · {brand.shortName}
        </p>
        <h1 className="font-display mt-4 text-4xl font-normal sm:text-6xl">
          {brand.tagline}
        </h1>
        <p className="text-ivory/80 mx-auto mt-4 max-w-2xl text-sm">
          {brand.description}
        </p>
        <div className="mt-8">
          <Link
            href={buildCollectionHref("all", { isDemoMode })}
            className="bg-gold text-deep-burgundy inline-block px-7 py-3 text-xs font-semibold tracking-[0.2em] uppercase"
          >
            Explore Custom Showcase
          </Link>
        </div>
      </div>
    </section>
  );
}

export function FashionSubtleHeroMotionOverride() {
  return (
    <div
      data-override-slot="HeroAnimation"
      data-override-key="fashion-subtle-motion"
      className="text-gold inline-flex items-center gap-2 text-[10px] font-semibold tracking-[0.24em] uppercase"
    >
      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Signature Couture Motion Profile</span>
    </div>
  );
}
