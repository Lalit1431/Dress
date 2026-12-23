import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { requireExtensionAccess } from "@/extensions/middleware";
import {
  deactivateOrDeleteCustomFieldDefinition,
  updateTenantCustomFieldDefinition,
} from "@/extensions/custom-fields/service";
import { CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY } from "@shared/extensions/types";
import type { CustomFieldDefinitionUpdateInput } from "@shared/extensions/contracts";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let payload: CustomFieldDefinitionUpdateInput;
  try {
    payload = (await request.json()) as CustomFieldDefinitionUpdateInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { id } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const access = await requireExtensionAccess(
    guardInput,
    CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY,
    "store:products:write"
  );
  if (!access.ok) {
    return toServiceNextResponse({ status: access.status, body: access.body });
  }

  const res = await updateTenantCustomFieldDefinition({
    db: guardInput.db,
    tenantId: access.session.activeTenant.id,
    fieldId: id,
    actorUserId: access.session.user.id,
    input: payload,
  });

  if (!res.ok) {
    return toServiceNextResponse({
      status: res.status,
      body: { error: res.error, code: res.code },
    });
  }
  return toServiceNextResponse({ status: 200, body: { item: res.item } });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { guardInput } = await buildGuardInputFromRequest(request);
  const access = await requireExtensionAccess(
    guardInput,
    CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY,
    "store:products:write"
  );
  if (!access.ok) {
    return toServiceNextResponse({ status: access.status, body: access.body });
  }

  const res = await deactivateOrDeleteCustomFieldDefinition({
    db: guardInput.db,
    tenantId: access.session.activeTenant.id,
    fieldId: id,
    actorUserId: access.session.user.id,
  });

  if (!res.ok) {
    return toServiceNextResponse({
      status: res.status,
      body: { error: res.error, code: res.code },
    });
  }
  return toServiceNextResponse({
    status: 200,
    body: {
      ok: true,
      softDeactivated: res.softDeactivated,
      storedValueCount: res.storedValueCount,
    },
  });
}
