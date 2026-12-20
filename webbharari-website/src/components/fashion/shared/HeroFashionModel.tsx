"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useBrand } from "@/components/shared/providers/PlatformProvider";

export function HeroFashionModel() {
  const { brand } = useBrand();
  const ph = brand.homepage.premiumHero;
  const [src, setSrc] = useState(ph.modelImage || "/images/hero/hero-1-main.jpg");

  return (
    <div
      data-hero-model
      className="pointer-events-none relative z-20 mx-auto flex w-[230px] justify-center will-change-transform sm:w-[270px] lg:w-[270px] xl:w-[280px]"
    >
      <div className="relative aspect-[458/927] w-full">
        <Image
          src={src}
          alt={ph.modelImageAlt}
          fill
          preload
          fetchPriority="high"
          sizes="(max-width: 640px) 230px, 280px"
          onError={() => setSrc("/images/hero/hero-1-main.jpg")}
          className="object-contain object-bottom drop-shadow-[0_24px_38px_rgba(36,33,36,0.22)]"
        />
      </div>
    </div>
  );
}
