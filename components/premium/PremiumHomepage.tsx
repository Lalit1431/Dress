"use client";

import React from "react";
import { AnimatedHeroSection } from "@/components/home/AnimatedHeroSection";
import { BrandHighlights } from "@/components/home/BrandHighlights";
import { CategoryGrid } from "@/components/home/CategoryGrid";
import { TrendingSection } from "@/components/home/TrendingSection";
import { EditorialBanner } from "@/components/home/EditorialBanner";
import { NewArrivalsSection } from "@/components/home/NewArrivalsSection";
import { OccasionSection } from "@/components/home/OccasionSection";
import { InstagramGallery } from "@/components/home/InstagramGallery";
import { ResellerSection } from "@/components/home/ResellerSection";
import { BrandStory } from "@/components/home/BrandStory";
import { Newsletter } from "@/components/home/Newsletter";
import { FeatureGate } from "@/components/shared/FeatureGate";

export function PremiumHomepage() {
  return (
    <div data-package-view="premium">
      <AnimatedHeroSection />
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
