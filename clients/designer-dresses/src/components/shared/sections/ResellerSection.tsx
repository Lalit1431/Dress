"use client";

import React from "react";
import Image from "next/image";
import { Check, MessageCircle, ArrowRight } from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand } from "@/components/shared/providers/PlatformProvider";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";
import { Button } from "@/components/shared/ui/Button";
import { EditorialReveal } from "@/components/shared/ui/MotionPrimitives";

const wholesaleFashionHighlights = [
  "Wholesale Clothing Enquiries",
  "Reseller Opportunities",
  "Designer Ethnic Collections",
  "Bulk Order Enquiries",
  "Worldwide Shipping",
];

const wholesaleJewelleryHighlights = [
  "Wholesale & Bridal Vault Enquiries",
  "Jewellery Reseller Partnerships",
  "22K Gold, Diamond & Fashion Lines",
  "Bulk Festive & Trousseau Orders",
  "Insured Worldwide Dispatch",
];

export function ResellerSection() {
  const { openResellerModal } = useStore();
  const { brand } = useBrand();

  const wholesaleHighlights =
    brand.industry === "jewellery"
      ? wholesaleJewelleryHighlights
      : wholesaleFashionHighlights;

  const hasWhatsapp = Boolean(brand.contact.whatsappDigits?.trim());
  const wholesaleWhatsAppUrl = hasWhatsapp
    ? buildGeneralWhatsAppUrl(
        `Hello ${brand.businessName}, I would like to enquire about Wholesale & Reseller opportunities.`,
        {
          brandName: brand.businessName,
          whatsappDigits: brand.contact.whatsappDigits,
        }
      )
    : null;

  return (
    <section
      id="wholesale"
      aria-label="Wholesale and Reseller Opportunities"
      className="border-gold/30 bg-deep-burgundy text-ivory border-y py-16 sm:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-16">
          {/* Left Copy */}
          <EditorialReveal className="lg:col-span-6">
            <div className="flex items-center gap-3">
              <span className="bg-gold h-px w-8" aria-hidden="true" />
              <p className="text-gold-light text-[11px] font-medium tracking-[0.28em] uppercase">
                B2B · Boutiques · Global Partners
              </p>
            </div>

            <h2 className="font-display text-ivory mt-4 text-3xl leading-[1.12] font-normal sm:text-4xl lg:text-[3rem]">
              Let&apos;s Grow in Style,{" "}
              <span className="font-editorial text-gold-light italic">Together.</span>
            </h2>

            <p className="text-ivory/80 mt-4 max-w-xl text-sm leading-relaxed sm:text-base">
              Discover wholesale designer collections and business opportunities with{" "}
              {brand.businessName}.
            </p>

            <ul className="mt-7 grid gap-3 sm:grid-cols-2">
              {wholesaleHighlights.map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-xs sm:text-sm">
                  <span className="border-gold/50 bg-burgundy text-gold-light flex h-5 w-5 shrink-0 items-center justify-center rounded-full border">
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </span>
                  <span className="text-ivory/90">{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
              <Button type="button" variant="gold" size="lg" onClick={openResellerModal}>
                <span>Become a Reseller</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              {wholesaleWhatsAppUrl ? (
                <Button asChild variant="ivoryOutline" size="lg">
                  <a href={wholesaleWhatsAppUrl} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Contact on WhatsApp</span>
                  </a>
                </Button>
              ) : null}
            </div>
          </EditorialReveal>

          {/* Right Framed Imagery */}
          <EditorialReveal delay={0.1} className="lg:col-span-6">
            <div className="relative mx-auto max-w-lg lg:mr-0 lg:ml-auto">
              <div className="border-gold/40 border p-2.5 sm:p-3.5">
                <div className="bg-burgundy relative aspect-[3/4] w-full overflow-hidden">
                  <Image
                    src={
                      brand.industry === "jewellery"
                        ? brand.homepage.jewelleryTemplate?.atelierBannerImage ||
                          "/images/jewellery/atelier-craft-banner.jpg"
                        : "/images/editorial/wholesale-atelier.jpg"
                    }
                    alt={
                      brand.industry === "jewellery"
                        ? `${brand.businessName} jewellery wholesale and bridal showcase`
                        : "Curated Indian ethnic designer couture collection for wholesale and boutique partners"
                    }
                    fill
                    sizes="(max-width: 1024px) 92vw, 42vw"
                    className="object-cover object-top"
                  />
                </div>
              </div>
              <div className="border-gold/30 text-gold-light mt-4 flex items-center justify-between border-t pt-3 text-[11px] tracking-[0.2em] uppercase">
                <span>Worldwide Retail &amp; Boutique Dispatch</span>
                <span>Wholesale Desk</span>
              </div>
            </div>
          </EditorialReveal>
        </div>
      </div>
    </section>
  );
}
