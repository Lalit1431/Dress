import type { Metadata } from "next";
import { SuperAdminApp } from "@/components/SuperAdminApp";

export const metadata: Metadata = {
  title: "Super Admin Portal | WebBharari",
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  return [{ slug: [] }];
}

export default function SuperAdminPortalPage() {
  return <SuperAdminApp platformBrandName="WebBharari" />;
}
