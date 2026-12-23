"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import { usePlatformLandingMotion } from "@/hooks/usePlatformLandingMotion";
import type { PackageType } from "@/types/platform";
import { PlatformShell } from "./PlatformShell";
import { HighlightsStrip } from "./sections/HighlightsStrip";
import { PlatformHeroSection } from "./sections/PlatformHeroSection";
import { TemplateMarketplaceSection } from "./sections/TemplateMarketplaceSection";

const LiveDemoSection = dynamic(() =>
  import("./sections/LiveDemoSection").then((m) => m.LiveDemoSection)
);
const FeaturesBentoSection = dynamic(() =>
  import("./sections/FeaturesBentoSection").then((m) => m.FeaturesBentoSection)
);
const CustomizationShowcaseSection = dynamic(() =>
  import("./sections/CustomizationShowcaseSection").then((m) => m.CustomizationShowcaseSection)
);
const PricingSection = dynamic(() =>
  import("./sections/PricingSection").then((m) => m.PricingSection)
);
const HowItWorksSection = dynamic(() =>
  import("./sections/HowItWorksSection").then((m) => m.HowItWorksSection)
);
const AdminShowcaseSection = dynamic(() =>
  import("./sections/AdminShowcaseSection").then((m) => m.AdminShowcaseSection)
);
const FaqAccordionSection = dynamic(() =>
  import("./sections/FaqAccordionSection").then((m) => m.FaqAccordionSection)
);
const LeadEnquirySection = dynamic(() =>
  import("./sections/LeadEnquirySection").then((m) => m.LeadEnquirySection)
);

function PlatformLandingInner() {
  const scopeRef = usePlatformLandingMotion();
  const [selectedPlan, setSelectedPlan] = useState<PackageType>("business");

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
