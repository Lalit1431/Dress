"use client";

import React, { useState } from "react";
import { CheckCircle2, Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { useBrand, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";
import { InstagramIcon } from "@/components/shared/ui/Icons";

export default function ContactPage() {
  const { brand } = useBrand();
  const { isDemoMode } = usePackage();
  const { runtimeStatus } = usePlatform();
  const isLoadingTenant = runtimeStatus === "loading";
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  if (isLoadingTenant && !isDemoMode) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-12">
        <div className="bg-ivory-muted h-72 w-full animate-pulse" />
      </div>
    );
  }

  const hasWhatsapp = Boolean(brand.contact.whatsappDigits?.trim());
  const whatsappUrl = hasWhatsapp
    ? buildGeneralWhatsAppUrl(
        message.trim()
          ? `Hello ${brand.businessName}, my name is ${name || "a client"} (${phone || "N/A"}). ${message}`
          : undefined,
        {
          brandName: brand.businessName,
          whatsappDigits: brand.contact.whatsappDigits,
          defaultMessage: brand.contact.whatsappDefaultMessage,
        }
      )
    : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !message.trim()) return;
    setSubmitted(true);
  };

  return (
    <div className="py-12 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <header className="max-w-2xl border-b border-gold/25 pb-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-burgundy">
            Concierge & Support
          </p>
          <h1 className="mt-2 font-display text-3xl font-normal text-charcoal sm:text-4xl lg:text-5xl">
            Contact {brand.businessName}
          </h1>
          <p className="mt-3 font-editorial text-lg italic text-muted-text">
            Reach out for product availability, custom sizing, worldwide dispatch or boutique enquiries.
          </p>
        </header>

        <div className="mt-10 grid gap-10 lg:grid-cols-12">
          {/* Contact Channels */}
          <div className="space-y-6 lg:col-span-5">
            <div className="border border-gold/25 bg-white p-6">
              <h2 className="font-display text-xl text-charcoal">Direct Channels</h2>
              <dl className="mt-5 space-y-4 text-sm">
                {(brand.contact.whatsappNumber || brand.contact.phoneNumber) ? (
                  <div className="flex items-start gap-3">
                    <Phone className="mt-0.5 h-4 w-4 shrink-0 text-burgundy" aria-hidden="true" />
                    <div>
                      <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-text">
                        Phone & WhatsApp
                      </dt>
                      <dd className="mt-0.5 text-charcoal">
                        {brand.contact.whatsappNumber || brand.contact.phoneNumber}
                      </dd>
                    </div>
                  </div>
                ) : null}
                {brand.contact.email ? (
                  <div className="flex items-start gap-3">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-burgundy" aria-hidden="true" />
                    <div>
                      <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-text">
                        Email
                      </dt>
                      <dd className="mt-0.5 text-charcoal">{brand.contact.email}</dd>
                    </div>
                  </div>
                ) : null}
                {brand.contact.address ? (
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-burgundy" aria-hidden="true" />
                    <div>
                      <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-text">
                        Address
                      </dt>
                      <dd className="mt-0.5 text-charcoal">{brand.contact.address}</dd>
                    </div>
                  </div>
                ) : null}
                {brand.contact.businessHours ? (
                  <div className="flex items-start gap-3">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-burgundy" aria-hidden="true" />
                    <div>
                      <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-text">
                        Hours
                      </dt>
                      <dd className="mt-0.5 text-charcoal">{brand.contact.businessHours}</dd>
                    </div>
                  </div>
                ) : null}
              </dl>

              {(whatsappUrl || brand.social.instagramUrl) && (
                <div className="mt-6 flex flex-wrap gap-3 border-t border-gold/20 pt-5">
                  {whatsappUrl ? (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 bg-burgundy px-5 py-2.5 text-xs font-medium uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-deep-burgundy"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      <span>WhatsApp Now</span>
                    </a>
                  ) : null}
                  {brand.social.instagramUrl ? (
                    <a
                      href={brand.social.instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 border border-charcoal/25 px-5 py-2.5 text-xs font-medium uppercase tracking-[0.18em] text-charcoal transition-colors hover:border-burgundy hover:text-burgundy"
                    >
                      <InstagramIcon className="h-4 w-4" />
                      <span>{brand.social.instagramHandle || "Instagram"}</span>
                    </a>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          {/* Enquiry Form */}
          <div className="lg:col-span-7">
            <div className="border border-gold/25 bg-white p-6 sm:p-8">
              <h2 className="font-display text-xl text-charcoal">Send an Enquiry</h2>
              {submitted ? (
                <div className="mt-6 border border-gold/40 bg-ivory p-6 text-center">
                  <CheckCircle2 className="mx-auto h-8 w-8 text-burgundy" aria-hidden="true" />
                  <p className="mt-3 font-display text-lg text-charcoal">
                    Enquiry Ready for {brand.businessName}
                  </p>
                  <p className="mt-1 text-xs text-muted-text">
                    Thank you, {name}.
                    {whatsappUrl
                      ? " Click below to send this message directly on WhatsApp."
                      : " We appreciate your interest."}
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-3">
                    {whatsappUrl ? (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 bg-burgundy px-5 py-2.5 text-xs font-medium uppercase tracking-[0.18em] text-ivory"
                      >
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Send via WhatsApp</span>
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitted(false);
                        setName("");
                        setPhone("");
                        setMessage("");
                      }}
                      className="cursor-pointer border border-charcoal/25 px-5 py-2.5 text-xs font-medium uppercase tracking-[0.18em] text-charcoal"
                    >
                      New Message
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="contact-name" className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-charcoal">
                        Your Name *
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Ananya Sharma"
                        className="mt-1.5 h-11 w-full border border-charcoal/20 bg-ivory/40 px-3.5 text-sm text-charcoal focus:border-burgundy focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-phone" className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-charcoal">
                        Phone / WhatsApp
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98XXXXXXXX"
                        className="mt-1.5 h-11 w-full border border-charcoal/20 bg-ivory/40 px-3.5 text-sm text-charcoal focus:border-burgundy focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="contact-message" className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-charcoal">
                      Message / Product Code *
                    </label>
                    <textarea
                      id="contact-message"
                      rows={4}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Share your preferred outfit, size, occasion date or delivery city..."
                      className="mt-1.5 w-full border border-charcoal/20 bg-ivory/40 p-3.5 text-sm text-charcoal focus:border-burgundy focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="submit"
                      className="cursor-pointer bg-burgundy px-7 py-3 text-xs font-medium uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-deep-burgundy"
                    >
                      Submit Enquiry
                    </button>
                    {whatsappUrl ? (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 border border-charcoal/25 px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-charcoal hover:border-burgundy hover:text-burgundy"
                      >
                        <MessageCircle className="h-4 w-4 text-burgundy" aria-hidden="true" />
                        <span>Direct WhatsApp</span>
                      </a>
                    ) : null}
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
