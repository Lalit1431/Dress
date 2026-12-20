"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { useBrand, usePackage } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref, buildProductHref } from "@/lib/routing/storefront-routes";
import { formatINR } from "@/lib/utils";
import type { Product } from "@/types";

export function JewelleryVaultHeroOverride() {
  const { brand } = useBrand();
  const { isDemoMode } = usePackage();
  return (
    <section
      data-override-slot="Hero"
      data-override-key="jewellery-vault-hero"
      className="border-gold/30 bg-ivory border-b py-14 sm:py-20"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <p className="text-burgundy text-[11px] font-semibold tracking-[0.28em] uppercase">
          Private Salon Vault · {brand.businessName}
        </p>
        <h1 className="font-display text-charcoal mt-3 max-w-3xl text-4xl leading-tight font-normal sm:text-5xl">
          Bespoke Bridal Polki &amp; Heritage Gold Suites
        </h1>
        <p className="text-muted-text mt-4 max-w-xl text-sm">{brand.description}</p>
        <Link
          href={buildCollectionHref("bridal-jewellery", { isDemoMode })}
          className="bg-burgundy text-ivory mt-6 inline-block px-6 py-3 text-xs font-medium tracking-[0.18em] uppercase"
        >
          View Bridal Vault
        </Link>
      </div>
    </section>
  );
}

export function JewelleryMinimalFooterOverride() {
  const { brand } = useBrand();
  return (
    <footer
      data-override-slot="Footer"
      data-override-key="jewellery-minimal-footer"
      className="border-gold/30 bg-deep-burgundy text-ivory border-t py-10"
    >
      <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-12">
        <p className="font-display text-sm tracking-[0.14em] uppercase">
          {brand.businessName}
        </p>
        <p className="text-gold-light text-xs">
          Private Concierge · {brand.contact.whatsappNumber}
        </p>
      </div>
    </footer>
  );
}

export function JewelleryHallmarkCardOverride(props: Record<string, unknown>) {
  const product = props.product as Product | undefined;
  const { brand } = useBrand();
  const { isDemoMode } = usePackage();
  if (!product) return null;

  return (
    <article
      data-override-slot="ProductCard"
      data-override-key="jewellery-hallmark-card"
      className="border-gold/45 flex flex-col border bg-white p-3 shadow-xs"
    >
      <Link href={buildProductHref(product.slug, { isDemoMode })} className="relative aspect-square w-full overflow-hidden bg-ivory-muted">
        <Image
          src={product.images[0]}
          alt={product.name}
          fill
          sizes="(max-width: 768px) 48vw, 24vw"
          className="object-cover object-center"
        />
      </Link>
      <div className="mt-3">
        <p className="text-burgundy text-[9px] font-semibold tracking-[0.2em] uppercase">
          {product.metalPurity ?? product.category}
        </p>
        <h3 className="font-display text-charcoal mt-1 text-sm">{product.name}</h3>
        <p className="text-charcoal mt-1 text-sm font-medium">
          {formatINR(product.price, brand.currency)}
        </p>
      </div>
    </article>
  );
}

export function JewelleryAtelierPdpOverride(props: Record<string, unknown>) {
  const product = props.product as Product | undefined;
  const { brand } = useBrand();
  if (!product) return null;

  return (
    <div
      data-override-slot="ProductDetailLayout"
      data-override-key="jewellery-atelier-pdp"
      className="border-gold/40 grid gap-8 border bg-white p-6 lg:grid-cols-12"
    >
      <div className="relative aspect-square overflow-hidden bg-ivory-muted lg:col-span-6">
        <Image
          src={product.images[0]}
          alt={product.name}
          fill
          sizes="(max-width: 1024px) 95vw, 45vw"
          className="object-cover object-center"
        />
      </div>
      <div className="flex flex-col justify-center lg:col-span-6">
        <span className="text-burgundy inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.22em] uppercase">
          <Sparkles className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
          <span>Atelier Concierge Edition · {product.code}</span>
        </span>
        <h1 className="font-display text-charcoal mt-2 text-3xl">{product.name}</h1>
        <p className="text-charcoal mt-3 text-xl font-medium">
          {formatINR(product.price, brand.currency)}
        </p>
        <p className="text-muted-text mt-4 text-sm">{product.shortDescription}</p>
      </div>
    </div>
  );
}
