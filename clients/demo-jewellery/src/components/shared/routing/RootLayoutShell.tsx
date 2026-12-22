"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useBrand, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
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
import {
  DemoControlPanel,
  type DemoViewportDevice,
} from "@/components/shared/demo/DemoControlPanel";
import { JewelleryLocaleProvider } from "@/components/jewellery/shared/JewelleryLocaleContext";
import { JewelleryHeaderV2 } from "@/components/jewellery/templates/maison/v2/JewelleryHeaderV2";
import { JewelleryFooterV2 } from "@/components/jewellery/templates/maison/v2/JewelleryFooterV2";
import { JewelleryMobileNavV2 } from "@/components/jewellery/templates/maison/v2/JewelleryMobileNavV2";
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
  const { source, isProductionMode, runtimeStatus, runtimeError, refreshStorefront } =
    usePlatform();
  const { isDemoMode, packageType, demoTemplate, resolvedTemplate } = usePackage();
  const { brand, brandCustomization } = useBrand();
  const [device, setDevice] = useState<DemoViewportDevice>("desktop");
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const isEmbedded = useSyncExternalStore(
    () => () => {},
    () => {
      if (typeof window === "undefined") return false;
      return new URLSearchParams(window.location.search).get("embed") === "1";
    },
    () => false
  );

  const activeThemeId =
    brandCustomization?.presetId || brand.homepage.themeId || "burgundy-gold";

  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || device === "desktop") return;
    win.postMessage(
      {
        type: "ddo-demo-sync",
        packageType,
        themeId: activeThemeId,
        demoTemplate,
      },
      window.location.origin
    );
  }, [device, packageType, activeThemeId, demoTemplate]);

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

  const isJewelleryV2 =
    resolvedTemplate?.templateId === "jewellery-maison" &&
    resolvedTemplate?.templateVersion === "2.0.0";

  const showResponsiveIframe =
    showDemoPanel &&
    isDemoMode &&
    !isEmbedded &&
    source !== "d1_tenant" &&
    device !== "desktop";

  const embedPath = `${pathname || "/"}?embed=1&pkg=${encodeURIComponent(
    packageType
  )}&theme=${encodeURIComponent(activeThemeId)}`;

  const shellContent = (
    <div className="flex min-h-screen flex-col bg-ivory text-charcoal">
      <a
        href="#main-content"
        className="focus:bg-burgundy focus:text-ivory sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:px-4 focus:py-2 focus:text-xs focus:tracking-widest focus:uppercase"
      >
        Skip to main content
      </a>
      {showDemoPanel ? (
        <DemoControlPanel device={device} onDeviceChange={setDevice} />
      ) : null}

      {showResponsiveIframe ? (
        <div className="flex flex-1 items-start justify-center overflow-x-hidden bg-[#0B1120] p-4 sm:p-6">
          <div
            className={
              device === "tablet"
                ? "w-[768px] max-w-full overflow-hidden rounded-[14px] border border-slate-700 bg-white shadow-2xl"
                : "w-[390px] max-w-full overflow-hidden rounded-[22px] border border-slate-700 bg-white shadow-2xl"
            }
          >
            <iframe
              ref={iframeRef}
              key={`${device}-${demoTemplate}`}
              src={embedPath}
              title={`Responsive ${device} storefront preview`}
              className="block h-[calc(100vh-110px)] min-h-[640px] w-full border-0 bg-ivory"
            />
          </div>
        </div>
      ) : (
        <>
          {isJewelleryV2 ? (
            <JewelleryHeaderV2 />
          ) : (
            <>
              <AnnouncementBar />
              <Header />
            </>
          )}
          <main id="main-content" className="flex-1">
            {isProductionMode && runtimeStatus === "loading" ? (
              <div className="mx-auto flex min-h-[60vh] max-w-4xl flex-col items-center justify-center px-6 py-20 text-center">
                <div className="h-9 w-9 animate-spin rounded-full border-2 border-burgundy border-t-transparent" />
                <p className="mt-4 text-sm text-muted-text">Loading storefront...</p>
              </div>
            ) : isProductionMode && runtimeStatus === "error" ? (
              <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-6 py-20 text-center">
                <h2 className="font-display text-2xl text-charcoal">
                  Unable to load storefront
                </h2>
                <p className="mt-2 text-sm text-muted-text">
                  {runtimeError || "Could not connect to the storefront service."}
                </p>
                <button
                  type="button"
                  onClick={() => void refreshStorefront()}
                  className="mt-6 cursor-pointer rounded-md bg-burgundy px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-ivory hover:bg-deep-burgundy"
                >
                  Retry
                </button>
              </div>
            ) : (
              children
            )}
          </main>
          {isJewelleryV2 ? <JewelleryFooterV2 /> : <Footer />}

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
          {isJewelleryV2 ? <JewelleryMobileNavV2 /> : <MobileBottomNavigation />}
        </>
      )}
    </div>
  );

  if (isJewelleryV2) {
    return <JewelleryLocaleProvider>{shellContent}</JewelleryLocaleProvider>;
  }

  return shellContent;
}
