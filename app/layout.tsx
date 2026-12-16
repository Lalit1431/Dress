import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Playfair_Display, Poppins } from "next/font/google";
import "./globals.css";
import { siteConfig } from "@/config/site";
import { StoreProvider } from "@/components/providers/StoreProvider";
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

export const viewport: Viewport = {
  themeColor: "#651C32",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL("https://designerdressesofficial.example"),
  title: {
    default: `${siteConfig.brandName} | ${siteConfig.tagline}`,
    template: `%s | ${siteConfig.brandName}`,
  },
  description: siteConfig.description,
  keywords: [
    "Designer Dresses Official",
    "Indian Ethnic Wear",
    "Designer Lehengas",
    "Embroidered Sarees",
    "Anarkali Suits",
    "Bridal Couture",
    "Wholesale Indian Ethnic Wear",
    "Worldwide Shipping Indian Dresses",
  ],
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: siteConfig.brandName,
    title: `${siteConfig.brandName} — Wear Elegance. Own Every Occasion.`,
    description: siteConfig.description,
    images: [
      {
        url: "/images/hero/hero-1-main.jpg",
        width: 864,
        height: 1152,
        alt: "Designer Dresses Official — Indian Ethnic Couture",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.brandName,
    description: siteConfig.description,
    images: ["/images/hero/hero-1-main.jpg"],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${playfairDisplay.variable} ${cormorantGaramond.variable} ${poppins.variable} antialiased`}
    >
      <body className="bg-ivory text-charcoal flex min-h-screen flex-col">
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

          {/* Interactive Global Drawers, Modals & Navigation */}
          <SearchOverlay />
          <CartDrawer />
          <WishlistDrawer />
          <QuickViewModal />
          <ResellerModal />
          <AccountModal />
          <WhatsAppButton />
          <MobileBottomNavigation />
        </StoreProvider>
      </body>
    </html>
  );
}
