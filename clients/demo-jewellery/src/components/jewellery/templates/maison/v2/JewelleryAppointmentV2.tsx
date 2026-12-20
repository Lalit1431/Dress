"use client";

import React from "react";
import { Clock, MapPin, MessageCircle } from "lucide-react";
import { useBrand } from "@/components/shared/providers/PlatformProvider";
import { InstagramIcon } from "@/components/shared/ui/Icons";
import { useJewelleryLocale } from "@/components/jewellery/shared/JewelleryLocaleContext";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";

export function JewelleryAppointmentV2() {
  const { brand } = useBrand();
  const { copy } = useJewelleryLocale();

  const whatsappUrl = buildGeneralWhatsAppUrl(undefined, {
    brandName: brand.businessName,
    whatsappDigits: brand.contact.whatsappDigits,
    defaultMessage: brand.contact.whatsappDefaultMessage,
  });

  return (
    <section
      id="jewellery-appointments"
      aria-label={copy.appointments.title}
      className="bg-[#F5EBDD] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="grid items-center gap-8 rounded-2xl border border-gold/45 bg-white p-6 shadow-xs sm:p-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="text-[11px] font-semibold tracking-[0.28em] text-burgundy uppercase">
              {copy.appointments.eyebrow}
            </p>
            <h2 className="font-display mt-2 text-3xl font-normal text-charcoal sm:text-4xl">
              {copy.appointments.title}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#5C4B4E] sm:text-base">
              {copy.appointments.description}
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-md bg-burgundy px-6 py-2.5 text-xs font-semibold tracking-[0.14em] text-ivory uppercase transition-colors hover:bg-burgundy"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>{copy.appointments.bookWhatsapp}</span>
              </a>
              <a
                href={brand.social.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-md border border-gold bg-ivory px-6 py-2.5 text-xs font-semibold tracking-[0.14em] text-burgundy uppercase transition-colors hover:bg-burgundy hover:text-ivory"
              >
                <InstagramIcon className="h-4 w-4" />
                <span>{copy.appointments.followInstagram}</span>
              </a>
            </div>
          </div>

          <div className="grid gap-4 lg:col-span-5">
            <div className="flex items-start gap-3 rounded-xl border border-gold/35 bg-ivory p-4">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-burgundy" aria-hidden="true" />
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-burgundy uppercase">
                  {copy.appointments.locationLabel}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-charcoal">
                  {brand.contact.address || brand.contact.locationLabel}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-gold/35 bg-ivory p-4">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-burgundy" aria-hidden="true" />
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-burgundy uppercase">
                  {copy.appointments.hoursLabel}
                </p>
                <p className="mt-1 text-xs text-charcoal">{brand.contact.businessHours}</p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-gold/35 bg-ivory p-4">
              <InstagramIcon className="mt-0.5 h-4 w-4 shrink-0 text-burgundy" />
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-burgundy uppercase">
                  {copy.appointments.instagramLabel}
                </p>
                <p className="mt-1 text-xs text-charcoal">{brand.social.instagramHandle}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
