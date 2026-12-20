"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePlatformAppearance } from "../PlatformThemeProvider";

export function FaqAccordionSection() {
  const { t } = usePlatformAppearance();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      data-scroll-reveal
      className="border-b border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] py-20 lg:py-24"
    >
      <div className="platform-container">
        <div className="mx-auto flex max-w-4xl flex-col gap-8">
          <header className="text-center">
            <span className="text-[12px] font-semibold tracking-[0.45px] text-[var(--platform-accent-text)] uppercase sm:text-[13px]">
              {t.faq.eyebrow}
            </span>
            <h2 className="platform-section-h2 mt-2.5 text-[var(--platform-text)]">
              {t.faq.title}
            </h2>
          </header>

          <div className="flex flex-col gap-3.5">
            {t.faq.items.map((item, idx) => {
              const isOpen = openIndex === idx;
              const panelId = `platform-faq-panel-${idx}`;
              const btnId = `platform-faq-btn-${idx}`;
              return (
                <div
                  key={item.q}
                  className="rounded-[14px] border border-[var(--platform-border)] bg-[var(--platform-card)]"
                >
                  <h3>
                    <button
                      id={btnId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenIndex(isOpen ? null : idx)}
                      className="flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-5 text-left text-[16px] font-semibold text-[var(--platform-text)] focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none sm:text-[17px]"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={cn(
                          "h-5 w-5 shrink-0 text-[var(--platform-text-muted)] transition-transform duration-200",
                          isOpen && "rotate-180 text-[var(--platform-accent)]"
                        )}
                        aria-hidden="true"
                      />
                    </button>
                  </h3>
                  {isOpen ? (
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={btnId}
                      className="platform-body border-t border-[var(--platform-border)] px-6 py-5 text-[var(--platform-text-secondary)]"
                    >
                      {item.a}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
