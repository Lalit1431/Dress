"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function LegacyRouteRedirect({
  targetBase,
  slug,
}: {
  targetBase: "/products" | "/collections" | "/care";
  slug: string;
}) {
  const router = useRouter();

  useEffect(() => {
    const cleanSlug = slug.trim();
    const target = cleanSlug
      ? `${targetBase}?slug=${encodeURIComponent(cleanSlug)}`
      : targetBase;
    router.replace(target);
  }, [router, targetBase, slug]);

  return (
    <div className="mx-auto flex min-h-[45vh] max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-gold/40 border-t-burgundy" />
      <p className="mt-4 text-xs uppercase tracking-[0.2em] text-muted-text">
        Loading...
      </p>
    </div>
  );
}
