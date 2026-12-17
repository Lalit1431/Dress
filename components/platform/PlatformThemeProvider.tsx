"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { PLATFORM_TRANSLATIONS, type PlatformDictionary, type PlatformLang } from "@/config/platform-i18n";
import { useLocalStorage } from "@/hooks/useLocalStorage";

export type PlatformThemePreference = "light" | "dark" | "system";
export type PlatformResolvedTheme = "light" | "dark";

export const PLATFORM_THEME_STORAGE_KEY = "ddo_platform_theme_v1";
export const PLATFORM_LANG_STORAGE_KEY = "ddo_platform_lang_v1";

interface PlatformAppearanceContextValue {
  themePreference: PlatformThemePreference;
  resolvedTheme: PlatformResolvedTheme;
  setThemePreference: (pref: PlatformThemePreference) => void;
  toggleTheme: () => void;
  lang: PlatformLang;
  setLang: (lang: PlatformLang) => void;
  toggleLang: () => void;
  t: PlatformDictionary;
  isHydrated: boolean;
}

const PlatformAppearanceContext = createContext<PlatformAppearanceContextValue | null>(null);

function subscribeSystemDark(cb: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getSystemDarkSnapshot(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function PlatformThemeProvider({ children }: { children: React.ReactNode }) {
  const [storedTheme, setStoredTheme, isThemeHydrated] = useLocalStorage<PlatformThemePreference>(
    PLATFORM_THEME_STORAGE_KEY,
    "light"
  );
  const [storedLang, setStoredLang, isLangHydrated] = useLocalStorage<PlatformLang>(
    PLATFORM_LANG_STORAGE_KEY,
    "en"
  );

  const systemDark = useSyncExternalStore(subscribeSystemDark, getSystemDarkSnapshot, () => false);

  const themePreference: PlatformThemePreference =
    storedTheme === "dark" || storedTheme === "system" ? storedTheme : "light";

  const resolvedTheme: PlatformResolvedTheme =
    themePreference === "dark" ? "dark" : themePreference === "system" && systemDark ? "dark" : "light";

  const lang: PlatformLang = storedLang === "mr" ? "mr" : "en";

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.dataset.platformTheme = resolvedTheme;
    }
  }, [resolvedTheme]);

  const toggleTheme = useCallback(() => {
    setStoredTheme(resolvedTheme === "dark" ? "light" : "dark");
  }, [resolvedTheme, setStoredTheme]);

  const toggleLang = useCallback(() => {
    setStoredLang(lang === "en" ? "mr" : "en");
  }, [lang, setStoredLang]);

  const value = useMemo<PlatformAppearanceContextValue>(
    () => ({
      themePreference,
      resolvedTheme,
      setThemePreference: setStoredTheme,
      toggleTheme,
      lang,
      setLang: setStoredLang,
      toggleLang,
      t: PLATFORM_TRANSLATIONS[lang],
      isHydrated: isThemeHydrated && isLangHydrated,
    }),
    [
      themePreference,
      resolvedTheme,
      setStoredTheme,
      toggleTheme,
      lang,
      setStoredLang,
      toggleLang,
      isThemeHydrated,
      isLangHydrated,
    ]
  );

  return (
    <PlatformAppearanceContext.Provider value={value}>
      <div
        lang={lang}
        data-platform-theme={resolvedTheme}
        className={`platform-root min-h-screen overflow-x-clip transition-colors duration-200 ${
          resolvedTheme === "dark" ? "platform-dark dark" : ""
        }`}
      >
        {children}
      </div>
    </PlatformAppearanceContext.Provider>
  );
}

export function usePlatformAppearance() {
  const ctx = useContext(PlatformAppearanceContext);
  if (!ctx) {
    throw new Error("usePlatformAppearance must be used inside PlatformThemeProvider.");
  }
  return ctx;
}
