"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, MessageCircle, Minus, Sparkles, X } from "lucide-react";
import { usePackage } from "@/components/shared/providers/PlatformProvider";
import {
  PACKAGES_CONFIG,
  PACKAGE_COMPARISON_ROWS,
  PACKAGE_EXCLUSION_NOTE,
  PACKAGE_ORDER,
  getRowAvailability,
} from "@/config/packages.config";
import { APP_CONFIG } from "@/config/app.config";
import { buildSalesPackageWhatsAppUrl, cn } from "@/lib/utils";
import type { PackageDefinition, PackageType } from "@/types/platform";

export function PricingComparisonView() {
  const router = useRouter();
  const { packageType, setDemoPackage } = usePackage();
  const [selectedForEnquiry, setSelectedForEnquiry] = useState<PackageDefinition | null>(null);
  const [businessName, setBusinessName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [requirements, setRequirements] = useState("");

  const handlePreviewPackage = (pkg: PackageType) => {
    setDemoPackage(pkg);
    if (pkg === "premium") {
      router.push("/demo/admin");
    } else {
      router.push("/");
    }
  };

  const salesWhatsAppHref = selectedForEnquiry
    ? buildSalesPackageWhatsAppUrl({
        packageName: selectedForEnquiry.name,
        oneTimePrice: selectedForEnquiry.pricing.oneTimeLabel,
        monthlyMaintenance: selectedForEnquiry.pricing.monthlyLabel,
        businessName: businessName.trim() || "Prospective Boutique",
        contactName: contactName.trim() || "Client",
        contactPhone: contactPhone.trim() || "Not provided",
        requirements: requirements.trim() || undefined,
      })
    : "#";

  const categories = Array.from(new Set(PACKAGE_COMPARISON_ROWS.map((r) => r.category)));

  return (
    <div className="py-12 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        {/* Header */}
        <header className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/45 bg-white px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-burgundy">
            <Sparkles className="h-3 w-3 text-gold" aria-hidden="true" />
            <span>Commercial Package Comparison</span>
          </span>
          <h1 className="mt-4 font-display text-3xl font-normal text-charcoal sm:text-4xl lg:text-5xl">
            Choose Your Storefront Tier
          </h1>
          <p className="mt-3 font-editorial text-lg italic text-muted-text sm:text-xl">
            Experience Starter, Business, and Premium live before choosing the right launch package for your brand.
          </p>
        </header>

        {/* Three Pricing Cards */}
        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {PACKAGE_ORDER.map((pkgId) => {
            const pkg = PACKAGES_CONFIG[pkgId];
            const isCurrent = packageType === pkgId;
            const isFeatured = pkgId === "business";

            return (
              <div
                key={pkg.id}
                data-testid={`pricing-card-${pkg.id}`}
                className={cn(
                  "relative flex flex-col justify-between border p-6 transition-shadow sm:p-8",
                  isFeatured
                    ? "border-burgundy bg-deep-burgundy text-ivory shadow-xl"
                    : "border-gold/35 bg-white text-charcoal shadow-sm"
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "text-[10px] font-semibold uppercase tracking-[0.22em]",
                        isFeatured ? "text-gold-light" : "text-burgundy"
                      )}
                    >
                      {pkg.badge}
                    </span>
                    {isCurrent ? (
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.16em]",
                          isFeatured ? "bg-gold text-charcoal" : "bg-burgundy text-ivory"
                        )}
                      >
                        Active Demo
                      </span>
                    ) : null}
                  </div>

                  <h2 className="mt-2 font-display text-3xl font-normal">{pkg.name}</h2>
                  <p
                    className={cn(
                      "mt-2 text-xs leading-relaxed",
                      isFeatured ? "text-ivory/80" : "text-muted-text"
                    )}
                  >
                    {pkg.tagline}
                  </p>

                  {/* Pricing Box */}
                  <div
                    className={cn(
                      "mt-6 border-y py-5",
                      isFeatured ? "border-gold/30" : "border-gold/25"
                    )}
                  >
                    <p className="font-display text-3xl font-semibold sm:text-4xl">
                      {pkg.pricing.oneTimeLabel}
                    </p>
                    <p
                      className={cn(
                        "mt-1 text-xs font-medium uppercase tracking-[0.14em]",
                        isFeatured ? "text-gold-light" : "text-burgundy"
                      )}
                    >
                      One-time development · {pkg.pricing.monthlyLabel} maintenance
                    </p>
                    <p
                      className={cn(
                        "mt-2 text-[11px]",
                        isFeatured ? "text-ivory/75" : "text-muted-text"
                      )}
                    >
                      Ideal for: {pkg.targetBusiness}
                    </p>
                  </div>

                  {/* Feature List */}
                  <ul className="mt-6 space-y-2.5 text-xs sm:text-sm">
                    {pkg.highlights.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check
                          className={cn(
                            "mt-0.5 h-4 w-4 shrink-0",
                            isFeatured ? "text-gold-light" : "text-burgundy"
                          )}
                          aria-hidden="true"
                        />
                        <span className={isFeatured ? "text-ivory/90" : "text-charcoal"}>
                          {feat}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Actions */}
                <div className="mt-8 space-y-2.5 pt-4">
                  <button
                    type="button"
                    data-testid={`preview-pkg-${pkg.id}`}
                    onClick={() => handlePreviewPackage(pkg.id)}
                    className={cn(
                      "w-full cursor-pointer py-3 text-xs font-semibold uppercase tracking-[0.18em] transition-colors",
                      isFeatured
                        ? "bg-gold text-charcoal hover:bg-gold-light"
                        : "bg-burgundy text-ivory hover:bg-deep-burgundy"
                    )}
                  >
                    {pkg.ctaPreviewLabel}
                  </button>
                  <button
                    type="button"
                    data-testid={`select-pkg-${pkg.id}`}
                    onClick={() => setSelectedForEnquiry(pkg)}
                    className={cn(
                      "w-full cursor-pointer border py-3 text-xs font-medium uppercase tracking-[0.18em] transition-colors",
                      isFeatured
                        ? "border-gold/50 text-ivory hover:border-gold hover:bg-burgundy"
                        : "border-charcoal/25 text-charcoal hover:border-burgundy hover:text-burgundy"
                    )}
                  >
                    Select {pkg.name} Package
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Exclusion Disclaimer */}
        <div className="mt-8 border border-gold/35 bg-white px-5 py-4 text-center text-xs text-muted-text">
          <strong className="text-charcoal">Important Pricing Note:</strong> {PACKAGE_EXCLUSION_NOTE}{" "}
          Sales enquiries route to {APP_CONFIG.salesEnquiry.agencyName} ({APP_CONFIG.salesEnquiry.whatsappNumber}), separate from the demo storefront&apos;s customer WhatsApp.
        </div>

        {/* Detailed Feature Matrix */}
        <section aria-label="Detailed Feature Comparison" className="mt-16">
          <h2 className="text-center font-display text-2xl text-charcoal sm:text-3xl">
            Detailed Feature Comparison
          </h2>

          <div className="mt-8 overflow-x-auto border border-gold/30 bg-white">
            <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
              <thead className="border-b border-gold/30 bg-ivory-muted text-[11px] font-semibold uppercase tracking-[0.18em] text-charcoal">
                <tr>
                  <th className="px-5 py-4">Capability</th>
                  <th className="px-5 py-4 text-center">Starter ({PACKAGES_CONFIG.starter.pricing.oneTimeLabel})</th>
                  <th className="px-5 py-4 text-center text-burgundy">Business ({PACKAGES_CONFIG.business.pricing.oneTimeLabel})</th>
                  <th className="px-5 py-4 text-center">Premium ({PACKAGES_CONFIG.premium.pricing.oneTimeLabel})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gold/15">
                {categories.map((cat) => (
                  <React.Fragment key={cat}>
                    <tr className="bg-ivory/70">
                      <td
                        colSpan={4}
                        className="px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-burgundy"
                      >
                        {cat}
                      </td>
                    </tr>
                    {PACKAGE_COMPARISON_ROWS.filter((r) => r.category === cat).map((row) => (
                      <tr key={row.label} className="hover:bg-ivory/40">
                        <td className="px-5 py-3.5 font-medium text-charcoal">{row.label}</td>
                        {PACKAGE_ORDER.map((pkgId) => {
                          const val = getRowAvailability(row, pkgId);
                          return (
                            <td key={pkgId} className="px-5 py-3.5 text-center">
                              {typeof val === "string" ? (
                                <span className="text-xs font-medium text-charcoal">{val}</span>
                              ) : val ? (
                                <Check
                                  className="mx-auto h-4 w-4 text-burgundy"
                                  aria-label="Included"
                                />
                              ) : (
                                <Minus
                                  className="mx-auto h-4 w-4 text-muted-text/45"
                                  aria-label="Not included"
                                />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Package Purchase Enquiry Modal (Routed to Sales Team WhatsApp) */}
      {selectedForEnquiry ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Enquire about ${selectedForEnquiry.name} Package`}
          onClick={() => setSelectedForEnquiry(null)}
        >
          <div
            className="w-full max-w-lg border border-gold/40 bg-ivory p-6 shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-gold/25 pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-burgundy">
                  Package Purchase Enquiry · {APP_CONFIG.salesEnquiry.agencyName}
                </p>
                <h2 className="mt-1 font-display text-2xl text-charcoal">
                  {selectedForEnquiry.name} Package
                </h2>
                <p className="mt-1 text-xs text-muted-text">
                  {selectedForEnquiry.pricing.oneTimeLabel} · {selectedForEnquiry.pricing.monthlyLabel} maintenance
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedForEnquiry(null)}
                aria-label="Close package enquiry"
                className="flex h-8 w-8 cursor-pointer items-center justify-center border border-charcoal/20 text-charcoal hover:border-burgundy"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3.5">
              <div>
                <label htmlFor="pkg-business-name" className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-charcoal">
                  Your Business / Store Name
                </label>
                <input
                  id="pkg-business-name"
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Royal Ethnic Couture"
                  className="mt-1 h-10 w-full border border-charcoal/20 bg-white px-3 text-sm focus:border-burgundy focus:outline-none"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pkg-contact-name" className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-charcoal">
                    Your Name
                  </label>
                  <input
                    id="pkg-contact-name"
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Your full name"
                    className="mt-1 h-10 w-full border border-charcoal/20 bg-white px-3 text-sm focus:border-burgundy focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="pkg-contact-phone" className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-charcoal">
                    Phone / WhatsApp
                  </label>
                  <input
                    id="pkg-contact-phone"
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="mt-1 h-10 w-full border border-charcoal/20 bg-white px-3 text-sm focus:border-burgundy focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="pkg-requirements" className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-charcoal">
                  Additional Requirements
                </label>
                <textarea
                  id="pkg-requirements"
                  rows={3}
                  value={requirements}
                  onChange={(e) => setRequirements(e.target.value)}
                  placeholder="Number of products, custom domain, payment gateway preferences..."
                  className="mt-1 w-full border border-charcoal/20 bg-white p-3 text-sm focus:border-burgundy focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <a
                href={salesWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="sales-whatsapp-submit"
                className="inline-flex w-full items-center justify-center gap-2 bg-burgundy px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-deep-burgundy"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Send Package Enquiry on WhatsApp</span>
              </a>
              <p className="text-center text-[11px] text-muted-text">
                Sends to {APP_CONFIG.salesEnquiry.agencyName} ({APP_CONFIG.salesEnquiry.whatsappNumber}). Domain & third-party infra billed separately.
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
