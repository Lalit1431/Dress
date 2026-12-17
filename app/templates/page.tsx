import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isProductionMode } from "@/config/app.config";
import { getServerRoutingContext } from "@/lib/routing/server-context";
import { PlatformTemplatesView } from "@/components/platform/PlatformRouteViews";

export const metadata: Metadata = {
  title: "Website Template Marketplace",
  description:
    "Browse live interactive Fashion and Jewellery website templates engineered for fast mobile shopping and WhatsApp enquiries.",
};

export default async function TemplatesMarketplacePage() {
  const ctx = await getServerRoutingContext();
  if (ctx.hostKind === "verified_tenant" || isProductionMode()) {
    notFound();
  }

  return <PlatformTemplatesView />;
}
