"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface DecorativeStarProps {
  variant?: "fourPoint" | "petalDual";
  className?: string;
  idle?: boolean;
}

export function DecorativeStar({
  variant = "fourPoint",
  className,
  idle = true,
}: DecorativeStarProps) {
  if (variant === "petalDual") {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        {...(idle ? { "data-hero-idle-star": true } : {})}
        className={cn("h-10 w-10 will-change-transform", className)}
      >
        {/* Top & Bottom Burgundy petals */}
        <path
          d="M32 4C37 16 37 25 32 32C27 25 27 16 32 4Z"
          fill="#651C32"
        />
        <path
          d="M32 60C37 48 37 39 32 32C27 39 27 48 32 60Z"
          fill="#651C32"
        />
        {/* Left & Right Charcoal/Gold petals */}
        <path
          d="M4 32C16 27 25 27 32 32C25 37 16 37 4 32Z"
          fill="#242124"
        />
        <path
          d="M60 32C48 27 39 27 32 32C39 37 48 37 60 32Z"
          fill="#242124"
        />
        <circle cx="32" cy="32" r="3.5" fill="#C5A46D" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
      {...(idle ? { "data-hero-idle-star": true } : {})}
      className={cn("h-5 w-5 text-gold will-change-transform", className)}
    >
      <path d="M16 1C17.5 9.8 22.2 14.5 31 16C22.2 17.5 17.5 22.2 16 31C14.5 22.2 9.8 17.5 1 16C9.8 14.5 14.5 9.8 16 1Z" />
    </svg>
  );
}
