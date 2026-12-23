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

export function PremiumHomepage() {
  return (
    <div data-package-view="business" data-template-version="1.0.0">
      <OverrideSlotRenderer slot="Hero" fallback={<AnimatedHeroSection />} />
      <BrandHighlights />
      <CategoryGrid />
      <TrendingSection />
      <FeatureGate feature="editorialBanner">
        <EditorialBanner />
      </FeatureGate>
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
