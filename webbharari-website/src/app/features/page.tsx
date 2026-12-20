import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isProductionMode } from "@/config/app.config";
import { getServerRoutingContext } from "@/lib/routing/server-context";
import { PlatformFeaturesView } from "@/components/platform/PlatformRouteViews";

export const metadata: Metadata = {
  title: "Platform Features & Capabilities",
  description:
    "Explore mobile-first design, multilingual EN/मराठी support, WhatsApp ordering, SEO, and managed hosting features.",
};

export default async function PlatformFeaturesPage() {
  const ctx = await getServerRoutingContext();
  if (ctx.hostKind === "verified_tenant" || isProductionMode()) {
    notFound();
  }

  return <PlatformFeaturesView />;
}
