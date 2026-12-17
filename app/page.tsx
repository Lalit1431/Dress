import { isProductionMode } from "@/config/app.config";
import { getStorefrontForCurrentRequest } from "@/lib/storefront/tenant-data";
import { HomePageRouter } from "@/components/shared/routing/HomePageRouter";
import { PlatformLandingPage } from "@/components/platform/PlatformLandingPage";

export default async function HomePage() {
  const storefront = await getStorefrontForCurrentRequest();
  const isTenantOrClientProd =
    storefront?.source === "d1_tenant" || isProductionMode();

  if (isTenantOrClientProd) {
    return <HomePageRouter />;
  }

  return <PlatformLandingPage />;
}
