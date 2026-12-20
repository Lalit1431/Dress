"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function AnimatedSVGArrow({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 110 86"
      fill="none"
      aria-hidden="true"
      className={cn("h-16 w-20 text-charcoal/80", className)}
    >
      {/* Hand-drawn looping curved stem */}
      <path
        data-hero-arrow-path
        d="M84 10 C102 18, 102 44, 78 46 C54 48, 46 28, 62 24 C76 20, 74 52, 46 66 C34 72, 22 74, 14 70"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Arrowhead */}
      <path
        data-hero-arrow-head
        d="M23 62 L12 70 L23 78"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AnimatedSVGSquiggle({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 92 36"
      fill="none"
      aria-hidden="true"
      data-hero-float
      className={cn("h-8 w-20 text-charcoal/80 will-change-transform", className)}
    >
      <path
        data-hero-squiggle-path
        d="M5 27 L17 11 L26 23 L40 7 L51 22 L66 6 L75 19 L87 5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
