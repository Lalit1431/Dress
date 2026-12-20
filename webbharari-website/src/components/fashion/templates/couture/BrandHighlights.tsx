"use client";

import React from "react";
import { Briefcase, Globe, MessageCircle, Sparkles } from "lucide-react";
import { usePlatform } from "@/components/shared/providers/PlatformProvider";
import { EditorialReveal } from "@/components/shared/ui/MotionPrimitives";

const iconMap = {
  sparkles: Sparkles,
  globe: Globe,
  briefcase: Briefcase,
  message: MessageCircle,
};

export function BrandHighlights() {
  const { brandHighlights } = usePlatform();

  return (
    <section aria-label="Brand highlights" className="border-gold/25 border-b bg-white/75">
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-12 lg:py-9">
        <div className="lg:divide-gold/25 grid grid-cols-2 gap-6 lg:grid-cols-4 lg:gap-0 lg:divide-x">
          {brandHighlights.map((item, idx) => {
            const Icon = iconMap[item.icon];
            return (
              <EditorialReveal
                key={item.id}
                delay={idx * 0.08}
                y={14}
                className="flex flex-col items-start gap-2.5 lg:px-8 first:lg:pl-0 last:lg:pr-0"
              >
                <div className="border-gold/35 bg-ivory text-burgundy flex h-9 w-9 items-center justify-center border">
                  <Icon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-charcoal text-sm font-medium tracking-wide sm:text-base">
                    {item.title}
                  </h2>
                  <p className="text-muted-text mt-0.5 text-xs leading-relaxed">{item.detail}</p>
                </div>
              </EditorialReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
