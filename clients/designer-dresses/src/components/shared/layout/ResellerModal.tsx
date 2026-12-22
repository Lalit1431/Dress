"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, MessageCircle, X } from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand } from "@/components/shared/providers/PlatformProvider";
import { validateResellerEnquiry, type ResellerFieldErrors } from "@/lib/validation";
import { buildGeneralWhatsAppUrl, cn } from "@/lib/utils";
import { Button } from "@/components/shared/ui/Button";
import type { ResellerEnquiryPayload } from "@/types";

const initialPayload: ResellerEnquiryPayload = {
  fullName: "",
  businessName: "",
  mobileNumber: "",
  email: "",
  city: "",
  country: "",
  businessType: "",
  expectedQuantity: "",
  message: "",
};

const BUSINESS_TYPES = [
  "Fashion Boutique / Showroom",
  "Online Reseller / Social Seller",
  "Bridal Studio / Stylist",
  "Wholesale Distributor",
  "International Retail Partner",
];

const ORDER_QUANTITIES = ["10 – 25 Pieces", "25 – 50 Pieces", "50 – 100 Pieces", "100+ Pieces"];

export function ResellerModal() {
  const { isResellerModalOpen, closeResellerModal } = useStore();
  const { brand } = useBrand();
  const [form, setForm] = useState<ResellerEnquiryPayload>(initialPayload);
  const [errors, setErrors] = useState<ResellerFieldErrors>({});
  const [isSubmitted, setIsSubmitted] = useState(false);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!isResellerModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeResellerModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isResellerModalOpen, closeResellerModal]);

  const handleFieldChange = (field: keyof ResellerEnquiryPayload, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validateResellerEnquiry(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    setIsSubmitted(true);
  };

  const handleResetAndClose = () => {
    setForm(initialPayload);
    setErrors({});
    setIsSubmitted(false);
    closeResellerModal();
  };

  const whatsappPartnerMessage = `Hello ${brand.businessName}, I am ${form.fullName || "a prospective partner"} from ${form.businessName || "my boutique"} (${form.city || ""}, ${form.country || ""}) interested in wholesale/reseller opportunities (${form.expectedQuantity || "bulk enquiry"}).`;

  return (
    <AnimatePresence>
      {isResellerModalOpen ? (
        <motion.div
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
          className="bg-charcoal/65 fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Wholesale and Reseller Enquiry"
          onClick={handleResetAndClose}
        >
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { y: 28, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { y: 28, opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="border-gold/35 bg-ivory max-h-[90vh] w-full max-w-2xl overflow-y-auto border p-6 shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-gold/25 flex items-start justify-between border-b pb-4">
              <div>
                <p className="text-burgundy text-[10px] font-semibold tracking-[0.26em] uppercase">
                  Wholesale & Reseller Partnership
                </p>
                <h2 className="font-display text-charcoal mt-1 text-2xl sm:text-3xl">
                  Become a Reseller
                </h2>
              </div>
              <button
                type="button"
                onClick={handleResetAndClose}
                aria-label="Close reseller enquiry modal"
                className="border-charcoal/15 text-charcoal hover:border-burgundy hover:text-burgundy flex h-9 w-9 cursor-pointer items-center justify-center border"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isSubmitted ? (
              <div className="py-8 text-center">
                <CheckCircle2 className="text-burgundy mx-auto h-12 w-12" strokeWidth={1.5} />
                <h3 className="font-display text-charcoal mt-4 text-2xl">
                  Enquiry Validated
                </h3>
                <p className="text-muted-text mx-auto mt-2 max-w-md text-xs leading-relaxed sm:text-sm">
                  Thank you, <strong className="text-charcoal">{form.fullName}</strong>.
                  {brand.contact.whatsappDigits?.trim()
                    ? " Connect directly via WhatsApp below to send your wholesale brief to our team immediately."
                    : " Our team can be reached through the contact details on this website."}
                </p>

                <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                  {brand.contact.whatsappDigits?.trim() ? (
                    <a
                      href={buildGeneralWhatsAppUrl(whatsappPartnerMessage, {
                        brandName: brand.businessName,
                        whatsappDigits: brand.contact.whatsappDigits,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-burgundy text-ivory hover:bg-deep-burgundy inline-flex items-center justify-center gap-2 px-6 py-3 text-xs font-medium tracking-[0.18em] uppercase"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Send Brief on WhatsApp</span>
                    </a>
                  ) : null}
                  <Button type="button" variant="secondary" onClick={handleResetAndClose}>
                    Done
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
                <p className="text-muted-text text-xs">
                  Share your boutique or reseller profile below. Worldwide wholesale and bulk
                  enquiries are welcome.
                </p>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="reseller-fullName"
                      className="text-charcoal block text-[11px] font-medium tracking-[0.16em] uppercase"
                    >
                      Full Name *
                    </label>
                    <input
                      id="reseller-fullName"
                      type="text"
                      value={form.fullName}
                      onChange={(e) => handleFieldChange("fullName", e.target.value)}
                      placeholder="e.g. Ananya Sharma"
                      className={cn(
                        "text-charcoal focus:border-burgundy mt-1.5 w-full border bg-white px-3.5 py-2.5 text-sm focus:outline-none",
                        errors.fullName ? "border-red-600" : "border-charcoal/20"
                      )}
                    />
                    {errors.fullName ? (
                      <p className="mt-1 text-[11px] text-red-700">{errors.fullName}</p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="reseller-businessName"
                      className="text-charcoal block text-[11px] font-medium tracking-[0.16em] uppercase"
                    >
                      Business Name *
                    </label>
                    <input
                      id="reseller-businessName"
                      type="text"
                      value={form.businessName}
                      onChange={(e) => handleFieldChange("businessName", e.target.value)}
                      placeholder="e.g. Noor Ethnic Boutique"
                      className={cn(
                        "text-charcoal focus:border-burgundy mt-1.5 w-full border bg-white px-3.5 py-2.5 text-sm focus:outline-none",
                        errors.businessName ? "border-red-600" : "border-charcoal/20"
                      )}
                    />
                    {errors.businessName ? (
                      <p className="mt-1 text-[11px] text-red-700">{errors.businessName}</p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="reseller-mobile"
                      className="text-charcoal block text-[11px] font-medium tracking-[0.16em] uppercase"
                    >
                      Mobile Number *
                    </label>
                    <input
                      id="reseller-mobile"
                      type="tel"
                      value={form.mobileNumber}
                      onChange={(e) => handleFieldChange("mobileNumber", e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className={cn(
                        "text-charcoal focus:border-burgundy mt-1.5 w-full border bg-white px-3.5 py-2.5 text-sm focus:outline-none",
                        errors.mobileNumber ? "border-red-600" : "border-charcoal/20"
                      )}
                    />
                    {errors.mobileNumber ? (
                      <p className="mt-1 text-[11px] text-red-700">{errors.mobileNumber}</p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="reseller-email"
                      className="text-charcoal block text-[11px] font-medium tracking-[0.16em] uppercase"
                    >
                      Email Address *
                    </label>
                    <input
                      id="reseller-email"
                      type="email"
                      value={form.email}
                      onChange={(e) => handleFieldChange("email", e.target.value)}
                      placeholder="you@boutique.com"
                      className={cn(
                        "text-charcoal focus:border-burgundy mt-1.5 w-full border bg-white px-3.5 py-2.5 text-sm focus:outline-none",
                        errors.email ? "border-red-600" : "border-charcoal/20"
                      )}
                    />
                    {errors.email ? (
                      <p className="mt-1 text-[11px] text-red-700">{errors.email}</p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="reseller-city"
                      className="text-charcoal block text-[11px] font-medium tracking-[0.16em] uppercase"
                    >
                      City *
                    </label>
                    <input
                      id="reseller-city"
                      type="text"
                      value={form.city}
                      onChange={(e) => handleFieldChange("city", e.target.value)}
                      placeholder="e.g. Surat / London"
                      className={cn(
                        "text-charcoal focus:border-burgundy mt-1.5 w-full border bg-white px-3.5 py-2.5 text-sm focus:outline-none",
                        errors.city ? "border-red-600" : "border-charcoal/20"
                      )}
                    />
                    {errors.city ? (
                      <p className="mt-1 text-[11px] text-red-700">{errors.city}</p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="reseller-country"
                      className="text-charcoal block text-[11px] font-medium tracking-[0.16em] uppercase"
                    >
                      Country *
                    </label>
                    <input
                      id="reseller-country"
                      type="text"
                      value={form.country}
                      onChange={(e) => handleFieldChange("country", e.target.value)}
                      placeholder="e.g. India / United Kingdom"
                      className={cn(
                        "text-charcoal focus:border-burgundy mt-1.5 w-full border bg-white px-3.5 py-2.5 text-sm focus:outline-none",
                        errors.country ? "border-red-600" : "border-charcoal/20"
                      )}
                    />
                    {errors.country ? (
                      <p className="mt-1 text-[11px] text-red-700">{errors.country}</p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="reseller-businessType"
                      className="text-charcoal block text-[11px] font-medium tracking-[0.16em] uppercase"
                    >
                      Business Type *
                    </label>
                    <select
                      id="reseller-businessType"
                      value={form.businessType}
                      onChange={(e) => handleFieldChange("businessType", e.target.value)}
                      className={cn(
                        "text-charcoal focus:border-burgundy mt-1.5 w-full border bg-white px-3.5 py-2.5 text-sm focus:outline-none",
                        errors.businessType ? "border-red-600" : "border-charcoal/20"
                      )}
                    >
                      <option value="">Select business type</option>
                      {BUSINESS_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                    {errors.businessType ? (
                      <p className="mt-1 text-[11px] text-red-700">{errors.businessType}</p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="reseller-quantity"
                      className="text-charcoal block text-[11px] font-medium tracking-[0.16em] uppercase"
                    >
                      Expected Order Quantity *
                    </label>
                    <select
                      id="reseller-quantity"
                      value={form.expectedQuantity}
                      onChange={(e) => handleFieldChange("expectedQuantity", e.target.value)}
                      className={cn(
                        "text-charcoal focus:border-burgundy mt-1.5 w-full border bg-white px-3.5 py-2.5 text-sm focus:outline-none",
                        errors.expectedQuantity ? "border-red-600" : "border-charcoal/20"
                      )}
                    >
                      <option value="">Select quantity range</option>
                      {ORDER_QUANTITIES.map((qty) => (
                        <option key={qty} value={qty}>
                          {qty}
                        </option>
                      ))}
                    </select>
                    {errors.expectedQuantity ? (
                      <p className="mt-1 text-[11px] text-red-700">{errors.expectedQuantity}</p>
                    ) : null}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reseller-message"
                    className="text-charcoal block text-[11px] font-medium tracking-[0.16em] uppercase"
                  >
                    Message *
                  </label>
                  <textarea
                    id="reseller-message"
                    rows={3}
                    value={form.message}
                    onChange={(e) => handleFieldChange("message", e.target.value)}
                    placeholder="Tell us which categories (lehengas, sarees, anarkalis) you are looking to stock..."
                    className={cn(
                      "text-charcoal focus:border-burgundy mt-1.5 w-full border bg-white px-3.5 py-2.5 text-sm focus:outline-none",
                      errors.message ? "border-red-600" : "border-charcoal/20"
                    )}
                  />
                  {errors.message ? (
                    <p className="mt-1 text-[11px] text-red-700">{errors.message}</p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-muted-text text-[11px]">
                    Demo validation only — no external submission.
                  </p>
                  <Button type="submit" size="lg">
                    Submit Enquiry
                  </Button>
                </div>
              </form>
            )}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
