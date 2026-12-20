"use client";

import React from "react";
import { useFeatures } from "@/components/shared/providers/PlatformProvider";
import type { FeatureKey } from "@/types/platform";

interface FeatureGateProps {
  feature: FeatureKey;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function FeatureGate({ feature, children, fallback = null }: FeatureGateProps) {
  const { hasFeature } = useFeatures();
  return hasFeature(feature) ? <>{children}</> : <>{fallback}</>;
}
