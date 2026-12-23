import { NextResponse, type NextRequest } from "next/server";
import { buildGuardInputFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { requireExtensionAccess } from "@/extensions/middleware";
import {
  createTenantCustomFieldDefinition,
  listTenantCustomFieldDefinitions,
} from "@/extensions/custom-fields/service";
import { CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY } from "@shared/extensions/types";
import type { CustomFieldDefinitionInput } from "@shared/extensions/contracts";

export async function GET(request: NextRequest) {
  const { guardInput } = await buildGuardInputFromRequest(request);
  const access = await requireExtensionAccess(
    guardInput,
    CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY,
    "store:products:read"
  );
  if (!access.ok) {
    return toServiceNextResponse({ status: access.status, body: access.body });
  }

  const items = await listTenantCustomFieldDefinitions(
    guardInput.db,
    access.session.activeTenant.id,
    { includeValueCounts: true }
  );
  return toServiceNextResponse({ status: 200, body: { items } });
}

export async function POST(request: NextRequest) {
  let payload: CustomFieldDefinitionInput;
  try {
    payload = (await request.json()) as CustomFieldDefinitionInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const { guardInput } = await buildGuardInputFromRequest(request);
  const access = await requireExtensionAccess(
    guardInput,
    CUSTOM_PRODUCT_FIELDS_EXTENSION_KEY,
    "store:products:write"
  );
  if (!access.ok) {
    return toServiceNextResponse({ status: access.status, body: access.body });
  }

  const res = await createTenantCustomFieldDefinition({
    db: guardInput.db,
    tenantId: access.session.activeTenant.id,
    actorUserId: access.session.user.id,
    input: payload,
  });

  if (!res.ok) {
    return toServiceNextResponse({
      status: res.status,
      body: { error: res.error, code: res.code },
    });
  }
  return toServiceNextResponse({ status: 201, body: { item: res.item } });
}
