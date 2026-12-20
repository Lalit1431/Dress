"use client";

import React, { useEffect, useState } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
import {
  GA_MEASUREMENT_ID,
  getAnalyticsConsent,
  isGa4AllowedContext,
  setAnalyticsConsent,
  trackGaPageView,
} from "@/lib/analytics/ga4";

export function PlatformAnalytics() {
  const pathname = usePathname();
  const [allowed, setAllowed] = useState(false);
  const [consent, setConsent] = useState<"granted" | "denied" | "unset">("unset");

  useEffect(() => {
    setAllowed(isGa4AllowedContext(pathname));
    setConsent(getAnalyticsConsent());
  }, [pathname]);

  useEffect(() => {
    if (allowed && consent === "granted" && pathname) {
      trackGaPageView(pathname);
    }
  }, [allowed, consent, pathname]);

  if (!allowed || !GA_MEASUREMENT_ID) {
    return null;
  }

  const handleDecision = (decision: "granted" | "denied") => {
    setAnalyticsConsent(decision);
    setConsent(decision);
    if (decision === "granted" && pathname) {
      trackGaPageView(pathname);
    }
  };

  return (
    <>
      {consent === "granted" ? (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(
              GA_MEASUREMENT_ID
            )}`}
            strategy="afterInteractive"
          />
          <Script id="wb-ga4-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              window.gtag = gtag;
              gtag('js', new Date());
              gtag('config', '${GA_MEASUREMENT_ID}', {
                send_page_view: false,
                anonymize_ip: true
              });
            `}
          </Script>
        </>
      ) : null}

      {consent === "unset" ? (
        <aside
          aria-label="Analytics consent"
          className="fixed right-4 bottom-4 left-4 z-50 mx-auto flex max-w-xl flex-col items-start justify-between gap-3 rounded-[14px] border border-[var(--platform-border)] bg-[var(--platform-card)] p-4 text-[13px] text-[var(--platform-text)] shadow-xl sm:left-auto sm:flex-row sm:items-center"
        >
          <p className="text-[var(--platform-text-secondary)]">
            We use privacy-friendly analytics on webbharari.in to improve our website. No personal
            form data is collected.
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => handleDecision("denied")}
              className="cursor-pointer rounded-[8px] border border-[var(--platform-border)] px-3 py-1.5 text-[12px] font-semibold text-[var(--platform-text-secondary)] hover:text-[var(--platform-text)]"
            >
              Decline
            </button>
            <button
              type="button"
              onClick={() => handleDecision("granted")}
              className="cursor-pointer rounded-[8px] bg-[#F97316] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#EA580C]"
            >
              Accept
            </button>
          </div>
        </aside>
      ) : null}
    </>
  );
}
