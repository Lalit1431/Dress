"use client";

import React, { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { useBrand, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { BasicHeroSection } from "@/components/shared/basic/BasicHeroSection";
import { ProductCard } from "@/components/shared/product/ProductCard";
import { CategoryImageFrame } from "@/components/shared/ui/CategoryImageFrame";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";

export function BasicHomepage() {
  const { brand } = useBrand();
  const { isDemoMode } = usePackage();
  const {
    categories,
    products,
    homepageProducts,
    homepageProductsStatus,
    homepageProductsError,
    ensureHomepageProducts,
  } = usePlatform();

  useEffect(() => {
    if (isDemoMode) return;
    void ensureHomepageProducts();
  }, [isDemoMode, ensureHomepageProducts]);

  const sourceProducts = isDemoMode ? products : homepageProducts;
  const featuredProducts = sourceProducts.slice(0, 8);
  const hasWhatsapp = Boolean(brand.contact.whatsappDigits?.trim());
  const whatsappUrl = hasWhatsapp
    ? buildGeneralWhatsAppUrl(undefined, {
        brandName: brand.businessName,
        whatsappDigits: brand.contact.whatsappDigits,
        defaultMessage: brand.contact.whatsappDefaultMessage,
      })
    : null;

  return (
    <div data-package-view="starter">
      {/* 1. Standard Professional Hero Banner */}
      <BasicHeroSection />

      {/* 2. Clean Category Navigation Grid */}
      <section aria-label="Shop by Category" className="border-b border-gold/20 bg-white py-14 sm:py-16">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-burgundy">
                Collections
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-normal text-charcoal sm:text-3xl">
                Browse Categories
              </h2>
            </div>
            <Link
              href={buildCollectionHref("all", { isDemoMode })}
              className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.18em] text-burgundy hover:underline"
            >
              <span>View Full Catalogue</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {categories.length === 0 ? (
            <div className="mt-8 rounded-xl border border-dashed border-gold/40 bg-ivory py-10 text-center text-sm text-muted-text">
              No categories published yet.
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {categories.slice(0, 8).map((cat) => (
                <Link
                  key={cat.slug}
                  href={buildCollectionHref(cat.slug, { isDemoMode })}
                  className="group overflow-hidden border border-gold/25 bg-ivory transition-colors hover:border-burgundy"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-ivory-muted">
                    <CategoryImageFrame
                      src={cat.image}
                      alt={cat.title}
                      sizes="(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 24vw"
                      className="object-cover object-top transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-3.5 sm:p-4">
                    <h3 className="font-display text-base text-charcoal group-hover:text-burgundy">
                      {cat.title}
                    </h3>
                    <p className="mt-1 line-clamp-1 text-xs text-muted-text">{cat.subtitle}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 3. Standard Product Catalogue Showcase */}
      <section aria-label="Featured Product Catalogue" className="border-b border-gold/20 bg-ivory py-14 sm:py-16">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-burgundy">
                Catalogue
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-normal text-charcoal sm:text-3xl">
                Featured Collection
              </h2>
            </div>
            <Link
              href={buildCollectionHref("all", { isDemoMode })}
              className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.18em] text-burgundy hover:underline"
            >
              <span>All {sourceProducts.length} Products</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {!isDemoMode && homepageProductsStatus === "loading" && featuredProducts.length === 0 ? (
            <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="aspect-[3/4] animate-pulse rounded-xl bg-white" />
              ))}
            </div>
          ) : !isDemoMode && homepageProductsStatus === "error" && featuredProducts.length === 0 ? (
            <div className="mt-8 rounded-xl border border-dashed border-burgundy/40 bg-white py-12 text-center text-sm text-muted-text">
              <p>{homepageProductsError || "Unable to load featured products."}</p>
              <button
                type="button"
                onClick={() => void ensureHomepageProducts(true)}
                className="mt-4 cursor-pointer rounded-md bg-burgundy px-5 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-ivory hover:bg-deep-burgundy"
              >
                Retry
              </button>
            </div>
          ) : featuredProducts.length === 0 ? (
            <div className="mt-8 rounded-xl border border-dashed border-gold/50 bg-white py-12 text-center text-sm text-muted-text">
              No featured products available yet.
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 lg:grid-cols-4">
              {featuredProducts.map((product, idx) => (
                <ProductCard key={product.id} product={product} index={idx} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. About Us Section */}
      {(isDemoMode || brand.homepage.about.paragraphs.length > 0) && (
        <section aria-label="About Our Brand" className="border-b border-gold/20 bg-white py-14 sm:py-16">
          <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
            <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-5">
                <div className="relative aspect-[4/3] w-full overflow-hidden border border-gold/25 bg-ivory-muted">
                  <Image
                    src={brand.homepage.about.image}
                    alt={brand.homepage.about.imageAlt}
                    fill
                    sizes="(max-width: 1024px) 92vw, 40vw"
                    className="object-cover object-center"
                  />
                </div>
              </div>
              <div className="lg:col-span-7">
                <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-burgundy">
                  About Us
                </p>
                <h2 className="mt-2 font-display text-2xl font-normal text-charcoal sm:text-3xl">
                  {brand.businessName}
                </h2>
                <div className="mt-4 space-y-3 text-sm leading-relaxed text-muted-text">
                  {brand.homepage.about.paragraphs.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                </div>
                <div className="mt-6">
                  <Link
                    href="/about"
                    className="inline-flex items-center gap-2 border border-charcoal/25 px-5 py-2.5 text-xs font-medium uppercase tracking-[0.18em] text-charcoal transition-colors hover:border-burgundy hover:text-burgundy"
                  >
                    <span>Read More About Us</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 5. Contact & WhatsApp Desk */}
      <section aria-label="Contact Us" className="bg-ivory py-14 sm:py-16">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
          <div className="grid gap-8 border border-gold/30 bg-white p-6 sm:p-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-burgundy">
                Get in Touch
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-normal text-charcoal sm:text-3xl">
                Questions, Custom Sizing or Orders?
              </h2>
              <p className="mt-2 max-w-xl text-sm text-muted-text">
                Reach {brand.businessName} directly via WhatsApp, phone or email for availability and personal assistance.
              </p>
              <div className="mt-5 grid gap-3 text-xs text-charcoal sm:grid-cols-3">
                {brand.contact.phoneNumber ? (
                  <div className="flex items-center gap-2">
                    <Phone className="h-4 w-4 shrink-0 text-burgundy" aria-hidden="true" />
                    <span>{brand.contact.phoneNumber}</span>
                  </div>
                ) : null}
                {brand.contact.email ? (
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 shrink-0 text-burgundy" aria-hidden="true" />
                    <span className="truncate">{brand.contact.email}</span>
                  </div>
                ) : null}
                {brand.contact.locationLabel ? (
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 shrink-0 text-burgundy" aria-hidden="true" />
                    <span>{brand.contact.locationLabel}</span>
                  </div>
                ) : null}
              </div>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:col-span-5 lg:justify-end">
              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 bg-burgundy px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-deep-burgundy"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>WhatsApp Enquiry</span>
                </a>
              ) : null}
              <Link
                href="/contact"
                className="inline-flex items-center justify-center gap-2 border border-charcoal/25 px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-charcoal transition-colors hover:border-burgundy hover:text-burgundy"
              >
                <span>Contact Page</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
