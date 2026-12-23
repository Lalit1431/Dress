import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import { getWorkerRuntimeBindings } from "@/lib/auth/http";
import {
  resolveActiveTenantForCustomerAuth,
  resolveAuthenticatedCustomerSession,
} from "@/services/storefront/customer-auth";
import { downloadCustomerOwnFile } from "@/services/media/storage";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenant: string; id: string }> }
) {
  const { tenant: tenantSlug, id: fileId } = await context.params;
  const db = await getCloudflareDb();
  const bindings = await getWorkerRuntimeBindings();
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

  const res = await downloadCustomerOwnFile({
    db,
    tenantId: tenantRes.tenant.id,
    customerId: auth.customer.id,
    fileId,
    buckets: {
      publicBucket: bindings.mediaBucket,
      privateBucket: bindings.privateDocsBucket,
    },
  });

  if (res.status !== 200 || !res.object) {
    return NextResponse.json(
      { error: res.error },
      { status: res.status, headers: { "cache-control": "no-store" } }
    );
  }

  const bytes = await res.object.arrayBuffer();
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "content-type": res.contentType ?? "application/octet-stream",
      "content-disposition": res.contentDisposition ?? "attachment",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
