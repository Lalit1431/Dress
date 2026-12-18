import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SuperAdminApp } from "@/components/shared/super-admin/SuperAdminApp";
import { APP_CONFIG } from "@/config/app.config";
import { PLATFORM_BRAND } from "@/config/platform-marketing.config";
import { getCloudflareDb } from "@/db";
import { platformSettings } from "@/db/schema";
import { getServerRoutingContext } from "@/lib/routing/server-context";

export const metadata: Metadata = {
  title: `Super Admin Portal | ${PLATFORM_BRAND.name}`,
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  return [{ slug: [] }];
}

async function resolveSafePlatformBrandName(): Promise<string> {
  if (process.env.STATIC_EXPORT === "true") {
    return APP_CONFIG.salesEnquiry.agencyName;
  }

  try {
    const db = await getCloudflareDb();
    const rows = await db
      .select({ brandName: platformSettings.brandName })
      .from(platformSettings)
      .where(eq(platformSettings.id, "default"))
      .limit(1);
    const configured = rows[0]?.brandName?.trim();
    return configured || APP_CONFIG.salesEnquiry.agencyName;
  } catch {
    return APP_CONFIG.salesEnquiry.agencyName;
  }
}

export default async function InternalPlatformAdminPage() {
  const ctx = await getServerRoutingContext();

  if (ctx.routeNamespace !== "platform_admin") {
    notFound();
  }

  const platformBrandName = await resolveSafePlatformBrandName();
  return <SuperAdminApp platformBrandName={platformBrandName} />;
}
