"use client";

import React, { useState } from "react";
import { CheckCircle2, Mail, MessageCircle } from "lucide-react";
import { PACKAGES_CONFIG, PACKAGE_ORDER } from "@/config/packages.config";
import {
  buildPlatformEnquiryWhatsAppUrl,
  PLATFORM_AGENCY_CONFIG,
  PLATFORM_TEMPLATE_SHOWCASE,
} from "@/config/platform-marketing.config";
import { trackGaEvent } from "@/lib/analytics/ga4";
import { validateEmail } from "@/lib/validation";
import type { PackageType } from "@/types/platform";
import { usePlatformAppearance } from "../PlatformThemeProvider";

const FIELD_BASE_CLASS =
  "w-full rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3.5 text-[14px] text-[var(--platform-text)] placeholder:text-[var(--platform-text-muted)] transition-colors focus:border-[var(--platform-accent)] focus:ring-2 focus:ring-[var(--platform-accent)]/25 focus:outline-none aria-[invalid=true]:border-red-500 aria-[invalid=true]:focus:ring-red-500/20";

const INPUT_CLASS = `h-11 ${FIELD_BASE_CLASS}`;
const TEXTAREA_CLASS = `min-h-[112px] py-3 leading-relaxed ${FIELD_BASE_CLASS}`;
const CTA_BUTTON_BASE =
  "inline-flex min-h-[50px] items-center justify-center gap-2.5 rounded-[10px] px-6 py-3 text-[14px] font-semibold leading-none transition-colors focus:ring-2 focus:ring-[var(--platform-accent)] focus:ring-offset-2 focus:outline-none";

