"use client";

import React from "react";
import { MessageCircle } from "lucide-react";
import { useBrand } from "@/components/shared/providers/PlatformProvider";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";

export function WhatsAppButton() {
  const { brand } = useBrand();
  if (!brand.contact.whatsappDigits) {
    return null;
  }
  const url = buildGeneralWhatsAppUrl(undefined, {
    brandName: brand.businessName,
    whatsappDigits: brand.contact.whatsappDigits,
    defaultMessage: brand.contact.whatsappDefaultMessage,
  });

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Chat with ${brand.businessName} on WhatsApp`}
      className="group border-gold/50 bg-deep-burgundy text-ivory hover:border-gold hover:bg-burgundy fixed right-4 bottom-20 z-40 flex items-center gap-2.5 rounded-full border px-4 py-3 shadow-[0_14px_34px_-10px_rgba(36,33,36,0.45)] transition-all duration-300 hover:-translate-y-0.5 lg:right-7 lg:bottom-7"
    >
      <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
        <span className="bg-gold absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" />
        <span className="bg-gold relative inline-flex h-2.5 w-2.5 rounded-full" />
      </span>
      <MessageCircle className="text-gold-light h-4 w-4" strokeWidth={1.8} />
      <span className="hidden text-[11px] font-medium tracking-[0.18em] uppercase sm:inline">
        WhatsApp Concierge
      </span>
    </a>
  );
}
