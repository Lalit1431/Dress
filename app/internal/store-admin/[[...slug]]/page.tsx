import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StoreAdminApp } from "@/components/shared/store-admin/StoreAdminApp";
import { getServerRoutingContext } from "@/lib/routing/server-context";

export const metadata: Metadata = {
  title: "Store Admin Portal",
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  return [{ slug: [] }];
}

export default async function InternalStoreAdminPage() {
  const ctx = await getServerRoutingContext();

  if (
    ctx.routeNamespace !== "platform_store_admin" &&
    ctx.routeNamespace !== "tenant_store_admin"
  ) {
    notFound();
  }

  const initialAccessMode =
    ctx.routeNamespace === "tenant_store_admin"
      ? "tenant_custom_domain"
      : "platform_store_admin";

  return <StoreAdminApp initialAccessMode={initialAccessMode} />;
}
