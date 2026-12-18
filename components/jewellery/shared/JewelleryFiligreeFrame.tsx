import React from "react";
import { cn } from "@/lib/utils";

/**
 * Antique gold filigree crest & corner flourish inspired by royal Maharashtrian
 * luxury jewellery framing (no external SVG assets required).
 */
export function JewelleryFiligreeCrest({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 28"
      fill="none"
      aria-hidden="true"
      className={cn("h-6 w-44 text-gold", className)}
    >
      <path
        d="M8 14h62M150 14h62"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeOpacity="0.65"
      />
      <path
        d="M78 14c8-9 20-9 32 0-12 9-24 9-32 0Zm32 0c12-9 24-9 32 0-8 9-20 9-32 0Z"
        stroke="currentColor"
        strokeWidth="1.1"
      />
      <circle cx="110" cy="14" r="3" fill="currentColor" />
      <circle cx="72" cy="14" r="1.5" fill="currentColor" />
      <circle cx="148" cy="14" r="1.5" fill="currentColor" />
    </svg>
  );
}

export function JewelleryCornerFiligree({
  position = "bottom-left",
  className,
}: {
  position?: "bottom-left" | "top-right";
  className?: string;
}) {
  const transform = position === "top-right" ? "rotate(180 60 60)" : undefined;
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={cn("pointer-events-none h-24 w-24 text-gold/60", className)}
    >
      <g transform={transform}>
        <path
          d="M12 12v96h96"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeOpacity="0.55"
        />
        <path
          d="M18 96c0-24 14-38 36-38-14 0-22-8-22-20 0-8 6-14 14-14 7 0 11 5 11 11 0 5-4 9-9 9"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <path
          d="M28 102c20 0 34-10 42-26 6 12 18 18 32 18"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
        <circle cx="24" cy="96" r="2.2" fill="currentColor" />
      </g>
    </svg>
  );
}
