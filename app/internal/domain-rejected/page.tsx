import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Store Unavailable",
  robots: { index: false, follow: false },
};

export default function InternalDomainRejectedPage() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
      <p className="text-xs font-medium tracking-[0.25em] uppercase text-[#5B112B]">
        404 / Domain Unavailable
      </p>
      <h1 className="mt-3 font-serif text-3xl text-[#2E1019]">
        Storefront Not Available
      </h1>
      <p className="mt-4 text-sm leading-relaxed text-[#4F3B41]">
        This domain is not currently verified or active on this platform. If you are the
        store owner, please complete domain verification in your Store Admin portal.
      </p>
    </main>
  );
}
