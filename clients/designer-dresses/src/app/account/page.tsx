import React, { Suspense } from "react";
import { AccountPageClient } from "@/components/shared/account/AccountPageClient";

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-6 py-16 text-center text-xs text-muted-text">
          Loading account...
        </div>
      }
    >
      <AccountPageClient />
    </Suspense>
  );
}
