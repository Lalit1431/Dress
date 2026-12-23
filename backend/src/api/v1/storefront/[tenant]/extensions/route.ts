import type { NextRequest } from "next/server";
import { buildPublicStorefrontDeps, toPublicJsonResponse } from "@/api/v1/storefront/_shared";
import { resolvePublicStorefrontTenant } from "@/lib/storefront/public";
import { resolveAllExtensionsForTenant } from "@/extensions/resolver";
import { getPublicProductCustomFieldsMap } from "@/extensions/custom-fields/service";
import { CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY } from "@shared/extensions/types";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenant: string }> }
) {
  const { tenant } = await context.params;
  const deps = await buildPublicStorefrontDeps(request);
  const resolved = await resolvePublicStorefrontTenant(deps, tenant);
  if (!resolved.ok) {
    return toPublicJsonResponse(resolved.res);
  }

  const extensions = await resolveAllExtensionsForTenant(deps.db, {
    tenantId: resolved.tenant.id,
    tenantStatus: "active",
    packageId: resolved.tenant.packageId,
    enabledFeatures: new Set(resolved.tenant.enabledFeatures),
  });

  const enabled = extensions.filter((e) => e.effectiveEnabled);
  const customFieldsExt = enabled.find(
    (e) => e.key === CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY
  );
  const customFieldsInfo = customFieldsExt
    ? await getPublicProductCustomFieldsMap(deps.db, resolved.tenant.id, [])
    : { filterableFields: [] };

  return toPublicJsonResponse({
    status: 200,
    body: {
      enabledExtensions: enabled.map((e) => e.key),
      capabilities: Array.from(
        new Set(enabled.flatMap((e) => [...e.manifest.publicCapabilities]))
      ),
      customProductFields: {
        enabled: Boolean(customFieldsExt),
        filterableFields: customFieldsInfo.filterableFields,
      },
    },
  });
}
