import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isProductionMode } from "@/config/app.config";
import { PricingComparisonView } from "@/components/shared/demo/PricingComparisonView";

export const metadata: Metadata = {
  title: "Website Packages & Pricing",
  description:
    "Compare Starter, Business, and Premium e-commerce website packages and experience live interactive previews.",
  robots: { index: false, follow: false },
};

export default function DemoPricingPage() {
  if (isProductionMode()) {
    notFound();
  }

  return <PricingComparisonView />;
}
