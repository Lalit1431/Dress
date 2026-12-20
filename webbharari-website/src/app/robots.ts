import type { MetadataRoute } from "next";
import { isProductionMode } from "@/config/app.config";
import { getServerRoutingContext } from "@/lib/routing/server-context";

export const dynamic = "force-static";

export default async function robots(): Promise<MetadataRoute.Robots> {
  if (process.env.STATIC_EXPORT === "true") {
    return {
      rules: {
        userAgent: "*",
        allow: "/",
        disallow: ["/demo/"],
      },
    };
  }

  const ctx = await getServerRoutingContext();
  const isTenantOrProd = ctx.hostKind === "verified_tenant" || isProductionMode();

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: isTenantOrProd
        ? ["/demo/", "/admin/", "/store-admin/", "/internal/"]
        : ["/demo/", "/admin/", "/supeadmin/", "/superadmin/", "/internal/"],
    },
  };
}
