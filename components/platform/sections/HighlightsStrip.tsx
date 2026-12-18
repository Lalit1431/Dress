"use client";

import React from "react";
import {
  Headphones,
  IndianRupee,
  LayoutTemplate,
  MessageCircle,
  Palette,
  Smartphone,
} from "lucide-react";
import { usePlatformAppearance } from "../PlatformThemeProvider";

const HIGHLIGHT_ICONS = [
  LayoutTemplate,
  Smartphone,
  IndianRupee,
  Palette,
  MessageCircle,
  Headphones,
];

export function HighlightsStrip() {
  const { t } = usePlatformAppearance();

  return (
    <section
      aria-label="Platform Highlights"
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] py-7"
    >
      <div className="platform-container grid grid-cols-2 gap-5 md:grid-cols-3 lg:grid-cols-6">
        {t.highlights.map((label, idx) => {
          const Icon = HIGHLIGHT_ICONS[idx % HIGHLIGHT_ICONS.length];
          return (
            <div key={label} className="flex items-center gap-3">
              <Icon className="h-5 w-5 shrink-0 text-[var(--platform-accent)]" aria-hidden="true" />
              <span className="text-[13px] leading-[18px] font-semibold text-[var(--platform-text)] xl:text-[14px]">
                {label}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
