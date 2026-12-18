import type { MetadataRoute } from "next";
import { activeClientConfig } from "@/config/active-client";
import { isProductionMode } from "@/config/app.config";
import { PLATFORM_AGENCY_CONFIG, PLATFORM_BRAND } from "@/config/platform-marketing.config";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  if (isProductionMode() || process.env.STATIC_EXPORT === "true") {
    const { brand } = activeClientConfig;
    return {
      name: brand.businessName,
      short_name: brand.shortName,
      description: brand.description,
      start_url: "/",
      display: "standalone",
      background_color: brand.colors.background,
      theme_color: brand.colors.primary,
      icons: [
        {
          src: brand.faviconUrl || "/favicon.ico",
          sizes: "any",
          type: "image/x-icon",
        },
      ],
    };
  }

  return {
    name: PLATFORM_BRAND.name,
    short_name: PLATFORM_BRAND.name,
    description: PLATFORM_AGENCY_CONFIG.seo.description,
    start_url: "/",
    display: "standalone",
    background_color: PLATFORM_BRAND.colors.lightBg,
    theme_color: PLATFORM_BRAND.colors.primary,
    icons: [
      {
        src: PLATFORM_BRAND.assets.favicon192,
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: PLATFORM_BRAND.assets.favicon512,
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: PLATFORM_BRAND.assets.appIconSvg,
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
