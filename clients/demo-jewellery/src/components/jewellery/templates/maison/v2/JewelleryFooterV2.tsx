"use client";

import React from "react";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { useBrand, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { InstagramIcon } from "@/components/shared/ui/Icons";
import { JewelleryFiligreeCrest } from "@/components/jewellery/shared/JewelleryFiligreeFrame";
import { useJewelleryLocale } from "@/components/jewellery/shared/JewelleryLocaleContext";
import { OverrideSlotRenderer } from "@/lib/templates/component-registry";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";

export function JewelleryFooterV2() {
  const { brand } = useBrand();
  const { categories } = usePlatform();
  const { isDemoMode } = usePackage();
  const { locale, copy } = useJewelleryLocale();

  const displayBrandName =
    locale === "mr" && brand.businessNameMr ? brand.businessNameMr : brand.businessName;
  const displayDesc =
    locale === "mr" && brand.descriptionMr ? brand.descriptionMr : brand.description;

  const whatsappUrl = buildGeneralWhatsAppUrl(undefined, {
    brandName: brand.businessName,
    whatsappDigits: brand.contact.whatsappDigits,
    defaultMessage: brand.contact.whatsappDefaultMessage,
  });

  return (
    <OverrideSlotRenderer
      slot="Footer"
      fallback={
        <footer className="border-t border-gold/35 bg-deep-burgundy pb-24 text-ivory lg:pb-10">
      <div className="mx-auto max-w-[1440px] px-4 pt-12 sm:px-6 lg:px-10">
        <div className="flex justify-center pb-8">
          <JewelleryFiligreeCrest className="opacity-75" />
        </div>

        <div className="grid gap-10 border-b border-gold/20 pb-10 md:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Link href="/" className="inline-block">
              <p className="font-display text-2xl tracking-[0.1em] text-gold-light uppercase">
                {displayBrandName}
              </p>
              <p className="mt-1 text-[10px] tracking-[0.28em] text-ivory/75 uppercase">
                {brand.logoTextBottom}
              </p>
            </Link>
            <p className="mt-4 max-w-md text-xs leading-relaxed text-ivory/75 sm:text-sm">
              {displayDesc}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a
                href={brand.social.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-gold/45 px-4 py-2 text-[11px] font-semibold tracking-wider text-gold-light uppercase hover:bg-gold hover:text-charcoal"
              >
                <InstagramIcon className="h-3.5 w-3.5" />
                <span>{copy.footer.instagramBtn}</span>
              </a>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-[11px] font-semibold tracking-wider text-charcoal uppercase hover:bg-gold-light"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copy.footer.whatsappBtn}</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-4">
            <p className="text-[11px] font-semibold tracking-[0.24em] text-gold-light uppercase">
              {copy.footer.collectionsHeading}
            </p>
            <ul className="mt-4 grid grid-cols-2 gap-2 text-xs text-ivory/80">
              {categories.map((cat) => (
                <li key={cat.slug}>
                  <Link href={buildCollectionHref(cat.slug, { isDemoMode })} className="hover:text-gold-light">
                    {locale === "mr" && cat.titleMr ? cat.titleMr : cat.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <p className="text-[11px] font-semibold tracking-[0.24em] text-gold-light uppercase">
              {copy.footer.connectHeading}
            </p>
            <ul className="mt-4 space-y-2 text-xs text-ivory/80">
              <li>{brand.social.instagramHandle}</li>
              <li>{brand.contact.locationLabel}</li>
              <li>{brand.contact.businessHours}</li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-3 pt-6 text-[11px] text-ivory/65 sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} {displayBrandName}. {copy.footer.rights}
          </p>
          {brand.homepage.jewelleryTemplate?.isDemoCatalog ? (
            <p>{copy.footer.demoNotice}</p>
          ) : null}
        </div>
      </div>
    </footer>
      }
    />
  );
}
