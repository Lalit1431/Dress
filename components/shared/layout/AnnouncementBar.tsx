"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useBrand, useFeatures } from "@/components/shared/providers/PlatformProvider";

export function AnnouncementBar() {
  const { brand } = useBrand();
  const { hasFeature } = useFeatures();
  const [index, setIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const prefersReduced = useReducedMotion();
  const announcements = brand.homepage.announcements;
  const canAnimate = hasFeature("gsapAnimations");

  useEffect(() => {
    if (!canAnimate || isPaused || prefersReduced || announcements.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % announcements.length);
    }, 3800);
    return () => window.clearInterval(timer);
  }, [canAnimate, announcements.length, isPaused, prefersReduced]);

  const activeText = announcements[index % announcements.length] ?? brand.tagline;

  return (
    <div
      className="border-gold/20 bg-deep-burgundy text-ivory relative z-50 border-b"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      role="region"
      aria-label="Store announcements"
    >
      <div className="mx-auto flex h-9 max-w-[1440px] items-center justify-center px-4">
        <div className="relative flex h-6 w-full max-w-xl items-center justify-center overflow-hidden">
          {canAnimate ? (
            <AnimatePresence mode="wait">
              <motion.p
                key={activeText}
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                className="text-ivory/95 text-center text-[10px] font-medium tracking-[0.24em] uppercase sm:text-[11px]"
              >
                {activeText}
              </motion.p>
            </AnimatePresence>
          ) : (
            <p className="text-ivory/95 text-center text-[10px] font-medium tracking-[0.24em] uppercase sm:text-[11px]">
              {announcements[0] ?? brand.tagline}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
