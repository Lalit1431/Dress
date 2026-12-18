import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCloudflareDb } from "@/db";
import { evaluatePlatformAdminPageAccess } from "@/lib/auth/http";
import { loadTenantStorefrontById } from "@/lib/storefront/tenant-data";
import { SuperAdminPreviewShell } from "@/components/shared/super-admin/SuperAdminPreviewShell";

export function generateStaticParams() {
  return [{ tenantId: "demo", slug: [] }];
}

export const metadata: Metadata = {
  title: "Website Preview | Super Admin",
  robots: { index: false, follow: false },
};

export default async function SuperAdminTenantPreviewPage({
  params,
}: {
  params: Promise<{ tenantId: string; slug?: string[] }>;
}) {
  const access = await evaluatePlatformAdminPageAccess();
  if (!access.allowedNamespace) {
    notFound();
  }

  if (!access.guard?.ok) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C2410C]">
          401 / Super Admin Authorization Required
        </p>
        <h1 className="mt-2 text-2xl font-bold text-[#102544]">Preview Access Denied</h1>
        <p className="mt-3 text-sm text-[#475569]">
          {access.guard?.message ?? "Sign in as an authorized Super Admin to preview tenant websites."}
        </p>
        <a
          href="/admin/login"
          className="mt-6 rounded-[8px] bg-[#FF7900] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#0B1220]"
        >
          Go to Super Admin Login
        </a>
      </main>
    );
  }

  const { tenantId, slug = [] } = await params;
  const db = await getCloudflareDb();
  const storefront = await loadTenantStorefrontById(db, tenantId, null, {
    allowPreview: true,
  });

  if (!storefront) {
    notFound();
  }

  return <SuperAdminPreviewShell storefront={storefront} slugSegments={slug} />;
}
