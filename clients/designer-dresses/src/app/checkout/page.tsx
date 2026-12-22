import React, { Suspense } from "react";
import { CheckoutPageClient } from "@/components/shared/checkout/CheckoutPageClient";

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-6 py-16 text-center text-xs text-muted-text">
          Loading checkout...
        </div>
      }
    >
      <CheckoutPageClient />
    </Suspense>
  );
}
