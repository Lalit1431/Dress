"use client";

import React from "react";
import { usePackage } from "@/components/providers/PlatformProvider";
import { BasicHomepage } from "@/components/basic/BasicHomepage";
import { PremiumHomepage } from "@/components/premium/PremiumHomepage";

export function HomePageRouter() {
  const { packageType } = usePackage();

  if (packageType === "basic") {
    return <BasicHomepage />;
  }

  // Both Premium and Advanced render the luxury animated storefront homepage
  return <PremiumHomepage />;
}
