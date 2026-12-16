"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { siteConfig } from "@/config/site";

export function AnnouncementBar() {
  const [index, setIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const prefersReduced = useReducedMotion();
  const announcements = siteConfig.announcements;

  useEffect(() => {
    if (isPaused || prefersReduced) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % announcements.length);
    }, 3800);
    return () => window.clearInterval(timer);
  }, [announcements.length, isPaused, prefersReduced]);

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
          <AnimatePresence mode="wait">
            <motion.p
              key={announcements[index]}
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
              className="text-ivory/95 text-center text-[10px] font-medium tracking-[0.24em] uppercase sm:text-[11px]"
            >
              {announcements[index]}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
