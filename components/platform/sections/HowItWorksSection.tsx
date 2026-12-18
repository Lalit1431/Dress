"use client";

import React from "react";
import {
  CreditCard,
  ImagePlus,
  LayoutTemplate,
  Palette,
  Rocket,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { usePlatformAppearance } from "../PlatformThemeProvider";

const STEP_ICONS = [
  LayoutTemplate,
  CreditCard,
  ImagePlus,
  Palette,
  Rocket,
] as const;

export function HowItWorksSection() {
  const { t } = usePlatformAppearance();

  return (
    <section
      id="how-it-works"
      data-scroll-reveal
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] py-20 lg:py-28"
    >
      <div className="platform-container flex flex-col gap-12 lg:gap-14">
        <header className="max-w-3xl">
          <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase sm:text-[13px]">
            {t.howItWorks.eyebrow}
          </span>
          <h2 className="platform-section-h2 mt-3 text-balance text-[var(--platform-text)]">
            {t.howItWorks.title}
          </h2>
        </header>

        <div className="relative">
          {/* Desktop horizontal timeline connector */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-9 right-[10%] left-[10%] hidden h-[2px] bg-gradient-to-r from-[var(--platform-border)] via-[var(--platform-accent)]/45 to-[var(--platform-accent)] lg:block"
          />

          <ol
            data-stagger-group
            className="relative grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-5 lg:gap-5"
          >
            {t.howItWorks.steps.map((item, idx) => {
              const isFinal = idx === t.howItWorks.steps.length - 1;
              const Icon = STEP_ICONS[idx] ?? Rocket;

              return (
                <li
                  key={item.step}
                  data-stagger-item
                  className={cn(
                    "group relative flex flex-col gap-4 rounded-[16px] border bg-[var(--platform-card)] p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[var(--platform-shadow)]",
                    isFinal
                      ? "border-[var(--platform-accent)] ring-1 ring-[var(--platform-accent)]/20"
                      : "border-[var(--platform-border)] hover:border-[var(--platform-accent)]/50"
                  )}
                >
                  {/* Node Header: Icon + Prominent Step Number */}
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={cn(
                        "relative z-10 inline-flex h-12 w-12 items-center justify-center rounded-[12px] border transition-transform duration-300 group-hover:scale-105",
                        isFinal
                          ? "border-[var(--platform-accent)] bg-[var(--platform-accent)] text-[var(--platform-on-accent)] shadow-sm"
                          : "border-[var(--platform-border)] bg-[#0F172A] text-white dark:bg-[#1E293B]"
                      )}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>

                    <span
                      className={cn(
                        "font-[family-name:var(--font-admin-mono)] text-[26px] leading-none font-bold tracking-tight transition-colors",
                        isFinal
                          ? "text-[var(--platform-accent)]"
                          : "text-[var(--platform-text-muted)]/45 group-hover:text-[var(--platform-accent-text)]"
                      )}
                    >
                      {item.step}
                    </span>
                  </div>

                  {/* Step Content */}
                  <div className="flex flex-col gap-2 pt-1">
                    <h3 className="font-[family-name:var(--font-platform-display)] text-[19px] leading-snug font-bold text-[var(--platform-text)]">
                      {item.title}
                    </h3>
                    <p className="platform-body text-[14px] leading-relaxed text-[var(--platform-text-secondary)]">
                      {item.desc}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
