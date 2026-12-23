import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import {
  resolveActiveTenantForCustomerAuth,
  resolveAuthenticatedCustomerSession,
} from "@/services/storefront/customer-auth";
import { resolveAllExtensionsForTenant } from "@/extensions/resolver";
import { listCustomerOwnFiles } from "@/services/media/storage";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenant: string }> }
) {
  const { tenant: tenantSlug } = await context.params;
  const db = await getCloudflareDb();
  const deps = { db, requestUrl: request.url, headers: request.headers };

  const tenantRes = await resolveActiveTenantForCustomerAuth(deps, tenantSlug);
  if (!tenantRes.ok) {
    return NextResponse.json(tenantRes.res.body, {
      status: tenantRes.res.status,
      headers: { "cache-control": "no-store" },
    });
  }

  const auth = await resolveAuthenticatedCustomerSession(deps, tenantRes.tenant.id);
  if (!auth.ok) {
    return NextResponse.json(
      { error: "Customer authentication required.", code: "CUSTOMER_UNAUTHORIZED" },
      { status: 401, headers: { "cache-control": "no-store" } }
    );
  }

  const exts = await resolveAllExtensionsForTenant(db, {
    tenantId: tenantRes.tenant.id,
    tenantStatus: tenantRes.tenant.status,
    packageId: tenantRes.tenant.packageId,
  });
  const uploadCapableExt = exts.find(
    (e) => e.effectiveEnabled && e.manifest.publicCapabilities.includes("customer_file_uploads")
  );

  const data = await listCustomerOwnFiles({
    db,
    tenantId: tenantRes.tenant.id,
    tenantSlug: tenantRes.tenant.slug,
    customerId: auth.customer.id,
    uploadEnabled: Boolean(uploadCapableExt),
    enabledPurpose: uploadCapableExt ? uploadCapableExt.manifest.name : null,
  });

  return NextResponse.json(data, {
    status: 200,
    headers: { "cache-control": "private, no-store" },
  });
}
