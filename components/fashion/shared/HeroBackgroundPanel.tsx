"use client";

import React from "react";

export function HeroBackgroundPanel() {
  return (
    <div
      data-hero-panel
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-[13%] bottom-[11%] z-10 w-[76%] max-w-[270px] -translate-x-1/2 overflow-hidden rounded-[26px] border border-gold/45 bg-gradient-to-b from-burgundy via-burgundy to-deep-burgundy shadow-[0_32px_70px_-24px_rgba(66,16,32,0.58)] will-change-transform sm:max-w-[300px] sm:rounded-[34px] lg:max-w-[280px] xl:max-w-[295px]"
    >
      {/* Subtle decorative gold & soft-rose floral mandala filigree inside the burgundy panel */}
      <svg
        viewBox="0 0 400 500"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.22]"
      >
        <g stroke="#DAC196" strokeWidth="1.05">
          <circle cx="200" cy="250" r="158" />
          <circle cx="200" cy="250" r="116" strokeDasharray="4 6" />
          <circle cx="200" cy="250" r="72" />
          {/* Primary lotus petals */}
          <path d="M200 62 C232 126, 232 174, 200 220 C168 174, 168 126, 200 62 Z" />
          <path d="M200 438 C232 374, 232 326, 200 280 C168 326, 168 374, 200 438 Z" />
          <path d="M12 250 C76 218, 124 218, 170 250 C124 282, 76 282, 12 250 Z" />
          <path d="M388 250 C324 218, 276 218, 230 250 C276 282, 324 282, 388 250 Z" />
          {/* Diagonal secondary petals */}
          <path d="M68 118 C128 152, 160 184, 178 228 C134 210, 102 178, 68 118 Z" />
          <path d="M332 118 C272 152, 240 184, 222 228 C266 210, 298 178, 332 118 Z" />
          <path d="M68 382 C128 348, 160 316, 178 272 C134 290, 102 322, 68 382 Z" />
          <path d="M332 382 C272 348, 240 316, 222 272 C266 290, 298 322, 332 382 Z" />
        </g>
        {/* Subtle corner lotus arches */}
        <path
          d="M28 52 Q28 24 56 24 M344 24 Q372 24 372 52 M28 448 Q28 476 56 476 M344 476 Q372 476 372 448"
          stroke="#EAC9CE"
          strokeWidth="1.2"
        />
      </svg>

      {/* Soft warm radial aura behind the model silhouette + subtle bottom depth vignette */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(234,201,206,0.16),transparent_62%)]" />
      <div className="absolute inset-0 bg-gradient-to-t from-deep-burgundy/60 via-transparent to-transparent" />
    </div>
  );
}
