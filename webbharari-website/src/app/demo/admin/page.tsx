import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isProductionMode } from "@/config/app.config";
import { AdminDemoDashboard } from "@/components/shared/demo/AdminDemoDashboard";

export const metadata: Metadata = {
  title: "Admin Dashboard Preview (Advanced Demo)",
  description:
    "Interactive Advanced package demonstration showing product, category, inventory, order, customer, and analytics modules with simulated sample data.",
  robots: { index: false, follow: false },
};

export default function DemoAdminPage() {
  if (isProductionMode()) {
    notFound();
  }

  return <AdminDemoDashboard />;
}
