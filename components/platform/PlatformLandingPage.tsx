"use client";

import React, { useState } from "react";
import { usePlatformLandingMotion } from "@/hooks/usePlatformLandingMotion";
import type { PackageType } from "@/types/platform";
import { PlatformShell } from "./PlatformShell";
import { AdminShowcaseSection } from "./sections/AdminShowcaseSection";
import { CustomizationShowcaseSection } from "./sections/CustomizationShowcaseSection";
import { FaqAccordionSection } from "./sections/FaqAccordionSection";
import { FeaturesBentoSection } from "./sections/FeaturesBentoSection";
import { HighlightsStrip } from "./sections/HighlightsStrip";
import { HowItWorksSection } from "./sections/HowItWorksSection";
import { IndustriesSection } from "./sections/IndustriesSection";
import { LeadEnquirySection } from "./sections/LeadEnquirySection";
import { LiveDemoSection } from "./sections/LiveDemoSection";
import { PlatformHeroSection } from "./sections/PlatformHeroSection";
import { PortfolioSection } from "./sections/PortfolioSection";
import { PricingSection } from "./sections/PricingSection";
import { TemplateMarketplaceSection } from "./sections/TemplateMarketplaceSection";

function PlatformLandingInner() {
  const scopeRef = usePlatformLandingMotion();
  const [selectedPlan, setSelectedPlan] = useState<PackageType>("premium");

  return (
    <div ref={scopeRef}>
      <PlatformHeroSection />
      <HighlightsStrip />
      <TemplateMarketplaceSection />
      <LiveDemoSection />
      <FeaturesBentoSection />
      <CustomizationShowcaseSection />
      <PricingSection onSelectPlan={(pkg) => setSelectedPlan(pkg)} />
      <HowItWorksSection />
      <AdminShowcaseSection />
      <IndustriesSection />
      <PortfolioSection />
      <FaqAccordionSection />
      <LeadEnquirySection selectedPlan={selectedPlan} onPlanChange={setSelectedPlan} />
    </div>
  );
}

export function PlatformLandingPage() {
  return (
    <PlatformShell>
      <PlatformLandingInner />
    </PlatformShell>
  );
}
