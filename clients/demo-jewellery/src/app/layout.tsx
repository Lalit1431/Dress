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
import "./globals.css";
import { buildThemeCssVariables } from "@/config/brand.config";
import {
  buildStaticFallbackStorefront,
  buildTenantRootMetadata,
} from "@/lib/storefront/tenant-data";
import { PlatformProvider } from "@/components/shared/providers/PlatformProvider";
import { StoreProvider } from "@/components/shared/providers/StoreProvider";
import { CustomerAuthProvider } from "@/components/shared/providers/CustomerAuthProvider";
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
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#541522",
};

export async function generateMetadata(): Promise<Metadata> {
  const storefront = buildStaticFallbackStorefront("production");
  return buildTenantRootMetadata(storefront);
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const storefront = buildStaticFallbackStorefront("production");
  const initialThemeVars = buildThemeCssVariables(
    storefront.brand.colors
  ) as React.CSSProperties;
  const fontVarsClass = `${playfairDisplay.variable} ${cormorantGaramond.variable} ${poppins.variable} ${spaceGrotesk.variable} ${inter.variable} ${notoSansDevanagari.variable} ${jetbrainsMono.variable} antialiased`;

  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      style={initialThemeVars}
      className={fontVarsClass}
    >
      <body className="bg-ivory text-charcoal flex min-h-screen flex-col">
        <PlatformProvider initialStorefront={storefront}>
          <CustomerAuthProvider>
            <StoreProvider>
              <RootLayoutShell showDemoPanel={false}>{children}</RootLayoutShell>
            </StoreProvider>
          </CustomerAuthProvider>
        </PlatformProvider>
      </body>
    </html>
  );
}
