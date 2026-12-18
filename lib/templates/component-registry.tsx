"use client";

import React, { createContext, useContext } from "react";
import { BasicHomepage } from "@/components/shared/basic/BasicHomepage";
import { PremiumHomepage } from "@/components/fashion/templates/couture/PremiumHomepage";
import { PremiumHomepageV110 } from "@/components/fashion/templates/couture/PremiumHomepageV110";
import { JewelleryHomepage } from "@/components/jewellery/templates/maison/JewelleryHomepage";
import { JewelleryHomepageV2 } from "@/components/jewellery/templates/maison/v2/JewelleryHomepageV2";
import {
  FashionEditorialHeaderOverride,
  FashionSignatureHeroOverride,
  FashionSubtleHeroMotionOverride,
} from "@/components/fashion/overrides/FashionOverrides";
import {
  JewelleryAtelierPdpOverride,
  JewelleryHallmarkCardOverride,
  JewelleryMinimalFooterOverride,
  JewelleryVaultHeroOverride,
} from "@/components/jewellery/overrides/JewelleryOverrides";
import type {
  OverrideBindingMap,
  ResolvedTemplateMetadata,
  StorefrontDesignVariantCompat,
  TemplateOverrideSlot,
} from "./contracts";

export type HomepageTemplateComponent = React.ComponentType;

export type OverrideComponent = React.ComponentType<Record<string, unknown>>;

/**
 * Compile-time React component registrations keyed by `${templateId}@${version}`.
 * Kept strictly separated from serializable metadata in `lib/templates/metadata.ts`
 * so React components never cross server serialization boundaries.
 */
export const TEMPLATE_COMPONENT_REGISTRY: Record<string, HomepageTemplateComponent> = {
  "basic-essential@1.0.0": BasicHomepage,
  "fashion-couture@1.0.0": PremiumHomepage,
  "fashion-couture@1.1.0": PremiumHomepageV110,
  "jewellery-maison@1.0.0": JewelleryHomepage,
  "jewellery-maison@2.0.0": JewelleryHomepageV2,
};

/**
 * Build-time allowlisted slot overrides across Layer 3.
 */
export const OVERRIDE_COMPONENT_REGISTRY: Record<string, OverrideComponent> = {
  "fashion-minimal-header": FashionEditorialHeaderOverride,
  "fashion-royal-hero": FashionSignatureHeroOverride,
  "fashion-subtle-motion": FashionSubtleHeroMotionOverride,
  "jewellery-vault-hero": JewelleryVaultHeroOverride,
  "jewellery-minimal-footer": JewelleryMinimalFooterOverride,
  "jewellery-hallmark-card": JewelleryHallmarkCardOverride,
  "jewellery-atelier-pdp": JewelleryAtelierPdpOverride,
};

const TemplateOverrideContext = createContext<OverrideBindingMap>({});

export function TemplateOverrideProvider({
  bindings,
  children,
}: {
  bindings: OverrideBindingMap;
  children: React.ReactNode;
}) {
  return (
    <TemplateOverrideContext.Provider value={bindings}>
      {children}
    </TemplateOverrideContext.Provider>
  );
}

export function useTemplateOverrideKey(slot: TemplateOverrideSlot): string | undefined {
  const bindings = useContext(TemplateOverrideContext);
  return bindings[slot];
}

export function OverrideSlotRenderer({
  slot,
  slotProps = {},
  fallback,
}: {
  slot: TemplateOverrideSlot;
  slotProps?: Record<string, unknown>;
  fallback: React.ReactNode;
}) {
  const bindings = useContext(TemplateOverrideContext);
  const key = bindings[slot];
  const Comp = key ? OVERRIDE_COMPONENT_REGISTRY[key] : undefined;
  if (!Comp) {
    return <>{fallback}</>;
  }
  return React.createElement(Comp, slotProps);
}

/**
 * Explicit build-time template component resolution with deterministic safe fallback
 * honoring backward-compatible `designVariant` when needed.
 */
export function resolveTemplateHomeComponent(
  resolvedTemplate: ResolvedTemplateMetadata | null | undefined,
  designVariant: StorefrontDesignVariantCompat
): HomepageTemplateComponent {
  if (resolvedTemplate) {
    const versionKey = `${resolvedTemplate.templateId}@${resolvedTemplate.templateVersion}`;
    const exactMatch = TEMPLATE_COMPONENT_REGISTRY[versionKey];
    if (exactMatch) {
      return exactMatch;
    }
    if (resolvedTemplate.rollbackVersion) {
      const rollbackKey = `${resolvedTemplate.templateId}@${resolvedTemplate.rollbackVersion}`;
      const rollbackMatch = TEMPLATE_COMPONENT_REGISTRY[rollbackKey];
      if (rollbackMatch) {
        return rollbackMatch;
      }
    }
  }

  if (designVariant === "basic") return BasicHomepage;
  if (designVariant === "jewellery") return JewelleryHomepageV2;
  return PremiumHomepage;
}

export function renderTemplateHomeElement(
  resolvedTemplate: ResolvedTemplateMetadata | null | undefined,
  designVariant: StorefrontDesignVariantCompat
): React.ReactElement {
  const Component = resolveTemplateHomeComponent(resolvedTemplate, designVariant);
  return React.createElement(Component);
}