export function LeadEnquirySection({
  selectedPlan = "premium",
  onPlanChange,
  selectedTemplateId = "designer-dresses",
}: {
  selectedPlan?: PackageType;
  onPlanChange?: (pkg: PackageType) => void;
  selectedTemplateId?: string;
}) {
  const { lang, t } = usePlatformAppearance();
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [category, setCategory] = useState("Fashion & Boutiques");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [templateId, setTemplateId] = useState(selectedTemplateId);
  const [localPlan, setLocalPlan] = useState<PackageType>(selectedPlan);
  const [message, setMessage] = useState("");

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedState, setSubmittedState] = useState<"none" | "static_ready" | "webhook_sent">(
    "none"
  );

  const effectivePlan = onPlanChange ? selectedPlan : localPlan;
  const setPlan = (pkg: PackageType) => {
    if (onPlanChange) onPlanChange(pkg);
    else setLocalPlan(pkg);
  };

  const selectedTplObj = PLATFORM_TEMPLATE_SHOWCASE.find((item) => item.id === templateId);
  const selectedPkgObj = PACKAGES_CONFIG[effectivePlan];

  const whatsappUrl = buildPlatformEnquiryWhatsAppUrl({
    fullName: fullName.trim() || "Prospective Client",
    businessName: businessName.trim() || "Business",
    category,
    phone: phone.trim() || "Not provided",
    email: email.trim() || "Not provided",
    templateName: selectedTplObj?.name ?? templateId,
    planName: `${selectedPkgObj.name} (${selectedPkgObj.pricing.oneTimeLabel} + ${selectedPkgObj.pricing.monthlyLabel})`,
    message: message.trim(),
  });

  const mailtoUrl = `mailto:${PLATFORM_AGENCY_CONFIG.email}?subject=${encodeURIComponent(
    `Website Enquiry — ${businessName.trim() || "New Business"} (${selectedPkgObj.name})`
  )}&body=${encodeURIComponent(
    `Name: ${fullName}\nBusiness: ${businessName} (${category})\nPhone: ${phone}\nEmail: ${email}\nTemplate: ${
      selectedTplObj?.name ?? templateId
    }\nPlan: ${selectedPkgObj.name}\n\n${message}`
  )}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (fullName.trim().length < 2) nextErrors.fullName = t.enquiry.errors.fullName;
    if (businessName.trim().length < 2) nextErrors.businessName = t.enquiry.errors.businessName;
    if (phone.replace(/\D/g, "").length < 10) nextErrors.phone = t.enquiry.errors.phone;
    if (!validateEmail(email)) nextErrors.email = t.enquiry.errors.email;
    if (message.trim().length < 8) nextErrors.message = t.enquiry.errors.message;

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (PLATFORM_AGENCY_CONFIG.enquiryEndpoint) {
      setSubmitting(true);
      try {
        const res = await fetch(PLATFORM_AGENCY_CONFIG.enquiryEndpoint, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            fullName: fullName.trim(),
            businessName: businessName.trim(),
            category,
            phone: phone.trim(),
            email: email.trim(),
            templateId,
            packageId: effectivePlan,
            message: message.trim(),
          }),
        });
        if (!res.ok) {
          setErrors({ form: t.enquiry.errors.webhookFailed });
          setSubmittedState("static_ready");
          return;
        }
        setSubmittedState("webhook_sent");
      } catch {
        setErrors({ form: t.enquiry.errors.webhookFailed });
        setSubmittedState("static_ready");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Static Cloudflare Pages mode: open WhatsApp directly & show handoff readiness
    trackGaEvent("generate_lead", {
      template_id: templateId,
      plan_id: effectivePlan,
    });
    if (typeof window !== "undefined") {
      window.open(whatsappUrl, "_blank", "noopener,noreferrer");
    }
    setSubmittedState("static_ready");
  };

  return (
    <section
      id="contact"
      data-scroll-reveal
      className="bg-[var(--platform-bg)] py-20 lg:py-28"
    >
      <div className="platform-container grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
        <div className="flex flex-col gap-6 lg:col-span-5">
          <h2 className="platform-section-h2 text-balance text-[var(--platform-text)]">
            {t.enquiry.title}
          </h2>
          <p className="platform-body-lg text-[var(--platform-text-secondary)]">
            {t.enquiry.subtitle}
          </p>

          <div className="flex flex-wrap items-center gap-3.5 pt-1">
            <a
              href="#platform-enquiry-form"
              className={`${CTA_BUTTON_BASE} bg-[var(--platform-accent)] text-[var(--platform-on-accent)] shadow-xs hover:bg-[var(--platform-accent-hover)]`}
            >
              <span>{t.enquiry.primaryCta}</span>
            </a>
            <a
              href={`https://wa.me/${PLATFORM_AGENCY_CONFIG.whatsappDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackGaEvent("whatsapp_click", { source: "contact_section" })}
              className={`${CTA_BUTTON_BASE} border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] text-[var(--platform-text)] hover:border-[var(--platform-accent)] hover:bg-[var(--platform-surface-subtle)]`}
            >
              <MessageCircle
                className="h-4 w-4 shrink-0 text-[var(--platform-accent)]"
                aria-hidden="true"
              />
              <span>{t.enquiry.whatsappCta}</span>
            </a>
          </div>
        </div>

        <div className="lg:col-span-7">
          {submittedState !== "none" ? (
            <div className="flex flex-col gap-4 rounded-[18px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-6 shadow-[var(--platform-shadow)] sm:p-8 lg:p-9">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-600" aria-hidden="true" />
                <h3 className="font-[family-name:var(--font-platform-display)] text-[22px] font-bold text-[var(--platform-text)]">
                  {t.enquiry.readyTitle}
                </h3>
              </div>

              <p className="text-[14px] leading-[22px] text-[var(--platform-text-secondary)]">
                {submittedState === "webhook_sent"
                  ? t.enquiry.readyWebhookSuccess
                  : t.enquiry.readyStaticHint}
              </p>

              {errors.form ? (
                <p role="alert" className="text-[13px] font-medium text-red-600">
                  {errors.form}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${CTA_BUTTON_BASE} bg-[var(--platform-accent)] text-[var(--platform-on-accent)] hover:bg-[var(--platform-accent-hover)]`}
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.enquiry.openWhatsAppReady}</span>
                </a>
                <a
                  href={mailtoUrl}
                  className={`${CTA_BUTTON_BASE} border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] text-[var(--platform-text)] hover:border-[var(--platform-accent)]`}
                >
                  <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.enquiry.sendEmailReady}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setSubmittedState("none")}
                  className={`${CTA_BUTTON_BASE} cursor-pointer border border-[var(--platform-border)] text-[var(--platform-text-muted)] hover:text-[var(--platform-text)]`}
                >
                  <span>{t.enquiry.resetFormBtn}</span>
                </button>
              </div>
            </div>
          ) : (
            <form
              id="platform-enquiry-form"
              onSubmit={handleSubmit}
              noValidate
              className="grid grid-cols-1 gap-5 rounded-[18px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-6 shadow-[var(--platform-shadow)] sm:grid-cols-2 sm:p-8 lg:p-9"
            >
              <label className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold text-[var(--platform-text)]">
                  {t.enquiry.fullNameLabel}
                </span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t.enquiry.fullNamePlaceholder}
                  aria-invalid={Boolean(errors.fullName)}
                  className={INPUT_CLASS}
                />
                {errors.fullName ? (
                  <span role="alert" className="text-[12px] text-red-600 dark:text-red-400">
                    {errors.fullName}
                  </span>
                ) : null}
              </label>

              <label className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold text-[var(--platform-text)]">
                  {t.enquiry.businessNameLabel}
                </span>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder={t.enquiry.businessNamePlaceholder}
                  aria-invalid={Boolean(errors.businessName)}
                  className={INPUT_CLASS}
                />
                {errors.businessName ? (
                  <span role="alert" className="text-[12px] text-red-600 dark:text-red-400">
                    {errors.businessName}
                  </span>
                ) : null}
              </label>

              <label className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold text-[var(--platform-text)]">
                  {t.enquiry.categoryLabel}
                </span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option>Fashion &amp; Boutiques</option>
                  <option>Jewellery</option>
                  <option>Saree Store</option>
                  <option>Footwear &amp; Retail</option>
                  <option>Other Business</option>
                </select>
              </label>

              <label className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold text-[var(--platform-text)]">
                  {t.enquiry.phoneLabel}
                </span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t.enquiry.phonePlaceholder}
                  aria-invalid={Boolean(errors.phone)}
                  className={INPUT_CLASS}
                />
                {errors.phone ? (
                  <span role="alert" className="text-[12px] text-red-600 dark:text-red-400">
                    {errors.phone}
                  </span>
                ) : null}
              </label>

              <label className="flex flex-col gap-2 sm:col-span-2">
                <span className="text-[13px] font-semibold text-[var(--platform-text)]">
                  {t.enquiry.emailLabel}
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.enquiry.emailPlaceholder}
                  aria-invalid={Boolean(errors.email)}
                  className={INPUT_CLASS}
                />
                {errors.email ? (
                  <span role="alert" className="text-[12px] text-red-600 dark:text-red-400">
                    {errors.email}
                  </span>
                ) : null}
              </label>

              <div className="grid grid-cols-1 gap-5 sm:col-span-2 sm:grid-cols-2">
                <label className="flex flex-col gap-2">
                  <span className="text-[13px] font-semibold text-[var(--platform-text)]">
                    {t.enquiry.templateLabel}
                  </span>
                  <select
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {PLATFORM_TEMPLATE_SHOWCASE.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {lang === "mr" ? tpl.nameMr : tpl.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-2">
                  <span className="text-[13px] font-semibold text-[var(--platform-text)]">
                    {t.enquiry.planLabel}
                  </span>
                  <select
                    value={effectivePlan}
                    onChange={(e) => setPlan(e.target.value as PackageType)}
                    className={INPUT_CLASS}
                  >
                    {PACKAGE_ORDER.map((pkgId) => (
                      <option key={pkgId} value={pkgId}>
                        {PACKAGES_CONFIG[pkgId].name} ({PACKAGES_CONFIG[pkgId].pricing.oneTimeLabel})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-2 sm:col-span-2">
                <span className="text-[13px] font-semibold text-[var(--platform-text)]">
                  {t.enquiry.messageLabel}
                </span>
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t.enquiry.messagePlaceholder}
                  aria-invalid={Boolean(errors.message)}
                  className={TEXTAREA_CLASS}
                />
                {errors.message ? (
                  <span role="alert" className="text-[12px] text-red-600 dark:text-red-400">
                    {errors.message}
                  </span>
                ) : null}
              </label>

              <button
                type="submit"
                disabled={submitting}
                className={`${CTA_BUTTON_BASE} w-full cursor-pointer bg-[var(--platform-accent)] text-[var(--platform-on-accent)] shadow-xs hover:bg-[var(--platform-accent-hover)] disabled:opacity-60 sm:col-span-2`}
              >
                <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitting ? t.enquiry.submittingBtn : t.enquiry.submitBtn}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
