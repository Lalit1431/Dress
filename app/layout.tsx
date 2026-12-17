import type { Metadata, Viewport } from "next";
import {
  Cormorant_Garamond,
  Inter,
  JetBrains_Mono,
  Noto_Sans_Devanagari,
  Playfair_Display,
  Poppins,
  Space_Grotesk,
} from "next/font/google";
import { notFound } from "next/navigation";
import "./globals.css";
import { isProductionMode } from "@/config/app.config";
import { buildThemeCssVariables } from "@/config/brand.config";
import { PLATFORM_AGENCY_CONFIG } from "@/config/platform-marketing.config";
import { getServerRoutingContext } from "@/lib/routing/server-context";
import {
  buildStaticFallbackStorefront,
  buildTenantRootMetadata,
  getStorefrontForCurrentRequest,
} from "@/lib/storefront/tenant-data";
import { PlatformProvider } from "@/components/shared/providers/PlatformProvider";
import { StoreProvider } from "@/components/shared/providers/StoreProvider";
import { RootLayoutShell } from "@/components/shared/routing/RootLayoutShell";

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-playfair",
  display: "swap",
});

const cormorantGaramond = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-poppins",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const notoSansDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-devanagari",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const PLATFORM_THEME_PREPAINT_SCRIPT = `
(function(){try{
  var k=localStorage.getItem('ddo_platform_theme_v1');
  var dark=k==='dark'||(k==='system'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.platformTheme=dark?'dark':'light';
}catch(e){document.documentElement.dataset.platformTheme='light';}})();
`;

export async function generateViewport(): Promise<Viewport> {
  const storefront =
    (await getStorefrontForCurrentRequest()) ?? buildStaticFallbackStorefront();
  return {
    themeColor:
      storefront.source === "d1_tenant" || isProductionMode()
        ? storefront.brand.colors.primary
        : "#FFFFFF",
    width: "device-width",
    initialScale: 1,
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const routingCtx = await getServerRoutingContext();
  if (routingCtx.routeNamespace === "platform_admin") {
    return {
      title: "Super Admin Portal | Control Plane",
      robots: { index: false, follow: false },
    };
  }

  const storefront =
    (await getStorefrontForCurrentRequest()) ?? buildStaticFallbackStorefront();

  if (storefront.source === "d1_tenant" || isProductionMode()) {
    return buildTenantRootMetadata(storefront);
  }

  return {
    metadataBase: new URL(PLATFORM_AGENCY_CONFIG.seo.baseUrl),
    title: {
      default: PLATFORM_AGENCY_CONFIG.seo.title,
      template: `%s | ${PLATFORM_AGENCY_CONFIG.brandName}`,
    },
    description: PLATFORM_AGENCY_CONFIG.seo.description,
    openGraph: {
      title: PLATFORM_AGENCY_CONFIG.seo.title,
      description: PLATFORM_AGENCY_CONFIG.seo.description,
      type: "website",
      siteName: PLATFORM_AGENCY_CONFIG.brandName,
      images: [
        {
          url: "/images/platform/designer-dresses-desktop.png",
          width: 1440,
          height: 900,
          alt: PLATFORM_AGENCY_CONFIG.brandName,
        },
      ],
    },
    alternates: {
      canonical: "/",
    },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const routingCtx = await getServerRoutingContext();
  const isPlatformAdminRoute = routingCtx.routeNamespace === "platform_admin";
  const fontVarsClass = `${playfairDisplay.variable} ${cormorantGaramond.variable} ${poppins.variable} ${spaceGrotesk.variable} ${inter.variable} ${notoSansDevanagari.variable} ${jetbrainsMono.variable} antialiased`;

  if (isPlatformAdminRoute) {
    return (
      <html lang="en" data-scroll-behavior="smooth" className={fontVarsClass}>
        <body className="min-h-screen bg-[#f8fafc] text-[#0f172a]">
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:rounded focus:bg-[#f97316] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#0f172a]"
          >
            Skip to main content
          </a>
          <main id="main-content" className="min-h-screen">
            {children}
          </main>
        </body>
      </html>
    );
  }

  const storefront = await getStorefrontForCurrentRequest();
  if (!storefront) {
    notFound();
  }

  const isStorefrontDefault = storefront.source === "d1_tenant" || isProductionMode();
  const initialThemeVars = buildThemeCssVariables(
    storefront.brand.colors
  ) as React.CSSProperties;
  const showDemoPanel = storefront.mode === "demo";

  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      style={isStorefrontDefault ? initialThemeVars : undefined}
      className={fontVarsClass}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PLATFORM_THEME_PREPAINT_SCRIPT }} />
      </head>
      <body
        className={
          isStorefrontDefault
            ? "bg-ivory text-charcoal flex min-h-screen flex-col"
            : "bg-white text-[#0F172A] flex min-h-screen flex-col"
        }
      >
        <PlatformProvider initialStorefront={storefront}>
          <StoreProvider>
            <RootLayoutShell showDemoPanel={showDemoPanel}>
              {children}
            </RootLayoutShell>
          </StoreProvider>
        </PlatformProvider>
      </body>
    </html>
  );
}
