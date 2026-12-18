"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { usePlatformAppearance } from "../PlatformThemeProvider";

export function AdminShowcaseSection() {
  const { t } = usePlatformAppearance();

  return (
    <section
      data-scroll-reveal
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg)] py-20 lg:py-24"
    >
      <div className="platform-container grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="flex flex-col gap-5 lg:col-span-5">
          <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase sm:text-[13px]">
            {t.adminShowcase.eyebrow}
          </span>
          <h2 className="platform-section-h2 text-balance text-[var(--platform-text)]">
            {t.adminShowcase.title}
          </h2>
          <p className="platform-body-lg text-[var(--platform-text-secondary)]">
            {t.adminShowcase.description}
          </p>

          <ul className="grid grid-cols-1 gap-3 text-[15px] text-[var(--platform-text)] sm:grid-cols-2 lg:text-[16px]">
            {t.adminShowcase.modules.map((mod) => (
              <li key={mod} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--platform-accent)]" aria-hidden="true" />
                <span>{mod}</span>
              </li>
            ))}
          </ul>

          <div className="pt-2">
            <Link
              href="/demo/admin"
              className="platform-cta-btn rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-6 text-[var(--platform-text)] transition-colors hover:border-[var(--platform-accent)] hover:bg-[var(--platform-surface-subtle)]"
            >
              <span>{t.adminShowcase.previewCta}</span>
              <ArrowRight className="h-4 w-4 text-[var(--platform-accent)]" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="flex flex-col gap-5 rounded-[18px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-6 shadow-xs lg:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--platform-border)] pb-4">
              <span className="text-[15px] font-semibold text-[var(--platform-text)] lg:text-[16px]">
                {t.adminShowcase.workspaceLabel}
              </span>
              <span className="rounded-full bg-[var(--platform-accent-soft)] px-3.5 py-1 text-[12px] font-semibold text-[var(--platform-accent-text)]">
                {t.adminShowcase.badge}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {t.adminShowcase.cards.map((card) => (
                <div
                  key={card.label}
                  className="rounded-[14px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-5"
                >
                  <p className="text-[11px] font-semibold tracking-wider text-[var(--platform-text-muted)] uppercase sm:text-[12px]">
                    {card.label}
                  </p>
                  <p className="mt-2 font-[family-name:var(--font-platform-display)] text-[17px] font-bold text-[var(--platform-text)] lg:text-[19px]">
                    {card.title}
                  </p>
                  <p className="mt-1.5 text-[13px] leading-[20px] text-[var(--platform-text-secondary)] lg:text-[14px]">
                    {card.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
