"use client";

import React, { useMemo, useState } from "react";
import { useBrand } from "@/components/shared/providers/PlatformProvider";
import { FeatureGate } from "@/components/shared/FeatureGate";
import { BrandStory } from "@/components/shared/sections/BrandStory";
import { InstagramGallery } from "@/components/shared/sections/InstagramGallery";
import { Newsletter } from "@/components/shared/sections/Newsletter";
import { ResellerSection } from "@/components/shared/sections/ResellerSection";
import { JewelleryAtelierBanner } from "@/components/jewellery/templates/maison/JewelleryAtelierBanner";
import { JewelleryCategoryShowcase } from "@/components/jewellery/templates/maison/JewelleryCategoryShowcase";
import { JewelleryHeroSection } from "@/components/jewellery/templates/maison/JewelleryHeroSection";
import { JewelleryOccasionShowcase } from "@/components/jewellery/templates/maison/JewelleryOccasionShowcase";
import { JewelleryProductShowcase } from "@/components/jewellery/templates/maison/JewelleryProductShowcase";
import { JewelleryTrustBar } from "@/components/jewellery/shared/JewelleryTrustBar";
import { resolveJewelleryConfig } from "@/lib/storefront/jewellery-helpers";
import { OverrideSlotRenderer } from "@/lib/templates/component-registry";

export function JewelleryHomepage() {
  const { brand } = useBrand();
  const jCfg = useMemo(() => resolveJewelleryConfig(brand), [brand]);
  const [activeHeroLine, setActiveHeroLine] = useState<"luxury" | "fashion">(
    jCfg.defaultActiveTab
  );

  return (
    <div data-package-view="jewellery" data-template-version="1.0.0" data-jewellery-style={jCfg.styleMode}>
      <OverrideSlotRenderer
        slot="Hero"
        slotProps={{ activeLine: activeHeroLine }}
        fallback={
          <JewelleryHeroSection
            activeLine={activeHeroLine}
            onLineChange={setActiveHeroLine}
          />
        }
      />
      <JewelleryTrustBar />
      <JewelleryCategoryShowcase />
      <JewelleryProductShowcase preferredLine={activeHeroLine} />
      <FeatureGate feature="editorialBanner">
        <JewelleryAtelierBanner />
      </FeatureGate>
      <FeatureGate feature="occasionSection">
        <JewelleryOccasionShowcase />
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
