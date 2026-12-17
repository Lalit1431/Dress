"use client";

import React from "react";
import { PLATFORM_UPCOMING_CATEGORIES } from "@/config/platform-marketing.config";
import { usePlatformAppearance } from "../PlatformThemeProvider";

export function IndustriesSection() {
  const { lang, t } = usePlatformAppearance();

  const items = [
    {
      name: lang === "mr" ? "फॅशन आणि बुटीक" : "Fashion & Boutiques",
      available: true,
    },
    {
      name: lang === "mr" ? "सराफा आणि ज्वेलरी" : "Jewellery",
      available: true,
    },
    ...PLATFORM_UPCOMING_CATEGORIES.map((c) => ({
      name: lang === "mr" ? c.nameMr : c.name,
      available: false,
    })),
    {
      name: lang === "mr" ? "रिटेल स्टोअर्स" : "Retail Businesses",
      available: false,
    },
    {
      name: lang === "mr" ? "स्थानिक व्यवसाय" : "Local Businesses",
      available: false,
    },
  ];

  return (
    <section
      data-scroll-reveal
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] py-16 lg:py-20"
    >
      <div className="platform-container flex flex-col gap-8">
        <header className="max-w-3xl">
          <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase sm:text-[13px]">
            {t.industries.eyebrow}
          </span>
          <h2 className="platform-section-h2 mt-2.5 text-[var(--platform-text)]">
            {t.industries.title}
          </h2>
          <p className="platform-body-lg mt-2.5 text-[var(--platform-text-secondary)]">
            {t.industries.subtitle}
          </p>
        </header>

        <div className="flex flex-wrap gap-3">
          {items.map((item) => (
            <span
              key={item.name}
              className="inline-flex items-center gap-2.5 rounded-full border border-[var(--platform-border)] bg-[var(--platform-card)] px-5 py-2.5 text-[14px] font-medium text-[var(--platform-text)] sm:text-[15px]"
            >
              <span>{item.name}</span>
              <span
                className={
                  item.available
                    ? "rounded-full bg-[var(--platform-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--platform-accent-text)]"
                    : "rounded-full bg-[var(--platform-bg-secondary)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--platform-text-muted)]"
                }
              >
                {item.available ? t.industries.liveTag : t.industries.upcomingTag}
              </span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
