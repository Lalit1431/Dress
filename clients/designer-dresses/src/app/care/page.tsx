"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight, MessageCircle } from "lucide-react";
import { InstagramIcon } from "@/components/shared/ui/Icons";
import { useBrand, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";

function RuntimeCareView() {
  const searchParams = useSearchParams();
  const slug = (searchParams.get("slug") ?? "shipping-information").trim();
  const { brand } = useBrand();
  const { isDemoMode } = usePackage();
  const { policies, runtimeStatus, runtimeError } = usePlatform();
  const isLoadingTenant = runtimeStatus === "loading";
  const tenantError = runtimeError;

  if (isLoadingTenant && !isDemoMode) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="animate-pulse space-y-4">
          <div className="bg-ivory-muted h-6 w-1/3" />
          <div className="bg-ivory-muted h-10 w-2/3" />
          <div className="bg-ivory-muted h-32 w-full" />
        </div>
      </div>
    );
  }

  if (tenantError && !isDemoMode) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-20 text-center">
        <h1 className="font-display text-2xl text-charcoal">Unable to load page</h1>
        <p className="mt-2 text-sm text-muted-text">{tenantError}</p>
      </div>
    );
  }

  const page = policies[slug];
  if (!page) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col items-center justify-center px-6 py-20 text-center">
        <h1 className="font-display text-2xl text-charcoal">Policy not found</h1>
        <p className="mt-2 text-sm text-muted-text">
          The requested client care document is not available.
        </p>
        <Link
          href={buildCollectionHref("all", { isDemoMode })}
          className="mt-6 bg-burgundy px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-ivory hover:bg-deep-burgundy"
        >
          Browse Catalogue
        </Link>
      </div>
    );
  }

  const hasWhatsapp = Boolean(brand.contact.whatsappDigits?.trim());
  const whatsappUrl = hasWhatsapp
    ? buildGeneralWhatsAppUrl(undefined, {
        brandName: brand.businessName,
        whatsappDigits: brand.contact.whatsappDigits,
        defaultMessage: brand.contact.whatsappDefaultMessage,
      })
    : null;

  return (
    <div className="py-12 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <nav aria-label="Breadcrumb" className="text-muted-text mb-8 flex items-center gap-1.5 text-xs">
          <Link href="/" className="hover:text-burgundy">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="text-charcoal font-medium">{page.title}</span>
        </nav>

        <header className="border-gold/25 border-b pb-6">
          <p className="text-burgundy text-[11px] font-medium tracking-[0.28em] uppercase">
            {page.eyebrow}
          </p>
          <h1 className="font-display text-charcoal mt-2 text-3xl font-normal sm:text-4xl">
            {page.title}
          </h1>
          <p className="font-editorial text-muted-text mt-3 text-lg italic">{page.summary}</p>
          {page.notice ? (
            <div className="border-gold/40 text-burgundy mt-4 border bg-white px-4 py-3 text-xs">
              {page.notice}
            </div>
          ) : null}
        </header>

        <div className="mt-8 space-y-8">
          {page.sections.map((section) => (
            <section key={section.heading}>
              <h2 className="font-display text-charcoal text-xl">{section.heading}</h2>
              <div className="text-muted-text mt-3 space-y-3 text-sm leading-relaxed">
                {section.body.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}

          {slug === "size-guide" ? (
            <div className="border-gold/30 overflow-x-auto border bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-gold/25 bg-ivory-muted text-burgundy border-b text-[10px] tracking-[0.2em] uppercase">
                  <tr>
                    <th className="px-4 py-3">Size</th>
                    <th className="px-4 py-3">Bust (in)</th>
                    <th className="px-4 py-3">Waist (in)</th>
                    <th className="px-4 py-3">Hip (in)</th>
                  </tr>
                </thead>
                <tbody className="divide-gold/15 text-charcoal divide-y">
                  <tr>
                    <td className="px-4 py-3 font-medium">XS</td>
                    <td className="px-4 py-3">32</td>
                    <td className="px-4 py-3">26</td>
                    <td className="px-4 py-3">35</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium">S</td>
                    <td className="px-4 py-3">34</td>
                    <td className="px-4 py-3">28</td>
                    <td className="px-4 py-3">37</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium">M</td>
                    <td className="px-4 py-3">36</td>
                    <td className="px-4 py-3">30</td>
                    <td className="px-4 py-3">39</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium">L</td>
                    <td className="px-4 py-3">38</td>
                    <td className="px-4 py-3">32</td>
                    <td className="px-4 py-3">41</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium">XL</td>
                    <td className="px-4 py-3">40</td>
                    <td className="px-4 py-3">34</td>
                    <td className="px-4 py-3">43</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : null}
        </div>

        {(whatsappUrl || brand.social.instagramUrl) && (
          <div className="border-gold/25 mt-12 flex flex-wrap items-center gap-4 border-t pt-8">
            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-burgundy text-ivory hover:bg-deep-burgundy inline-flex items-center gap-2 px-6 py-3 text-xs font-medium tracking-[0.18em] uppercase"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>WhatsApp Assistance</span>
              </a>
            ) : null}
            {brand.social.instagramUrl ? (
              <a
                href={brand.social.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="border-charcoal/25 text-charcoal hover:border-burgundy hover:text-burgundy inline-flex items-center gap-2 border px-6 py-3 text-xs font-medium tracking-[0.18em] uppercase"
              >
                <InstagramIcon className="h-4 w-4" />
                <span>{brand.social.instagramHandle || "Instagram"}</span>
              </a>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

export default function RuntimeCarePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <div className="bg-ivory-muted h-64 w-full animate-pulse" />
        </div>
      }
    >
      <RuntimeCareView />
    </Suspense>
  );
}
