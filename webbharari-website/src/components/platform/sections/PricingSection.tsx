"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  MessageCircle,
  Sparkles,
} from "lucide-react";
import { PLATFORM_AGENCY_CONFIG } from "@/config/platform-marketing.config";
import {
  ALL_PLANS_INCLUDE,
  PRICING_COMPARISON_ROWS,
  PRICING_FAQS,
  PUBLIC_PRICING_PLANS,
} from "@/config/public-pricing.config";
import { cn } from "@/lib/utils";
import type { PackageType } from "@/types/platform";

export function PricingSection({
  onSelectPlan,
}: {
  onSelectPlan?: (pkg: PackageType) => void;
}) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handleSelect = (pkg: PackageType) => {
    onSelectPlan?.(pkg);
    if (typeof document !== "undefined") {
      document.getElementById("contact")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <section
      id="pricing"
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg)] pt-20 pb-20 sm:pt-24 lg:pt-28 lg:pb-24"
    >
      <div className="platform-container flex flex-col gap-16 lg:gap-20">
        {/* 1. Centered Pricing Hero */}
        <header className="mx-auto flex max-w-3xl flex-col items-center gap-4 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--platform-accent-soft)] px-4 py-1.5 text-[12px] font-semibold tracking-[0.4px] text-[var(--platform-accent-text)] uppercase">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>3 Months FREE Hosting on All Plans</span>
          </span>
          <h1 className="platform-hero-h1 text-balance text-[var(--platform-text)]">
            Your Business. Your Website. Your Budget.
          </h1>
          <p className="platform-body-lg text-[var(--platform-text-secondary)]">
            Pay a simple one-time setup fee to launch your website, enjoy 3 months of free hosting,
            and continue with affordable monthly renewal from Month 4.
          </p>
        </header>

        {/* 2. Three Premium Pricing Cards */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-stretch">
          {PUBLIC_PRICING_PLANS.map((plan) => (
            <article
              key={plan.id}
              className={cn(
                "relative flex flex-col justify-between gap-6 rounded-[20px] border bg-[var(--platform-card)] p-7 shadow-xs transition-shadow hover:shadow-[var(--platform-shadow)] lg:p-8",
                plan.recommended
                  ? "border-2 border-[#F97316] ring-1 ring-[#F97316]/25"
                  : "border-[var(--platform-border)]"
              )}
            >
              {plan.recommended ? (
                <span className="absolute -top-3.5 left-7 rounded-full bg-[#F97316] px-3.5 py-1 text-[11px] font-bold tracking-wider text-white uppercase shadow-xs">
                  Recommended
                </span>
              ) : null}

              <div className="flex flex-col gap-5">
                <div>
                  <h2 className="font-[family-name:var(--font-platform-display)] text-[22px] font-bold text-[var(--platform-text)]">
                    {plan.name}
                  </h2>
                  <p className="mt-1 text-[14px] text-[var(--platform-text-secondary)]">
                    {plan.audience}
                  </p>
                </div>

                <div className="rounded-[14px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-4">
                  <div className="flex items-baseline gap-2">
                    <span className="font-[family-name:var(--font-platform-display)] text-[36px] leading-none font-bold text-[var(--platform-text)]">
                      {plan.setupPrice}
                    </span>
                    <span className="text-[13px] font-medium text-[var(--platform-text-secondary)]">
                      one-time setup
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--platform-border)] pt-2.5 text-[13px]">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {plan.freeHosting}
                    </span>
                    <span className="font-semibold text-[var(--platform-accent-text)]">
                      {plan.monthlyFromMonth4} from Month 4
                    </span>
                  </div>
                </div>

                <ul className="flex flex-col gap-3 text-[14px] text-[var(--platform-text)]">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--platform-accent)]"
                        aria-hidden="true"
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => handleSelect(plan.internalPackageId)}
                className={cn(
                  "inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] px-6 py-3 text-[14px] font-semibold leading-none transition-colors",
                  plan.recommended
                    ? "bg-[#F97316] text-white hover:bg-[#EA580C]"
                    : "border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] text-[var(--platform-text)] hover:border-[var(--platform-accent)]"
                )}
              >
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            </article>
          ))}
        </div>

        {/* 3. All Plans Include */}
        <div className="rounded-[20px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-7 lg:p-9">
          <h2 className="font-[family-name:var(--font-platform-display)] text-[22px] font-bold text-[var(--platform-text)]">
            All Plans Include
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {ALL_PLANS_INCLUDE.map((item) => (
              <div
                key={item}
                className="flex items-start gap-2.5 rounded-[12px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-3.5 text-[13px] font-medium text-[var(--platform-text)]"
              >
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F97316]" aria-hidden="true" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 4. Complete Comparison Table */}
        <div className="flex flex-col gap-5">
          <h2 className="font-[family-name:var(--font-platform-display)] text-[24px] font-bold text-[var(--platform-text)]">
            Compare Plans in Detail
          </h2>
          <div className="w-full max-w-full overflow-x-auto rounded-[18px] border border-[var(--platform-border)] bg-[var(--platform-card)] shadow-xs">
            <table className="w-full min-w-[640px] border-collapse text-left text-[14px]">
              <thead>
                <tr className="border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)]">
                  <th scope="col" className="px-5 py-4 font-semibold text-[var(--platform-text)]">
                    Feature
                  </th>
                  <th scope="col" className="px-5 py-4 font-semibold text-[var(--platform-text)]">
                    Starter
                  </th>
                  <th scope="col" className="px-5 py-4 font-bold text-[#F97316]">
                    Business (Recommended)
                  </th>
                  <th scope="col" className="px-5 py-4 font-semibold text-[var(--platform-text)]">
                    Premium
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--platform-border)]">
                {PRICING_COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature} className="hover:bg-[var(--platform-bg-secondary)]/50">
                    <th
                      scope="row"
                      className="px-5 py-3.5 font-medium text-[var(--platform-text)]"
                    >
                      {row.feature}
                    </th>
                    <td className="px-5 py-3.5 text-[var(--platform-text-secondary)]">
                      {row.starter}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-[var(--platform-text)]">
                      {row.business}
                    </td>
                    <td className="px-5 py-3.5 text-[var(--platform-text-secondary)]">
                      {row.premium}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 5. First-Year Cost Section */}
        <div className="flex flex-col gap-5">
          <div className="max-w-2xl">
            <h2 className="font-[family-name:var(--font-platform-display)] text-[24px] font-bold text-[var(--platform-text)]">
              Transparent First-Year Cost
            </h2>
            <p className="mt-1.5 text-[14px] text-[var(--platform-text-secondary)]">
              Includes one-time setup plus 9 paid hosting months (Months 1–3 are completely free).
            </p>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {PUBLIC_PRICING_PLANS.map((plan) => (
              <div
                key={plan.id}
                className="rounded-[16px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-6"
              >
                <p className="text-[13px] font-semibold text-[var(--platform-text-secondary)]">
                  {plan.name} — Year 1 Total
                </p>
                <p className="mt-2 font-[family-name:var(--font-platform-display)] text-[30px] font-bold text-[var(--platform-text)]">
                  {plan.firstYearTotal}
                </p>
                <p className="mt-1 text-[13px] text-[var(--platform-accent-text)]">
                  {plan.firstYearBreakdown}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* 6. Simple Hosting Timeline */}
        <div className="rounded-[20px] border border-slate-800 bg-[#0F172A] p-7 text-white lg:p-9">
          <h2 className="font-[family-name:var(--font-platform-display)] text-[22px] font-bold text-white">
            How Your Hosting Works
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { step: "01", title: "Website Setup", desc: "We configure your design, logo & catalogue." },
              { step: "02", title: "Launch", desc: "Your store goes live on fast cloud hosting." },
              { step: "03", title: "3 Months Free", desc: "Zero monthly hosting fees for your first 90 days." },
              { step: "04", title: "Monthly Renewal", desc: "Continue from ₹200/mo starting Month 4." },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-[14px] border border-slate-800 bg-[#1E293B]/80 p-4"
              >
                <span className="font-[family-name:var(--font-admin-mono)] text-[12px] font-bold text-[#FF9A62]">
                  STEP {item.step}
                </span>
                <h3 className="mt-1.5 text-[16px] font-bold text-white">{item.title}</h3>
                <p className="mt-1 text-[13px] text-slate-300">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* 7. FAQ Accordion */}
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
          <h2 className="text-center font-[family-name:var(--font-platform-display)] text-[24px] font-bold text-[var(--platform-text)]">
            Pricing Questions
          </h2>
          <div className="divide-y divide-[var(--platform-border)] overflow-hidden rounded-[16px] border border-[var(--platform-border)] bg-[var(--platform-card)]">
            {PRICING_FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={faq.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-[15px] font-semibold text-[var(--platform-text)] hover:bg-[var(--platform-bg-secondary)]"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-[var(--platform-text-muted)] transition-transform",
                        isOpen && "rotate-180"
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen ? (
                    <p className="px-5 pb-4 text-[14px] leading-relaxed text-[var(--platform-text-secondary)]">
                      {faq.a}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {/* 8. Final CTA */}
        <div className="flex flex-col items-center justify-between gap-6 rounded-[22px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-7 text-center sm:flex-row sm:text-left lg:p-10">
          <div>
            <h2 className="font-[family-name:var(--font-platform-display)] text-[24px] font-bold text-[var(--platform-text)] lg:text-[28px]">
              Ready to Take Your Business Online?
            </h2>
            <p className="mt-1.5 text-[15px] text-[var(--platform-text-secondary)]">
              Book a free demo or chat with us on WhatsApp to pick the right plan.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href="#contact"
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[10px] bg-[#F97316] px-6 py-3 text-[14px] font-semibold leading-none text-white transition-colors hover:bg-[#EA580C]"
            >
              <span>Book a Free Demo</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
            <a
              href={`https://wa.me/${PLATFORM_AGENCY_CONFIG.whatsappDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-card)] px-6 py-3 text-[14px] font-semibold leading-none text-[var(--platform-text)] transition-colors hover:border-[#F97316]"
            >
              <MessageCircle className="h-4 w-4 shrink-0 text-[#F97316]" aria-hidden="true" />
              <span>Chat on WhatsApp</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
