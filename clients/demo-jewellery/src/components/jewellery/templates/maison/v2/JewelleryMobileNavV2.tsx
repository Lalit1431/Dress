"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, MessageCircle, Search, Sparkles } from "lucide-react";
import { useBrand, useFeatures } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useJewelleryLocale } from "@/components/jewellery/shared/JewelleryLocaleContext";
import { buildGeneralWhatsAppUrl, cn } from "@/lib/utils";

export function JewelleryMobileNavV2() {
  const pathname = usePathname();
  const { brand, isDemoMode } = useBrand();
  const { hasFeature } = useFeatures();
  const { openSearch } = useStore();
  const { copy } = useJewelleryLocale();
  const canSearch = hasFeature("productSearch");

  const whatsappUrl = buildGeneralWhatsAppUrl(undefined, {
    brandName: brand.businessName,
    whatsappDigits: brand.contact.whatsappDigits,
    defaultMessage: brand.contact.whatsappDefaultMessage,
  });

  return (
    <nav
      aria-label="Mobile jewellery navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-gold/35 bg-deep-burgundy/95 text-ivory backdrop-blur-md lg:hidden"
    >
      <div className="grid h-16 grid-cols-5 items-center px-1">
        <Link
          href="/"
          className={cn(
            "flex flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-wider uppercase",
            pathname === "/" ? "text-gold-light font-semibold" : "text-ivory/75"
          )}
        >
          <Home className="h-4 w-4" aria-hidden="true" />
          <span>{copy.nav.home}</span>
        </Link>

        <Link
          href={buildCollectionHref("all", { isDemoMode })}
          className={cn(
            "flex flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-wider uppercase",
            pathname.startsWith("/collections") ? "text-gold-light font-semibold" : "text-ivory/75"
          )}
        >
          <LayoutGrid className="h-4 w-4" aria-hidden="true" />
          <span>{copy.nav.collections}</span>
        </Link>

        {canSearch ? (
          <button
            type="button"
            onClick={openSearch}
            className="flex cursor-pointer flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-wider text-ivory/75 uppercase"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>{copy.nav.search}</span>
          </button>
        ) : (
          <Link
            href="/#jewellery-catalogue"
            className="flex flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-wider text-ivory/75 uppercase"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{copy.nav.instagramFeed}</span>
          </Link>
        )}

        <Link
          href="/#jewellery-craft"
          className="flex flex-col items-center justify-center gap-1 py-1 text-[10px] tracking-wider text-ivory/75 uppercase"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>{copy.nav.craftsmanship}</span>
        </Link>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-col items-center justify-center gap-1 py-1 text-[10px] font-semibold tracking-wider text-gold uppercase"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          <span>WhatsApp</span>
        </a>
      </div>
    </nav>
  );
}
