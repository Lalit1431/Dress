"use client";

import React from "react";
import { FeatureGate } from "@/components/shared/FeatureGate";
import { BrandStory } from "@/components/shared/sections/BrandStory";
import { InstagramGallery } from "@/components/shared/sections/InstagramGallery";
import { Newsletter } from "@/components/shared/sections/Newsletter";
import { ResellerSection } from "@/components/shared/sections/ResellerSection";
import { OverrideSlotRenderer } from "@/lib/templates/component-registry";
import { AnimatedHeroSection } from "./AnimatedHeroSection";
import { BrandHighlights } from "./BrandHighlights";
import { CategoryGrid } from "./CategoryGrid";
import { EditorialBanner } from "./EditorialBanner";
import { NewArrivalsSection } from "./NewArrivalsSection";
import { OccasionSection } from "./OccasionSection";
import { TrendingSection } from "./TrendingSection";

/**
 * Fashion Couture Template v1.1.0 — distinct versioned homepage edition
 * emphasizing Trending & Bridal Editorial Campaign earlier in scroll order
 * while leaving pinned v1.0.0 tenants completely untouched.
 */
export function PremiumHomepageV110() {
  return (
    <div data-package-view="business" data-template-version="1.1.0">
      <OverrideSlotRenderer slot="Hero" fallback={<AnimatedHeroSection />} />
      <BrandHighlights />
      <TrendingSection />
      <FeatureGate feature="editorialBanner">
        <EditorialBanner />
      </FeatureGate>
      <CategoryGrid />
      <NewArrivalsSection />
      <FeatureGate feature="occasionSection">
        <OccasionSection />
      </FeatureGate>
      <FeatureGate feature="instagramGallery">
        <InstagramGallery />
      </FeatureGate>
      <FeatureGate feature="resellerEnquiries">
        <ResellerSection />
      </FeatureGate>
      <BrandStory />
      <Newsletter />
    </div>
  );
}
