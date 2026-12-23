import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isProductionMode } from "@/config/app.config";
import { getServerRoutingContext } from "@/lib/routing/server-context";
import { PlatformPricingView } from "@/components/platform/PlatformRouteViews";

export const metadata: Metadata = {
  title: "Website Packages & Pricing",
  description:
    "Transparent Starter, Business, and Premium website packages with clear one-time setup and monthly maintenance pricing.",
};

export default async function PlatformPricingPage() {
  const ctx = await getServerRoutingContext();
  if (ctx.hostKind === "verified_tenant" || isProductionMode()) {
    notFound();
  }

  return <PlatformPricingView />;
}
