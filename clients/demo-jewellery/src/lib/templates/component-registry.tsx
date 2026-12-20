"use client";

import React, { createContext, useContext } from "react";
import { BasicHomepage } from "@/components/shared/basic/BasicHomepage";
import { JewelleryHomepage } from "@/components/jewellery/templates/maison/JewelleryHomepage";
import { JewelleryHomepageV2 } from "@/components/jewellery/templates/maison/v2/JewelleryHomepageV2";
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

export const TEMPLATE_COMPONENT_REGISTRY: Record<string, HomepageTemplateComponent> = {
  "basic-essential@1.0.0": BasicHomepage,
  "jewellery-maison@1.0.0": JewelleryHomepage,
  "jewellery-maison@2.0.0": JewelleryHomepageV2,
};

export const OVERRIDE_COMPONENT_REGISTRY: Record<string, OverrideComponent> = {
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

export function resolveTemplateHomeComponent(
  resolvedTemplate: ResolvedTemplateMetadata | null | undefined,
  designVariant: StorefrontDesignVariantCompat
): HomepageTemplateComponent {
  if (resolvedTemplate) {
    const versionKey = `${resolvedTemplate.templateId}@${resolvedTemplate.templateVersion}`;
    const exactMatch = TEMPLATE_COMPONENT_REGISTRY[versionKey];
    if (exactMatch) return exactMatch;
    if (resolvedTemplate.rollbackVersion) {
      const rollbackKey = `${resolvedTemplate.templateId}@${resolvedTemplate.rollbackVersion}`;
      const rollbackMatch = TEMPLATE_COMPONENT_REGISTRY[rollbackKey];
      if (rollbackMatch) return rollbackMatch;
    }
  }
  if (designVariant === "basic") return BasicHomepage;
  return JewelleryHomepageV2;
}

export function renderTemplateHomeElement(
  resolvedTemplate: ResolvedTemplateMetadata | null | undefined,
  designVariant: StorefrontDesignVariantCompat
): React.ReactElement {
  const Component = resolveTemplateHomeComponent(resolvedTemplate, designVariant);
  return React.createElement(Component);
}
