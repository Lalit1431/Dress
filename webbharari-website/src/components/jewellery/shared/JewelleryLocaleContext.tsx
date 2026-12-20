"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePackage } from "@/components/shared/providers/PlatformProvider";
import { JEWELLERY_I18N, type JewelleryLocale } from "./jewelleryI18n";

interface JewelleryLocaleContextValue {
  locale: JewelleryLocale;
  setLocale: (loc: JewelleryLocale) => void;
  toggleLocale: () => void;
  copy: (typeof JEWELLERY_I18N)["en"];
  supportsMarathi: boolean;
}

const JewelleryLocaleContext = createContext<JewelleryLocaleContextValue | null>(null);

export function JewelleryLocaleProvider({ children }: { children: React.ReactNode }) {
  const { defaultLocale, supportedLocales, resolvedTemplate } = usePackage();
  const storageKey = `ddo_jewellery_locale_${resolvedTemplate?.templateId ?? "jewellery-maison"}`;
  const supportsMarathi = supportedLocales.includes("mr") || defaultLocale === "mr";
  const initialLocale: JewelleryLocale = defaultLocale === "mr" ? "mr" : "en";

  const [locale, setLocaleState] = useState<JewelleryLocale>(initialLocale);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem(storageKey);
        if (saved === "mr" && supportsMarathi) {
          setLocaleState("mr");
        } else if (saved === "en") {
          setLocaleState("en");
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => {
      active = false;
    };
  }, [storageKey, supportsMarathi]);

  const setLocale = useCallback(
    (loc: JewelleryLocale) => {
      setLocaleState(loc);
      try {
        window.localStorage.setItem(storageKey, loc);
      } catch {
        // Ignore
      }
    },
    [storageKey]
  );

  const toggleLocale = useCallback(() => {
    setLocale(locale === "en" ? "mr" : "en");
  }, [locale, setLocale]);

  return (
    <JewelleryLocaleContext.Provider
      value={{
        locale,
        setLocale,
        toggleLocale,
        copy: JEWELLERY_I18N[locale],
        supportsMarathi,
      }}
    >
      {children}
    </JewelleryLocaleContext.Provider>
  );
}

export function useJewelleryLocale(): JewelleryLocaleContextValue {
  const ctx = useContext(JewelleryLocaleContext);
  if (!ctx) {
    return {
      locale: "en",
      setLocale: () => undefined,
      toggleLocale: () => undefined,
      copy: JEWELLERY_I18N.en,
      supportsMarathi: true,
    };
  }
  return ctx;
}
