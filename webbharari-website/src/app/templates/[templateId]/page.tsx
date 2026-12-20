import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isProductionMode } from "@/config/app.config";
import { PLATFORM_TEMPLATE_SHOWCASE } from "@/config/platform-marketing.config";
import { getServerRoutingContext } from "@/lib/routing/server-context";
import { PlatformTemplateDetailView } from "@/components/platform/PlatformRouteViews";

export function generateStaticParams() {
  return PLATFORM_TEMPLATE_SHOWCASE.map((item) => ({
    templateId: item.id,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ templateId: string }>;
}): Promise<Metadata> {
  const { templateId } = await params;
  const item = PLATFORM_TEMPLATE_SHOWCASE.find((tpl) => tpl.id === templateId);
  if (!item) return { title: "Template Not Found" };
  return {
    title: `${item.name} Website Template`,
    description: item.shortDescription,
  };
}

export default async function TemplateDetailPage({
  params,
}: {
  params: Promise<{ templateId: string }>;
}) {
  const ctx = await getServerRoutingContext();
  if (ctx.hostKind === "verified_tenant" || isProductionMode()) {
    notFound();
  }

  const { templateId } = await params;
  const item = PLATFORM_TEMPLATE_SHOWCASE.find((tpl) => tpl.id === templateId);
  if (!item) {
    notFound();
  }

  return <PlatformTemplateDetailView item={item} />;
}
