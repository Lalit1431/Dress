import type { MetadataRoute } from "next";
import { isProductionMode } from "@/config/app.config";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: isProductionMode() ? ["/demo/"] : [],
    },
  };
}
