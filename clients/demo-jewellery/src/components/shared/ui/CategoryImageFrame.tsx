"use client";

import React, { useState } from "react";
import Image from "next/image";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

interface CategoryImageFrameProps {
  src?: string | null;
  alt: string;
  sizes?: string;
  className?: string;
  placeholderClassName?: string;
  iconClassName?: string;
}

export function CategoryImageFrame({
  src,
  alt,
  sizes,
  className,
  placeholderClassName,
  iconClassName,
}: CategoryImageFrameProps) {
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const cleanSrc = (src ?? "").trim();
  const broken = Boolean(cleanSrc) && brokenSrc === cleanSrc;

  if (!cleanSrc || broken) {
    return (
      <div
        aria-label={alt}
        className={cn(
          "flex h-full w-full items-center justify-center bg-[#EFEAE2] text-[#8E857D]",
          placeholderClassName
        )}
      >
        <ImageOff className={cn("h-6 w-6 opacity-60", iconClassName)} aria-hidden="true" />
      </div>
    );
  }

  return (
    <Image
      src={cleanSrc}
      alt={alt}
      fill
      sizes={sizes}
      onError={() => setBrokenSrc(cleanSrc)}
      className={className}
    />
  );
}
