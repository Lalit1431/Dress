"use client";

export const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || "";

const CONSENT_STORAGE_KEY = "wb_analytics_consent_v1";
let lastTrackedPath: string | null = null;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function isGa4AllowedContext(pathname: string | null): boolean {
  if (typeof window === "undefined" || !GA_MEASUREMENT_ID) return false;
  if (window.location.protocol !== "https:") return false;
  if (window.location.hostname !== "webbharari.in") return false;

  const path = pathname || window.location.pathname || "/";
  if (
    path.startsWith("/admin") ||
    path.startsWith("/store-admin") ||
    path.startsWith("/superadmin") ||
    path.startsWith("/internal") ||
    path.startsWith("/demo")
  ) {
    return false;
  }

  const sp = new URLSearchParams(window.location.search);
  if (sp.get("embed") === "1") return false;

  return true;
}

export function getAnalyticsConsent(): "granted" | "denied" | "unset" {
  if (typeof window === "undefined") return "unset";
  try {
    const val = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (val === "granted" || val === "denied") return val;
    return "unset";
  } catch {
    return "unset";
  }
}

export function setAnalyticsConsent(decision: "granted" | "denied"): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, decision);
  } catch {
    // Ignore storage errors
  }
  if (typeof window.gtag === "function") {
    window.gtag("consent", "update", {
      analytics_storage: decision,
    });
  }
}

export function trackGaPageView(pathname: string): void {
  if (!isGa4AllowedContext(pathname) || getAnalyticsConsent() !== "granted") {
    return;
  }
  if (lastTrackedPath === pathname) return;
  lastTrackedPath = pathname;

  if (typeof window.gtag === "function") {
    window.gtag("event", "page_view", {
      page_path: pathname,
      page_location: `https://webbharari.in${pathname}`,
    });
  }
}

export function trackGaEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>
): void {
  if (typeof window === "undefined") return;
  if (!isGa4AllowedContext(window.location.pathname)) return;
  if (getAnalyticsConsent() !== "granted") return;

  if (typeof window.gtag === "function") {
    window.gtag("event", eventName, params ?? {});
  }
}
