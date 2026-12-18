"use client";

import React from "react";
import { usePlatformAppearance } from "../PlatformThemeProvider";

export function HowItWorksSection() {
  const { t } = usePlatformAppearance();

  return (
    <section
      id="how-it-works"
      data-scroll-reveal
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] py-20 lg:py-24"
    >
      <div className="platform-container flex flex-col gap-10 lg:gap-12">
        <header className="max-w-3xl">
          <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase sm:text-[13px]">
            {t.howItWorks.eyebrow}
          </span>
          <h2 className="platform-section-h2 mt-2.5 text-[var(--platform-text)]">
            {t.howItWorks.title}
          </h2>
        </header>

        <div data-stagger-group className="relative grid grid-cols-1 gap-5 md:grid-cols-5">
          {t.howItWorks.steps.map((item, idx) => {
            const isFinal = idx === t.howItWorks.steps.length - 1;
            return (
              <div
                key={item.step}
                data-stagger-item
                className={
                  isFinal
                    ? "flex flex-col gap-2.5 rounded-[14px] border-2 border-[var(--platform-accent)] bg-[var(--platform-card)] p-6 shadow-xs"
                    : "flex flex-col gap-2.5 rounded-[14px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-6 shadow-xs"
                }
              >
                <span className="font-[family-name:var(--font-admin-mono)] text-[13px] font-semibold text-[var(--platform-accent-text)]">
                  {item.step}
                </span>
                <h3 className="font-[family-name:var(--font-platform-display)] text-[18px] font-bold text-[var(--platform-text)] lg:text-[20px]">
                  {item.title}
                </h3>
                <p className="platform-body text-[var(--platform-text-secondary)]">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
