import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Playfair_Display, Poppins } from "next/font/google";
import "./globals.css";
import { activeClientConfig } from "@/config/active-client";
import { isDemoMode } from "@/config/app.config";
import { buildThemeCssVariables } from "@/config/brand.config";
import { PlatformProvider } from "@/components/providers/PlatformProvider";
import { StoreProvider } from "@/components/providers/StoreProvider";
import { FeatureGate } from "@/components/shared/FeatureGate";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { SearchOverlay } from "@/components/layout/SearchOverlay";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { WishlistDrawer } from "@/components/wishlist/WishlistDrawer";
import { QuickViewModal } from "@/components/product/QuickViewModal";
import { ResellerModal } from "@/components/layout/ResellerModal";
import { AccountModal } from "@/components/layout/AccountModal";
import { WhatsAppButton } from "@/components/layout/WhatsAppButton";
import { MobileBottomNavigation } from "@/components/layout/MobileBottomNavigation";
import { DemoControlPanel } from "@/components/demo/DemoControlPanel";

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

const { brand } = activeClientConfig;

export const viewport: Viewport = {
  themeColor: brand.colors.primary,
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(brand.seo.baseUrl),
  title: {
    default: `${brand.businessName} | ${brand.tagline}`,
    template: `%s | ${brand.businessName}`,
  },
  description: brand.description,
  keywords: brand.seo.keywords,
  icons: {
    icon: brand.faviconUrl,
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: brand.businessName,
    title: `${brand.businessName} — ${brand.tagline}`,
    description: brand.description,
    images: [
      {
        url: brand.seo.ogImage,
        width: 864,
        height: 1152,
        alt: `${brand.businessName} — ${brand.tagline}`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: brand.businessName,
    description: brand.description,
    images: [brand.seo.ogImage],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const initialThemeVars = buildThemeCssVariables(brand.colors) as React.CSSProperties;
  const showDemoPanel = isDemoMode();

  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      style={initialThemeVars}
      className={`${playfairDisplay.variable} ${cormorantGaramond.variable} ${poppins.variable} antialiased`}
    >
      <body className="bg-ivory text-charcoal flex min-h-screen flex-col">
        <PlatformProvider>
          <StoreProvider>
            <a
              href="#main-content"
              className="focus:bg-burgundy focus:text-ivory sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:px-4 focus:py-2 focus:text-xs focus:tracking-widest focus:uppercase"
            >
              Skip to main content
            </a>
            <AnnouncementBar />
            <Header />
            <main id="main-content" className="flex-1">
              {children}
            </main>
            <Footer />

            {/* Interactive Feature-Gated Drawers, Modals & Navigation */}
            <FeatureGate feature="productSearch">
              <SearchOverlay />
            </FeatureGate>
            <FeatureGate feature="shoppingCart">
              <CartDrawer />
            </FeatureGate>
            <FeatureGate feature="wishlist">
              <WishlistDrawer />
            </FeatureGate>
            <FeatureGate feature="productQuickView">
              <QuickViewModal />
            </FeatureGate>
            <FeatureGate feature="resellerEnquiries">
              <ResellerModal />
            </FeatureGate>
            <AccountModal />
            <WhatsAppButton />
            <MobileBottomNavigation />
            {showDemoPanel ? <DemoControlPanel /> : null}
          </StoreProvider>
        </PlatformProvider>
      </body>
    </html>
  );
}
