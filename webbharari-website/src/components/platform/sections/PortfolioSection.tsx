"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";
import { usePlatformAppearance } from "../PlatformThemeProvider";

export function PortfolioSection() {
  const { t } = usePlatformAppearance();

  return (
    <section
      data-scroll-reveal
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg)] py-16 lg:py-20"
    >
      <div className="platform-container grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase sm:text-[13px]">
            {t.portfolio.eyebrow}
          </span>
          <h2 className="platform-section-h2 mt-2.5 text-[var(--platform-text)]">
            {t.portfolio.title}
          </h2>
          <p className="platform-body-lg mt-3 text-[var(--platform-text-secondary)]">
            {t.portfolio.description}
          </p>
        </div>

        <div className="lg:col-span-7">
          <div className="flex items-start gap-5 rounded-[16px] border border-dashed border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] p-7 lg:p-8">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[var(--platform-accent-soft)] text-[var(--platform-accent-text)]">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-[family-name:var(--font-platform-display)] text-[18px] font-bold text-[var(--platform-text)] lg:text-[20px]">
                {t.portfolio.noteTitle}
              </h3>
              <p className="platform-body mt-1.5 text-[var(--platform-text-secondary)]">
                {t.portfolio.noteBody}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
