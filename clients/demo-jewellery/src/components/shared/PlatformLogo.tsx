import React from "react";
import { cn } from "@/lib/utils";

const PLATFORM_BRAND = {
  name: "WebBharari",
  assets: {
    appIconSvg: "/branding/app-icon.svg",
    logoHorizontalSvg: "/branding/logo-horizontal.svg",
    logoDarkSvg: "/branding/logo-dark.svg",
  },
} as const;

interface PlatformLogoProps {
  variant?: "horizontal" | "icon";
  surface?: "auto" | "light" | "dark";
  alt?: string;
  className?: string;
}

/**
 * Renders unmodified WebBharari logo assets from `/public/branding/`
 * tailored to light (`#FFFFFF`) and dark (`#0B1220` / `#102544`) surfaces.
 */
export function PlatformLogo({
  variant = "horizontal",
  surface = "auto",
  alt = PLATFORM_BRAND.name,
  className,
}: PlatformLogoProps) {
  if (variant === "icon") {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={PLATFORM_BRAND.assets.appIconSvg}
        alt={alt}
        className={cn("h-9 w-9 shrink-0 rounded-[8px] object-contain", className)}
      />
    );
  }

  if (surface === "light") {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={PLATFORM_BRAND.assets.logoHorizontalSvg}
        alt={alt}
        className={cn("h-8 w-auto shrink-0 object-contain sm:h-9", className)}
      />
    );
  }

  if (surface === "dark") {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={PLATFORM_BRAND.assets.logoDarkSvg}
        alt={alt}
        className={cn(
          "h-9 w-auto shrink-0 rounded-[6px] border border-[#1E3557] object-contain sm:h-10",
          className
        )}
      />
    );
  }

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={PLATFORM_BRAND.assets.logoHorizontalSvg}
        alt={alt}
        className={cn("h-8 w-auto shrink-0 object-contain sm:h-9 dark:hidden", className)}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={PLATFORM_BRAND.assets.logoDarkSvg}
        alt={alt}
        className={cn(
          "hidden h-9 w-auto shrink-0 rounded-[6px] border border-[#1E3557] object-contain sm:h-10 dark:block",
          className
        )}
      />
    </>
  );
}
