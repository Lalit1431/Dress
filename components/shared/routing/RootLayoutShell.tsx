"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { usePlatform } from "@/components/shared/providers/PlatformProvider";
import { FeatureGate } from "@/components/shared/FeatureGate";
import { AnnouncementBar } from "@/components/shared/layout/AnnouncementBar";
import { Header } from "@/components/shared/layout/Header";
import { Footer } from "@/components/shared/layout/Footer";
import { SearchOverlay } from "@/components/shared/layout/SearchOverlay";
import { CartDrawer } from "@/components/shared/cart/CartDrawer";
import { WishlistDrawer } from "@/components/shared/wishlist/WishlistDrawer";
import { QuickViewModal } from "@/components/shared/product/QuickViewModal";
import { ResellerModal } from "@/components/shared/layout/ResellerModal";
import { AccountModal } from "@/components/shared/layout/AccountModal";
import { WhatsAppButton } from "@/components/shared/layout/WhatsAppButton";
import { MobileBottomNavigation } from "@/components/shared/layout/MobileBottomNavigation";
import { DemoControlPanel } from "@/components/shared/demo/DemoControlPanel";
import { isPlatformMarketingPath } from "@/lib/routing/platform-mode";

/**
 * Conditionally renders storefront layout chrome only for customer storefronts and `/demo/*` routes,
 * keeping platform agency marketing routes (`/`, `/templates`, `/features`, `/pricing`, etc.)
 * and their white/dark theme cleanly isolated from boutique headers, carts, and demo toolbars.
 */
export function RootLayoutShell({
  showDemoPanel,
  children,
}: {
  showDemoPanel: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { source, isProductionMode } = usePlatform();

  const isPlatformMarketing = isPlatformMarketingPath(pathname, {
    isTenantRuntime: source === "d1_tenant",
    isProductionMode,
  });

  if (isPlatformMarketing) {
    return (
      <div className="min-h-screen w-full">
        {children}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-ivory text-charcoal">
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
    </div>
  );
}
