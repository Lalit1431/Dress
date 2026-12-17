"use client";

import React from "react";
import { usePackage } from "@/components/shared/providers/PlatformProvider";
import {
  renderTemplateHomeElement,
  TemplateOverrideProvider,
} from "@/lib/templates/component-registry";

export function HomePageRouter() {
  const { designVariant, resolvedTemplate } = usePackage();

  return (
    <TemplateOverrideProvider bindings={resolvedTemplate?.overrideBindings ?? {}}>
      {renderTemplateHomeElement(resolvedTemplate, designVariant)}
    </TemplateOverrideProvider>
  );
}
