import type { Metadata } from "next";
import { StoreAdminApp } from "@/components/StoreAdminApp";

export const metadata: Metadata = {
  title: "Store Admin Portal | WebBharari",
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  return [{ slug: [] }];
}

export default function StoreAdminPortalPage() {
  return <StoreAdminApp initialAccessMode="platform_store_admin" />;
}
