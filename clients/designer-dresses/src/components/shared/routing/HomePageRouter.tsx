"use client";

import React from "react";
import { usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import {
  renderTemplateHomeElement,
  TemplateOverrideProvider,
} from "@/lib/templates/component-registry";

export function HomePageRouter() {
  const { designVariant, resolvedTemplate } = usePackage();
  const { isDemoMode, runtimeStatus, runtimeError, refreshStorefront } = usePlatform();

  if (!isDemoMode && runtimeStatus === "loading") {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-[1440px] flex-col items-center justify-center px-4 py-20 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-gold/40 border-t-burgundy" />
        <p className="mt-4 text-xs tracking-[0.22em] text-muted-text uppercase">
          Loading storefront...
        </p>
      </div>
    );
  }

  if (!isDemoMode && runtimeStatus === "error") {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-6 py-20 text-center">
        <p className="text-[11px] font-semibold tracking-[0.24em] text-burgundy uppercase">
          Storefront Unavailable
        </p>
        <h1 className="font-display mt-2 text-2xl text-charcoal sm:text-3xl">
          Unable to load store right now
        </h1>
        <p className="mt-3 text-sm text-muted-text">
          {runtimeError || "The storefront API is unreachable or this store is currently inactive."}
        </p>
        <button
          type="button"
          onClick={() => void refreshStorefront()}
          className="mt-6 cursor-pointer border border-burgundy bg-burgundy px-6 py-2.5 text-xs font-medium tracking-[0.18em] text-ivory uppercase transition-colors hover:bg-deep-burgundy"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  return (
    <TemplateOverrideProvider bindings={resolvedTemplate?.overrideBindings ?? {}}>
      {renderTemplateHomeElement(resolvedTemplate, designVariant)}
    </TemplateOverrideProvider>
  );
}
