"use client";

import React, { Suspense, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight, MessageCircle } from "lucide-react";
import { useBrand, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";

function RuntimeCareView() {
  const searchParams = useSearchParams();
  const slug = searchParams.get("slug")?.trim() || "shipping-information";

  const { policies, isDemoMode } = usePlatform();
  const { brand } = useBrand();
  const page = policies[slug];

  useEffect(() => {
    if (page?.title) {
      document.title = `${page.title} | ${brand.businessName}`;
    }
  }, [page?.title, brand.businessName]);

  if (!page) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col items-center justify-center px-6 py-20 text-center">
        <h1 className="font-display text-2xl text-charcoal">Policy not found</h1>
        <p className="mt-2 text-sm text-muted-text">
          The requested client care page is unavailable.
        </p>
        <Link
          href={buildCollectionHref("all", { isDemoMode })}
          className="mt-6 rounded-md bg-burgundy px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-ivory hover:bg-deep-burgundy"
        >
          Return to Store
        </Link>
      </div>
    );
  }

  const whatsappHref = buildGeneralWhatsAppUrl(
    `Hello ${brand.businessName}, I have a question regarding ${page.title}.`,
    {
      brandName: brand.businessName,
      whatsappDigits: brand.contact.whatsappDigits,
      defaultMessage: brand.contact.whatsappDefaultMessage,
    }
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <nav aria-label="Breadcrumb" className="text-muted-text mb-6 flex items-center gap-1.5 text-xs">
        <Link href="/" className="hover:text-burgundy">
          Home
        </Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="text-charcoal font-medium">{page.title}</span>
      </nav>

      <header className="border-b border-gold/25 pb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-burgundy">
          {page.eyebrow}
        </p>
        <h1 className="font-display mt-2 text-3xl font-normal text-charcoal sm:text-4xl">
          {page.title}
        </h1>
        <p className="text-muted-text mt-3 text-sm leading-relaxed">{page.summary}</p>
      </header>

      <div className="mt-8 space-y-8">
        {page.sections.map((section) => (
          <section key={section.heading} className="space-y-3">
            <h2 className="font-display text-xl text-charcoal">{section.heading}</h2>
            {section.body.map((p, idx) => (
              <p key={idx} className="text-sm leading-relaxed text-muted-text">
                {p}
              </p>
            ))}
          </section>
        ))}
      </div>

      {brand.contact.whatsappDigits ? (
        <div className="mt-10 rounded-xl border border-gold/35 bg-white p-6">
          <p className="text-sm font-medium text-charcoal">Need personalized assistance?</p>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-2 rounded-md bg-burgundy px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-ivory hover:bg-deep-burgundy"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>Chat on WhatsApp</span>
          </a>
        </div>
      ) : null}
    </div>
  );
}

export default function RuntimeCarePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-muted-text">
          Loading client care information...
        </div>
      }
    >
      <RuntimeCareView />
    </Suspense>
  );
}
