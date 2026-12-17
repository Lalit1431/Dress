"use client";

import React from "react";
import Image from "next/image";
import { useBrand } from "@/components/shared/providers/PlatformProvider";

export function HeroFashionModel() {
  const { brand } = useBrand();
  const ph = brand.homepage.premiumHero;

  return (
    <div
      data-hero-model
      className="pointer-events-none relative z-20 mx-auto flex w-[230px] justify-center will-change-transform sm:w-[270px] lg:w-[265px] xl:w-[280px]"
    >
      <div className="relative aspect-[458/927] w-full">
        <Image
          src={ph.modelImage}
          alt={ph.modelImageAlt}
          fill
          preload
          fetchPriority="high"
          sizes="(max-width: 640px) 230px, 280px"
          className="object-contain object-bottom drop-shadow-[0_24px_38px_rgba(36,33,36,0.22)]"
        />
      </div>
    </div>
  );
}
