export type CanonicalPackageId = "starter" | "business" | "premium";

export interface CanonicalPackageMeta {
  readonly id: CanonicalPackageId;
  readonly name: string;
  readonly badge: string;
}

export const CANONICAL_PACKAGE_ORDER: readonly CanonicalPackageId[] = [
  "starter",
  "business",
  "premium",
] as const;

export const CANONICAL_PACKAGE_META: Record<CanonicalPackageId, CanonicalPackageMeta> = {
  starter: {
    id: "starter",
    name: "Starter",
    badge: "Small Businesses",
  },
  business: {
    id: "business",
    name: "Business",
    badge: "Recommended",
  },
  premium: {
    id: "premium",
    name: "Premium",
    badge: "Full Commerce Suite",
  },
};

export const CANONICAL_PACKAGE_LABELS: Record<CanonicalPackageId, string> = {
  starter: CANONICAL_PACKAGE_META.starter.name,
  business: CANONICAL_PACKAGE_META.business.name,
  premium: CANONICAL_PACKAGE_META.premium.name,
};

export function isCanonicalPackageId(value: unknown): value is CanonicalPackageId {
  return value === "starter" || value === "business" || value === "premium";
}

export function getCanonicalPackageLabel(
  packageId?: string | null,
  fallbackName?: string | null
): string {
  if (isCanonicalPackageId(packageId)) {
    return CANONICAL_PACKAGE_LABELS[packageId];
  }
  if (fallbackName && fallbackName.trim()) {
    return fallbackName;
  }
  return packageId
    ? packageId.charAt(0).toUpperCase() + packageId.slice(1)
    : CANONICAL_PACKAGE_LABELS.starter;
}
