import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isProductionMode } from "@/config/app.config";
import { HomePageRouter } from "@/components/shared/routing/HomePageRouter";

const SUPPORTED_DEMO_IDS = [
  "designer-dresses",
  "fashion-couture",
  "jewellery-maison",
  "basic-essential",
] as const;

export function generateStaticParams() {
  return SUPPORTED_DEMO_IDS.map((templateId) => ({ templateId }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ templateId: string }>;
}): Promise<Metadata> {
  const { templateId } = await params;
  const titleMap: Record<string, string> = {
    "designer-dresses": "Designer Dresses — Live Fashion Demo",
    "fashion-couture": "Royal Ethnic Couture — Live Fashion Demo",
    "jewellery-maison": "Rajwada Jewellery — Royal Maharashtrian Bridal Demo",
    "basic-essential": "Essential Storefront — Live Starter Demo",
  };
  return {
    title: titleMap[templateId] ?? "Live Website Demo",
    robots: { index: false, follow: false },
  };
}

export default async function InteractiveTemplateDemoPage({
  params,
}: {
  params: Promise<{ templateId: string }>;
}) {
  if (isProductionMode()) {
    notFound();
  }

  const { templateId } = await params;
  if (!SUPPORTED_DEMO_IDS.includes(templateId as (typeof SUPPORTED_DEMO_IDS)[number])) {
    notFound();
  }

  return <HomePageRouter />;
}
