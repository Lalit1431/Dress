"use client";

import React, { useState } from "react";
import { CheckCircle2, Mail, MessageCircle } from "lucide-react";
import { PACKAGES_CONFIG, PACKAGE_ORDER } from "@/config/packages.config";
import {
  buildPlatformEnquiryWhatsAppUrl,
  PLATFORM_AGENCY_CONFIG,
  PLATFORM_TEMPLATE_SHOWCASE,
} from "@/config/platform-marketing.config";
import { validateEmail } from "@/lib/validation";
import type { PackageType } from "@/types/platform";
import { usePlatformAppearance } from "../PlatformThemeProvider";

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

    // Static Cloudflare Pages mode: honestly indicate WhatsApp/email handoff readiness
    setSubmittedState("static_ready");
  };

  return (
    <section
      id="contact"
      data-scroll-reveal
      className="bg-[var(--platform-bg)] py-20 lg:py-24"
    >
      <div className="platform-container grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="flex flex-col gap-5 lg:col-span-5">
          <h2 className="platform-section-h2 text-balance text-[var(--platform-text)]">
            {t.enquiry.title}
          </h2>
          <p className="platform-body-lg text-[var(--platform-text-secondary)]">
            {t.enquiry.subtitle}
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <a
              href="#platform-enquiry-form"
              className="platform-cta-btn rounded-[10px] bg-[var(--platform-accent)] px-6 text-[var(--platform-on-accent)] transition-colors hover:bg-[var(--platform-accent-hover)]"
            >
              {t.enquiry.primaryCta}
            </a>
            <a
              href={`https://wa.me/${PLATFORM_AGENCY_CONFIG.whatsappDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className="platform-cta-btn rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-6 text-[var(--platform-text)] transition-colors hover:border-[var(--platform-accent)]"
            >
              <MessageCircle className="h-4 w-4 text-[var(--platform-accent)]" aria-hidden="true" />
              <span>{t.enquiry.whatsappCta}</span>
            </a>
          </div>
        </div>

        <div className="lg:col-span-7">
          {submittedState !== "none" ? (
            <div className="flex flex-col gap-4 rounded-[16px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-6 shadow-sm sm:p-8">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-7 w-7 text-emerald-600" aria-hidden="true" />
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

              <div className="flex flex-wrap gap-3 pt-2">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--platform-accent)] px-5 py-3 text-[14px] font-semibold text-[var(--platform-on-accent)] transition-colors hover:bg-[var(--platform-accent-hover)]"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>{t.enquiry.openWhatsAppReady}</span>
                </a>
                <a
                  href={mailtoUrl}
                  className="inline-flex items-center gap-2 rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-5 py-3 text-[14px] font-semibold text-[var(--platform-text)]"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  <span>{t.enquiry.sendEmailReady}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setSubmittedState("none")}
                  className="cursor-pointer rounded-[10px] border border-[var(--platform-border)] px-4 py-3 text-[13px] font-semibold text-[var(--platform-text-muted)]"
                >
                  {t.enquiry.resetFormBtn}
                </button>
              </div>
            </div>
          ) : (
            <form
              id="platform-enquiry-form"
              onSubmit={handleSubmit}
              noValidate
              className="grid grid-cols-1 gap-4 rounded-[16px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-6 shadow-sm sm:grid-cols-2 sm:p-8"
            >
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-[var(--platform-text)]">
                  {t.enquiry.fullNameLabel}
                </span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t.enquiry.fullNamePlaceholder}
                  aria-invalid={Boolean(errors.fullName)}
                  className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-2.5 text-[14px] text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
                />
                {errors.fullName ? (
                  <span role="alert" className="text-[12px] text-red-600 dark:text-red-400">
                    {errors.fullName}
                  </span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-[var(--platform-text)]">
                  {t.enquiry.businessNameLabel}
                </span>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder={t.enquiry.businessNamePlaceholder}
                  aria-invalid={Boolean(errors.businessName)}
                  className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-2.5 text-[14px] text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
                />
                {errors.businessName ? (
                  <span role="alert" className="text-[12px] text-red-600 dark:text-red-400">
                    {errors.businessName}
                  </span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-[var(--platform-text)]">
                  {t.enquiry.categoryLabel}
                </span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-2.5 text-[14px] text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
                >
                  <option>Fashion &amp; Boutiques</option>
                  <option>Jewellery</option>
                  <option>Saree Store</option>
                  <option>Footwear &amp; Retail</option>
                  <option>Other Business</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-[var(--platform-text)]">
                  {t.enquiry.phoneLabel}
                </span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t.enquiry.phonePlaceholder}
                  aria-invalid={Boolean(errors.phone)}
                  className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-2.5 text-[14px] text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
                />
                {errors.phone ? (
                  <span role="alert" className="text-[12px] text-red-600 dark:text-red-400">
                    {errors.phone}
                  </span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-[var(--platform-text)]">
                  {t.enquiry.emailLabel}
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.enquiry.emailPlaceholder}
                  aria-invalid={Boolean(errors.email)}
                  className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-2.5 text-[14px] text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
                />
                {errors.email ? (
                  <span role="alert" className="text-[12px] text-red-600 dark:text-red-400">
                    {errors.email}
                  </span>
                ) : null}
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-[var(--platform-text)]">
                    {t.enquiry.templateLabel}
                  </span>
                  <select
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value)}
                    className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-2.5 text-[14px] text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
                  >
                    {PLATFORM_TEMPLATE_SHOWCASE.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {lang === "mr" ? tpl.nameMr : tpl.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-[var(--platform-text)]">
                    {t.enquiry.planLabel}
                  </span>
                  <select
                    value={effectivePlan}
                    onChange={(e) => setPlan(e.target.value as PackageType)}
                    className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-2.5 text-[14px] text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
                  >
                    {PACKAGE_ORDER.map((pkgId) => (
                      <option key={pkgId} value={pkgId}>
                        {PACKAGES_CONFIG[pkgId].name} ({PACKAGES_CONFIG[pkgId].pricing.oneTimeLabel})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="text-[12px] font-semibold text-[var(--platform-text)]">
                  {t.enquiry.messageLabel}
                </span>
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t.enquiry.messagePlaceholder}
                  aria-invalid={Boolean(errors.message)}
                  className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-2.5 text-[14px] text-[var(--platform-text)] focus:border-[var(--platform-accent)] focus:outline-none"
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
                className="platform-cta-btn cursor-pointer rounded-[10px] bg-[var(--platform-accent)] px-6 text-[var(--platform-on-accent)] transition-colors hover:bg-[var(--platform-accent-hover)] focus:ring-2 focus:ring-[var(--platform-accent)] focus:ring-offset-2 focus:outline-none disabled:opacity-60 sm:col-span-2"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? t.enquiry.submittingBtn : t.enquiry.submitBtn}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
