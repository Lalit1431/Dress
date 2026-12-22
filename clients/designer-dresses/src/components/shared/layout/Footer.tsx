"use client";

import React from "react";
import Link from "next/link";
import { MessageCircle, Globe, ArrowUpRight } from "lucide-react";
import { InstagramIcon } from "@/components/shared/ui/Icons";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand, useFeatures, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { OverrideSlotRenderer } from "@/lib/templates/component-registry";
import { buildCareHref, buildCollectionHref } from "@/lib/routing/storefront-routes";

export function Footer() {
  const { openResellerModal } = useStore();
  const { brand } = useBrand();
  const { hasFeature } = useFeatures();
  const { isDemoMode } = usePackage();
  const { categories } = usePlatform();

  const shopLinks =
    categories.length > 0
      ? categories.slice(0, 4).map((c) => ({
          label: c.title,
          href: buildCollectionHref(c.slug, { isDemoMode }),
        }))
      : isDemoMode
        ? [
            { label: "Lehengas", href: buildCollectionHref("lehengas", { isDemoMode }) },
            { label: "Sarees", href: buildCollectionHref("sarees", { isDemoMode }) },
            { label: "Designer Gowns", href: buildCollectionHref("designer-gowns", { isDemoMode }) },
            { label: "Wedding Collection", href: buildCollectionHref("wedding-wear", { isDemoMode }) },
          ]
        : [];

  const canReseller = hasFeature("resellerEnquiries");
  const hasWhatsapp = Boolean(brand.contact.whatsappDigits?.trim());
  const generalWhatsappUrl = hasWhatsapp
    ? buildGeneralWhatsAppUrl(undefined, {
        brandName: brand.businessName,
        whatsappDigits: brand.contact.whatsappDigits,
        defaultMessage: brand.contact.whatsappDefaultMessage,
      })
    : null;

  return (
    <OverrideSlotRenderer
      slot="Footer"
      fallback={
        <footer className="border-gold/30 bg-deep-burgundy text-ivory border-t pb-24 lg:pb-12">
      <div className="mx-auto max-w-[1440px] px-4 pt-16 sm:px-6 lg:px-12 lg:pt-20">
        <div className="border-gold/25 grid gap-10 border-b pb-14 md:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          {/* Brand Column */}
          <div className="lg:col-span-4 lg:pr-8">
            <Link href="/" className="inline-block">
              <p className="font-display text-ivory text-2xl tracking-[0.1em]">
                {brand.logoTextTop}
              </p>
              <p className="text-gold mt-1 flex items-center gap-2 text-[10px] font-medium tracking-[0.36em] uppercase">
                <span className="bg-gold/70 h-px w-5" aria-hidden="true" />
                {brand.logoTextBottom}
              </p>
            </Link>
            <p className="text-ivory/75 mt-5 max-w-sm text-xs leading-relaxed sm:text-sm">
              {brand.description}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {brand.social.instagramUrl ? (
                <a
                  href={brand.social.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="border-gold/40 text-ivory hover:border-gold hover:bg-gold hover:text-deep-burgundy inline-flex items-center gap-2 border px-4 py-2 text-[11px] tracking-[0.18em] uppercase transition-colors"
                >
                  <InstagramIcon className="h-3.5 w-3.5" />
                  <span>Instagram</span>
                </a>
              ) : null}
              {generalWhatsappUrl ? (
                <a
                  href={generalWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="border-gold/40 text-ivory hover:border-gold hover:bg-gold hover:text-deep-burgundy inline-flex items-center gap-2 border px-4 py-2 text-[11px] tracking-[0.18em] uppercase transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
              ) : null}
            </div>

            {(brand.contact.locationLabel || brand.contact.whatsappNumber) ? (
              <div className="text-gold-light/90 mt-6 flex items-center gap-2 text-[11px]">
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {[brand.contact.locationLabel, brand.contact.whatsappNumber]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
            ) : null}
          </div>

          {/* Shop */}
          <div className="lg:col-span-2">
            <h3 className="text-gold text-[11px] font-semibold tracking-[0.24em] uppercase">
              Shop
            </h3>
            <ul className="text-ivory/80 mt-4 space-y-2.5 text-xs">
              <li>
                <Link
                  href={buildCollectionHref("new-arrivals", { isDemoMode })}
                  className="hover:text-gold-light transition-colors"
                >
                  New Arrivals
                </Link>
              </li>
              {shopLinks.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="hover:text-gold-light transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Customer Care */}
          <div className="lg:col-span-2">
            <h3 className="text-gold text-[11px] font-semibold tracking-[0.24em] uppercase">
              Customer Care
            </h3>
            <ul className="text-ivory/80 mt-4 space-y-2.5 text-xs">
              <li>
                <Link href="/about" className="hover:text-gold-light transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-gold-light transition-colors">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link
                  href={buildCareHref("shipping-information", { isDemoMode })}
                  className="hover:text-gold-light transition-colors"
                >
                  Shipping Information
                </Link>
              </li>
              <li>
                <Link
                  href={buildCareHref("return-policy", { isDemoMode })}
                  className="hover:text-gold-light transition-colors"
                >
                  Return Policy
                </Link>
              </li>
              <li>
                <Link
                  href={buildCareHref("size-guide", { isDemoMode })}
                  className="hover:text-gold-light transition-colors"
                >
                  Size Guide
                </Link>
              </li>
              <li>
                <Link
                  href={buildCareHref("faqs", { isDemoMode })}
                  className="hover:text-gold-light transition-colors"
                >
                  FAQs
                </Link>
              </li>
            </ul>
          </div>

          {/* Business */}
          <div className="lg:col-span-2">
            <h3 className="text-gold text-[11px] font-semibold tracking-[0.24em] uppercase">
              {canReseller ? "Business" : "Connect"}
            </h3>
            <ul className="text-ivory/80 mt-4 space-y-2.5 text-xs">
              {canReseller ? (
                <>
                  <li>
                    <Link href="/#wholesale" className="hover:text-gold-light transition-colors">
                      Wholesale Enquiries
                    </Link>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={openResellerModal}
                      className="hover:text-gold-light inline-flex cursor-pointer items-center gap-1 text-left transition-colors"
                    >
                      <span>Become a Reseller</span>
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </li>
                </>
              ) : null}
              {isDemoMode ? (
                <li>
                  <Link href="/demo/pricing" className="hover:text-gold-light transition-colors">
                    Compare Website Packages
                  </Link>
                </li>
              ) : null}
            </ul>
          </div>

          {/* Legal */}
          <div className="lg:col-span-2">
            <h3 className="text-gold text-[11px] font-semibold tracking-[0.24em] uppercase">
              Legal
            </h3>
            <ul className="text-ivory/80 mt-4 space-y-2.5 text-xs">
              <li>
                <Link
                  href={buildCareHref("privacy-policy", { isDemoMode })}
                  className="hover:text-gold-light transition-colors"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href={buildCareHref("terms-and-conditions", { isDemoMode })}
                  className="hover:text-gold-light transition-colors"
                >
                  Terms and Conditions
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright & Prototype Note */}
        <div className="text-ivory/65 flex flex-col justify-between gap-4 pt-8 text-[11px] sm:flex-row sm:items-center">
          <p>
            © {brand.businessName}. All rights reserved. {brand.social.instagramHandle}
          </p>
          {isDemoMode && brand.demoDisclaimer ? (
            <p className="max-w-lg sm:text-right">{brand.demoDisclaimer}</p>
          ) : null}
        </div>
      </div>
    </footer>
      }
    />
  );
}
