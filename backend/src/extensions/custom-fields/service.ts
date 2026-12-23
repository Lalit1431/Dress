import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { customFieldDefinitions, customFieldValues } from "@/db/schema";
import { generateSecureToken } from "@/lib/auth/crypto";
import { recordAuditLog } from "@/lib/auth/session";
import type {
  CustomFieldDefinitionInput,
  CustomFieldDefinitionUpdateInput,
} from "@shared/extensions/contracts";
import {
  EXTENSION_LIMITS,
  type CustomFieldDefinition,
  type CustomFieldPrimitiveValue,
  type CustomFieldType,
  type CustomFieldValidationRules,
  type PublicCustomFieldFilterDefinition,
  type PublicCustomFieldValue,
} from "@shared/extensions/types";
import {
  assertSafePlainText,
  canConvertFieldTypeSafely,
  isFilterableAllowedForType,
  isValidCustomFieldType,
  validateFieldKey,
  validateFieldOptions,
  validateRules,
  validateTypedCustomFieldValue,
} from "./validation";

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapDefinitionRow(
  row: typeof customFieldDefinitions.$inferSelect,
  storedValueCount?: number
): CustomFieldDefinition {
  return {
    id: row.id,
    tenantId: row.tenantId,
    entityType: "product",
    fieldKey: row.fieldKey,
    label: row.label,
    description: row.description,
    fieldType: row.fieldType as CustomFieldType,
    isRequired: Boolean(row.isRequired),
    defaultValue: parseJsonSafe<CustomFieldPrimitiveValue>(row.defaultValueJson, null),
    options: parseJsonSafe<string[]>(row.optionsJson, []),
    validationRules: parseJsonSafe<CustomFieldValidationRules>(row.validationRulesJson, {}),
    displayOrder: row.displayOrder,
    isPublic: Boolean(row.isPublic),
    isFilterable: Boolean(row.isFilterable),
    isActive: Boolean(row.isActive),
    ...(storedValueCount !== undefined ? { storedValueCount } : {}),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function extractTypedValueFromRow(
  fieldType: CustomFieldType,
  row: typeof customFieldValues.$inferSelect
): CustomFieldPrimitiveValue {
  switch (fieldType) {
    case "boolean":
      return row.booleanValue === null || row.booleanValue === undefined
        ? null
        : Boolean(row.booleanValue);
    case "integer":
    case "decimal":
      return row.numberValue === null || row.numberValue === undefined
        ? null
        : row.numberValue;
    case "multi_select":
      return parseJsonSafe<string[] | null>(row.jsonValue, null);
    default:
      return row.textValue ?? null;
  }
}

export async function listTenantCustomFieldDefinitions(
  db: AppDatabase,
  tenantId: string,
  options?: { activeOnly?: boolean; includeValueCounts?: boolean }
): Promise<CustomFieldDefinition[]> {
  const conditions = [
    eq(customFieldDefinitions.tenantId, tenantId),
    eq(customFieldDefinitions.entityType, "product"),
  ];
  if (options?.activeOnly) {
    conditions.push(eq(customFieldDefinitions.isActive, true));
  }

  const rows = await db
    .select()
    .from(customFieldDefinitions)
    .where(and(...conditions))
    .orderBy(asc(customFieldDefinitions.displayOrder), asc(customFieldDefinitions.createdAt));

  if (!options?.includeValueCounts || rows.length === 0) {
    return rows.map((r) => mapDefinitionRow(r));
  }

  const countRows = await db
    .select({
      fieldDefinitionId: customFieldValues.fieldDefinitionId,
      cnt: sql<number>`COUNT(*)`,
    })
    .from(customFieldValues)
    .where(eq(customFieldValues.tenantId, tenantId))
    .groupBy(customFieldValues.fieldDefinitionId);
  const countMap = new Map(countRows.map((c) => [c.fieldDefinitionId, Number(c.cnt)]));

  return rows.map((r) => mapDefinitionRow(r, countMap.get(r.id) ?? 0));
}

export async function createTenantCustomFieldDefinition(params: {
  db: AppDatabase;
  tenantId: string;
  actorUserId: string;
  input: CustomFieldDefinitionInput;
}): Promise<
  | { ok: true; item: CustomFieldDefinition }
  | { ok: false; status: number; error: string; code: string }
> {
  const existing = await listTenantCustomFieldDefinitions(params.db, params.tenantId);
  if (existing.length >= EXTENSION_LIMITS.MAX_CUSTOM_FIELDS_PER_TENANT) {
    return {
      ok: false,
      status: 400,
      error: `Maximum of ${EXTENSION_LIMITS.MAX_CUSTOM_FIELDS_PER_TENANT} custom fields per tenant reached.`,
      code: "CUSTOM_FIELD_LIMIT_REACHED",
    };
  }

  const keyRes = validateFieldKey(params.input.fieldKey);
  if (!keyRes.ok) {
    return { ok: false, status: 400, error: keyRes.error, code: "VALIDATION_ERROR" };
  }
  if (existing.some((d) => d.fieldKey === keyRes.fieldKey)) {
    return {
      ok: false,
      status: 409,
      error: `Custom field key '${keyRes.fieldKey}' already exists for this store.`,
      code: "DUPLICATE_FIELD_KEY",
    };
  }

  if (typeof params.input.label !== "string" || !params.input.label.trim()) {
    return { ok: false, status: 400, error: "Field label is required.", code: "VALIDATION_ERROR" };
  }
  const labelRes = assertSafePlainText(
    params.input.label,
    "label",
    EXTENSION_LIMITS.MAX_FIELD_LABEL_LENGTH
  );
  if (!labelRes.ok) {
    return { ok: false, status: 400, error: labelRes.error, code: "VALIDATION_ERROR" };
  }

  const descRes = assertSafePlainText(
    typeof params.input.description === "string" ? params.input.description : "",
    "description",
    EXTENSION_LIMITS.MAX_FIELD_DESCRIPTION_LENGTH
  );
  if (!descRes.ok) {
    return { ok: false, status: 400, error: descRes.error, code: "VALIDATION_ERROR" };
  }

  if (!isValidCustomFieldType(params.input.fieldType)) {
    return {
      ok: false,
      status: 400,
      error: "Invalid custom fieldType.",
      code: "INVALID_FIELD_TYPE",
    };
  }
  const fieldType = params.input.fieldType;

  const optionsRes = validateFieldOptions(fieldType, params.input.options);
  if (!optionsRes.ok) {
    return { ok: false, status: 400, error: optionsRes.error, code: "VALIDATION_ERROR" };
  }

  const rulesRes = validateRules(fieldType, params.input.validationRules);
  if (!rulesRes.ok) {
    return { ok: false, status: 400, error: rulesRes.error, code: "VALIDATION_ERROR" };
  }

  const isFilterable = Boolean(params.input.isFilterable);
  if (isFilterable && !isFilterableAllowedForType(fieldType)) {
    return {
      ok: false,
      status: 400,
      error: `Filtering is only supported for boolean, single_select, and multi_select fields (not '${fieldType}').`,
      code: "UNSUPPORTED_FILTER_TYPE",
    };
  }

  const defaultCheck = validateTypedCustomFieldValue(
    {
      fieldKey: keyRes.fieldKey,
      label: labelRes.value,
      fieldType,
      options: optionsRes.options,
      validationRules: rulesRes.rules,
    },
    params.input.defaultValue
  );
  if (!defaultCheck.ok) {
    return {
      ok: false,
      status: 400,
      error: `Default value invalid: ${defaultCheck.error}`,
      code: "VALIDATION_ERROR",
    };
  }

  const now = new Date().toISOString();
  const id = `cfd_${generateSecureToken(12)}`;
  const displayOrder =
    typeof params.input.displayOrder === "number" && Number.isFinite(params.input.displayOrder)
      ? Math.trunc(params.input.displayOrder)
      : existing.length;

  await params.db.insert(customFieldDefinitions).values({
    id,
    tenantId: params.tenantId,
    entityType: "product",
    fieldKey: keyRes.fieldKey,
    label: labelRes.value,
    description: descRes.value,
    fieldType,
    isRequired: Boolean(params.input.isRequired),
    defaultValueJson:
      defaultCheck.value === null ? null : JSON.stringify(defaultCheck.value),
    optionsJson: JSON.stringify(optionsRes.options),
    validationRulesJson: JSON.stringify(rulesRes.rules),
    displayOrder,
    isPublic: params.input.isPublic !== undefined ? Boolean(params.input.isPublic) : true,
    isFilterable,
    isActive: params.input.isActive !== undefined ? Boolean(params.input.isActive) : true,
    createdAt: now,
    updatedAt: now,
  });

  await recordAuditLog(params.db, {
    actorUserId: params.actorUserId,
    tenantId: params.tenantId,
    scope: "tenant",
    action: "extension.custom_field.create",
    targetType: "custom_field_definition",
    targetId: id,
    metadata: { fieldKey: keyRes.fieldKey, fieldType },
  });

  const [created] = await params.db
    .select()
    .from(customFieldDefinitions)
    .where(
      and(
        eq(customFieldDefinitions.id, id),
        eq(customFieldDefinitions.tenantId, params.tenantId)
      )
    )
    .limit(1);

  return { ok: true, item: mapDefinitionRow(created, 0) };
}

export async function updateTenantCustomFieldDefinition(params: {
  db: AppDatabase;
  tenantId: string;
  fieldId: string;
  actorUserId: string;
  input: CustomFieldDefinitionUpdateInput;
}): Promise<
  | { ok: true; item: CustomFieldDefinition }
  | { ok: false; status: number; error: string; code: string }
> {
  const [existingRow] = await params.db
    .select()
    .from(customFieldDefinitions)
    .where(
      and(
        eq(customFieldDefinitions.id, params.fieldId),
        eq(customFieldDefinitions.tenantId, params.tenantId)
      )
    )
    .limit(1);

  if (!existingRow) {
    return { ok: false, status: 404, error: "Custom field not found.", code: "NOT_FOUND" };
  }

  const [{ cnt }] = await params.db
    .select({ cnt: sql<number>`COUNT(*)` })
    .from(customFieldValues)
    .where(
      and(
        eq(customFieldValues.tenantId, params.tenantId),
        eq(customFieldValues.fieldDefinitionId, params.fieldId)
      )
    );
  const storedValueCount = Number(cnt ?? 0);

  let nextType = existingRow.fieldType as CustomFieldType;
  if (params.input.fieldType !== undefined && params.input.fieldType !== nextType) {
    if (!isValidCustomFieldType(params.input.fieldType)) {
      return { ok: false, status: 400, error: "Invalid fieldType.", code: "INVALID_FIELD_TYPE" };
    }
    if (storedValueCount > 0) {
      if (
        !canConvertFieldTypeSafely(nextType, params.input.fieldType) ||
        !params.input.confirmTypeConversion
      ) {
        return {
          ok: false,
          status: 409,
          error: `Cannot change fieldType from '${nextType}' to '${params.input.fieldType}' while ${storedValueCount} stored product values exist.`,
          code: "INCOMPATIBLE_FIELD_TYPE_CHANGE",
        };
      }
    }
    nextType = params.input.fieldType;
  }

  let nextLabel = existingRow.label;
  if (params.input.label !== undefined) {
    if (typeof params.input.label !== "string" || !params.input.label.trim()) {
      return { ok: false, status: 400, error: "Field label cannot be empty.", code: "VALIDATION_ERROR" };
    }
    const labelRes = assertSafePlainText(
      params.input.label,
      "label",
      EXTENSION_LIMITS.MAX_FIELD_LABEL_LENGTH
    );
    if (!labelRes.ok) {
      return { ok: false, status: 400, error: labelRes.error, code: "VALIDATION_ERROR" };
    }
    nextLabel = labelRes.value;
  }

  let nextDesc = existingRow.description;
  if (params.input.description !== undefined) {
    if (typeof params.input.description !== "string") {
      return { ok: false, status: 400, error: "description must be a string.", code: "VALIDATION_ERROR" };
    }
    const descRes = assertSafePlainText(
      params.input.description,
      "description",
      EXTENSION_LIMITS.MAX_FIELD_DESCRIPTION_LENGTH
    );
    if (!descRes.ok) {
      return { ok: false, status: 400, error: descRes.error, code: "VALIDATION_ERROR" };
    }
    nextDesc = descRes.value;
  }

  const nextOptionsRaw =
    params.input.options !== undefined
      ? params.input.options
      : parseJsonSafe<string[]>(existingRow.optionsJson, []);
  const optionsRes = validateFieldOptions(nextType, nextOptionsRaw);
  if (!optionsRes.ok) {
    return { ok: false, status: 400, error: optionsRes.error, code: "VALIDATION_ERROR" };
  }

  const nextRulesRaw =
    params.input.validationRules !== undefined
      ? params.input.validationRules
      : parseJsonSafe<CustomFieldValidationRules>(existingRow.validationRulesJson, {});
  const rulesRes = validateRules(nextType, nextRulesRaw);
  if (!rulesRes.ok) {
    return { ok: false, status: 400, error: rulesRes.error, code: "VALIDATION_ERROR" };
  }

  const nextFilterable =
    params.input.isFilterable !== undefined
      ? Boolean(params.input.isFilterable)
      : Boolean(existingRow.isFilterable);
  if (nextFilterable && !isFilterableAllowedForType(nextType)) {
    return {
      ok: false,
      status: 400,
      error: `Filtering is not supported for '${nextType}'.`,
      code: "UNSUPPORTED_FILTER_TYPE",
    };
  }

  const nextDefaultRaw =
    params.input.defaultValue !== undefined
      ? params.input.defaultValue
      : parseJsonSafe<CustomFieldPrimitiveValue>(existingRow.defaultValueJson, null);
  const defaultCheck = validateTypedCustomFieldValue(
    {
      fieldKey: existingRow.fieldKey,
      label: nextLabel,
      fieldType: nextType,
      options: optionsRes.options,
      validationRules: rulesRes.rules,
    },
    nextDefaultRaw
  );
  if (!defaultCheck.ok) {
    return {
      ok: false,
      status: 400,
      error: `Default value invalid: ${defaultCheck.error}`,
      code: "VALIDATION_ERROR",
    };
  }

  const now = new Date().toISOString();
  await params.db
    .update(customFieldDefinitions)
    .set({
      label: nextLabel,
      description: nextDesc,
      fieldType: nextType,
      isRequired:
        params.input.isRequired !== undefined
          ? Boolean(params.input.isRequired)
          : existingRow.isRequired,
      defaultValueJson:
        defaultCheck.value === null ? null : JSON.stringify(defaultCheck.value),
      optionsJson: JSON.stringify(optionsRes.options),
      validationRulesJson: JSON.stringify(rulesRes.rules),
      displayOrder:
        params.input.displayOrder !== undefined && Number.isFinite(params.input.displayOrder)
          ? Math.trunc(params.input.displayOrder)
          : existingRow.displayOrder,
      isPublic:
        params.input.isPublic !== undefined ? Boolean(params.input.isPublic) : existingRow.isPublic,
      isFilterable: nextFilterable,
      isActive:
        params.input.isActive !== undefined ? Boolean(params.input.isActive) : existingRow.isActive,
      updatedAt: now,
    })
    .where(
      and(
        eq(customFieldDefinitions.id, params.fieldId),
        eq(customFieldDefinitions.tenantId, params.tenantId)
      )
    );

  await recordAuditLog(params.db, {
    actorUserId: params.actorUserId,
    tenantId: params.tenantId,
    scope: "tenant",
    action: "extension.custom_field.update",
    targetType: "custom_field_definition",
    targetId: params.fieldId,
    metadata: { fieldKey: existingRow.fieldKey, storedValueCount },
  });

  const [updated] = await params.db
    .select()
    .from(customFieldDefinitions)
    .where(
      and(
        eq(customFieldDefinitions.id, params.fieldId),
        eq(customFieldDefinitions.tenantId, params.tenantId)
      )
    )
    .limit(1);

  return { ok: true, item: mapDefinitionRow(updated, storedValueCount) };
}

export async function deactivateOrDeleteCustomFieldDefinition(params: {
  db: AppDatabase;
  tenantId: string;
  fieldId: string;
  actorUserId: string;
}): Promise<
  | { ok: true; softDeactivated: boolean; storedValueCount: number }
  | { ok: false; status: number; error: string; code: string }
> {
  const [existingRow] = await params.db
    .select()
    .from(customFieldDefinitions)
    .where(
      and(
        eq(customFieldDefinitions.id, params.fieldId),
        eq(customFieldDefinitions.tenantId, params.tenantId)
      )
    )
    .limit(1);

  if (!existingRow) {
    return { ok: false, status: 404, error: "Custom field not found.", code: "NOT_FOUND" };
  }

  const [{ cnt }] = await params.db
    .select({ cnt: sql<number>`COUNT(*)` })
    .from(customFieldValues)
    .where(
      and(
        eq(customFieldValues.tenantId, params.tenantId),
        eq(customFieldValues.fieldDefinitionId, params.fieldId)
      )
    );
  const storedValueCount = Number(cnt ?? 0);

  if (storedValueCount > 0) {
    await params.db
      .update(customFieldDefinitions)
      .set({ isActive: false, updatedAt: new Date().toISOString() })
      .where(
        and(
          eq(customFieldDefinitions.id, params.fieldId),
          eq(customFieldDefinitions.tenantId, params.tenantId)
        )
      );
    await recordAuditLog(params.db, {
      actorUserId: params.actorUserId,
      tenantId: params.tenantId,
      scope: "tenant",
      action: "extension.custom_field.deactivate",
      targetType: "custom_field_definition",
      targetId: params.fieldId,
      metadata: { fieldKey: existingRow.fieldKey, preservedValues: storedValueCount },
    });
    return { ok: true, softDeactivated: true, storedValueCount };
  }

  await params.db
    .delete(customFieldDefinitions)
    .where(
      and(
        eq(customFieldDefinitions.id, params.fieldId),
        eq(customFieldDefinitions.tenantId, params.tenantId)
      )
    );

  await recordAuditLog(params.db, {
    actorUserId: params.actorUserId,
    tenantId: params.tenantId,
    scope: "tenant",
    action: "extension.custom_field.delete",
    targetType: "custom_field_definition",
    targetId: params.fieldId,
    metadata: { fieldKey: existingRow.fieldKey },
  });

  return { ok: true, softDeactivated: false, storedValueCount: 0 };
}

export async function getProductCustomFieldsMap(
  db: AppDatabase,
  tenantId: string,
  productIds: string[]
): Promise<Map<string, Record<string, CustomFieldPrimitiveValue>>> {
  const result = new Map<string, Record<string, CustomFieldPrimitiveValue>>();
  if (productIds.length === 0) return result;

  const defs = await listTenantCustomFieldDefinitions(db, tenantId);
  if (defs.length === 0) return result;
  const defById = new Map(defs.map((d) => [d.id, d]));

  const rows = await db
    .select()
    .from(customFieldValues)
    .where(
      and(
        eq(customFieldValues.tenantId, tenantId),
        eq(customFieldValues.entityType, "product"),
        inArray(customFieldValues.entityId, productIds)
      )
    );

  for (const row of rows) {
    const def = defById.get(row.fieldDefinitionId);
    if (!def) continue;
    const val = extractTypedValueFromRow(def.fieldType, row);
    if (val === null) continue;
    const bucket = result.get(row.entityId) ?? {};
    bucket[def.fieldKey] = val;
    result.set(row.entityId, bucket);
  }
  return result;
}

export async function getPublicProductCustomFieldsMap(
  db: AppDatabase,
  tenantId: string,
  productIds: string[]
): Promise<{
  valuesByProduct: Map<string, PublicCustomFieldValue[]>;
  filterableFields: PublicCustomFieldFilterDefinition[];
}> {
  const valuesByProduct = new Map<string, PublicCustomFieldValue[]>();
  const activePublicDefs = (await listTenantCustomFieldDefinitions(db, tenantId, { activeOnly: true }))
    .filter((d) => d.isPublic);

  const filterableFields: PublicCustomFieldFilterDefinition[] = activePublicDefs
    .filter((d) => d.isFilterable && isFilterableAllowedForType(d.fieldType))
    .map((d) => ({
      fieldKey: d.fieldKey,
      label: d.label,
      fieldType: d.fieldType,
      options: d.options,
      displayOrder: d.displayOrder,
    }));

  if (productIds.length === 0 || activePublicDefs.length === 0) {
    return { valuesByProduct, filterableFields };
  }

  const defById = new Map(activePublicDefs.map((d) => [d.id, d]));
  const rows = await db
    .select()
    .from(customFieldValues)
    .where(
      and(
        eq(customFieldValues.tenantId, tenantId),
        eq(customFieldValues.entityType, "product"),
        inArray(customFieldValues.entityId, productIds)
      )
    );

  for (const row of rows) {
    const def = defById.get(row.fieldDefinitionId);
    if (!def) continue;
    const val = extractTypedValueFromRow(def.fieldType, row);
    if (val === null || (Array.isArray(val) && val.length === 0)) continue;
    const list = valuesByProduct.get(row.entityId) ?? [];
    list.push({
      fieldKey: def.fieldKey,
      label: def.label,
      fieldType: def.fieldType,
      value: val,
      displayOrder: def.displayOrder,
    });
    valuesByProduct.set(row.entityId, list);
  }

  for (const list of valuesByProduct.values()) {
    list.sort((a, b) => a.displayOrder - b.displayOrder);
  }

  return { valuesByProduct, filterableFields };
}

export async function validateAndSaveProductCustomFields(params: {
  db: AppDatabase;
  tenantId: string;
  productId: string;
  rawCustomFields: unknown;
  mode: "create" | "update";
}): Promise<{ ok: true } | { ok: false; status: number; error: string; code: string }> {
  const activeDefs = await listTenantCustomFieldDefinitions(params.db, params.tenantId, {
    activeOnly: true,
  });

  if (params.rawCustomFields === undefined) {
    if (params.mode === "create") {
      // Check if any required active fields lack a defaultValue
      for (const def of activeDefs) {
        if (def.isRequired && def.defaultValue === null) {
          return {
            ok: false,
            status: 400,
            error: `Custom field '${def.label}' (${def.fieldKey}) is required.`,
            code: "CUSTOM_FIELD_REQUIRED",
          };
        }
      }
      // Persist defaults on create if any
      for (const def of activeDefs) {
        if (def.defaultValue !== null) {
          await upsertSingleCustomFieldValue(params.db, params.tenantId, params.productId, def, def.defaultValue);
        }
      }
    }
    return { ok: true };
  }

  if (
    params.rawCustomFields === null ||
    typeof params.rawCustomFields !== "object" ||
    Array.isArray(params.rawCustomFields)
  ) {
    return {
      ok: false,
      status: 400,
      error: "customFields must be a key-value object.",
      code: "VALIDATION_ERROR",
    };
  }

  const inputMap = params.rawCustomFields as Record<string, unknown>;
  const defByKey = new Map(activeDefs.map((d) => [d.fieldKey, d]));

  for (const key of Object.keys(inputMap)) {
    if (!defByKey.has(key)) {
      return {
        ok: false,
        status: 400,
        error: `Unknown or inactive custom field key: '${key}'.`,
        code: "UNKNOWN_CUSTOM_FIELD",
      };
    }
  }

  // On update, fetch existing stored values so newly added required fields don't break unrelated edits
  const existingMap =
    params.mode === "update"
      ? (await getProductCustomFieldsMap(params.db, params.tenantId, [params.productId])).get(
          params.productId
        ) ?? {}
      : {};

  const validatedWrites: Array<{ def: CustomFieldDefinition; value: CustomFieldPrimitiveValue }> = [];

  for (const def of activeDefs) {
    const provided = Object.prototype.hasOwnProperty.call(inputMap, def.fieldKey);
    if (!provided) {
      if (params.mode === "create") {
        if (def.defaultValue !== null) {
          validatedWrites.push({ def, value: def.defaultValue });
        } else if (def.isRequired) {
          return {
            ok: false,
            status: 400,
            error: `Custom field '${def.label}' (${def.fieldKey}) is required.`,
            code: "CUSTOM_FIELD_REQUIRED",
          };
        }
      }
      continue;
    }

    const check = validateTypedCustomFieldValue(def, inputMap[def.fieldKey]);
    if (!check.ok) {
      return { ok: false, status: 400, error: check.error, code: "VALIDATION_ERROR" };
    }

    if (
      def.isRequired &&
      (check.value === null || (Array.isArray(check.value) && check.value.length === 0))
    ) {
      // Allow preserving omission only if never set before on update? No: explicit empty submission for required field is rejected!
      if (params.mode === "create" || existingMap[def.fieldKey] !== undefined || provided) {
        return {
          ok: false,
          status: 400,
          error: `Custom field '${def.label}' (${def.fieldKey}) is required.`,
          code: "CUSTOM_FIELD_REQUIRED",
        };
      }
    }

    validatedWrites.push({ def, value: check.value });
  }

  for (const { def, value } of validatedWrites) {
    await upsertSingleCustomFieldValue(params.db, params.tenantId, params.productId, def, value);
  }

  return { ok: true };
}

async function upsertSingleCustomFieldValue(
  db: AppDatabase,
  tenantId: string,
  productId: string,
  def: CustomFieldDefinition,
  value: CustomFieldPrimitiveValue
): Promise<void> {
  if (value === null || (Array.isArray(value) && value.length === 0)) {
    await db
      .delete(customFieldValues)
      .where(
        and(
          eq(customFieldValues.tenantId, tenantId),
          eq(customFieldValues.fieldDefinitionId, def.id),
          eq(customFieldValues.entityId, productId)
        )
      );
    return;
  }

  const now = new Date().toISOString();
  const textValue =
    def.fieldType === "short_text" ||
    def.fieldType === "long_text" ||
    def.fieldType === "single_select" ||
    def.fieldType === "date" ||
    def.fieldType === "url"
      ? String(value)
      : null;
  const numberValue =
    def.fieldType === "integer" || def.fieldType === "decimal" ? Number(value) : null;
  const booleanValue = def.fieldType === "boolean" ? Boolean(value) : null;
  const jsonValue = def.fieldType === "multi_select" ? JSON.stringify(value) : null;

  await db
    .insert(customFieldValues)
    .values({
      id: `cfv_${generateSecureToken(12)}`,
      tenantId,
      fieldDefinitionId: def.id,
      entityType: "product",
      entityId: productId,
      textValue,
      numberValue,
      booleanValue,
      jsonValue,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [
        customFieldValues.tenantId,
        customFieldValues.fieldDefinitionId,
        customFieldValues.entityId,
      ],
      set: {
        textValue,
        numberValue,
        booleanValue,
        jsonValue,
        updatedAt: now,
      },
    });
}

export async function findProductIdsMatchingCustomFilters(params: {
  db: AppDatabase;
  tenantId: string;
  filters: Record<string, string>;
}): Promise<
  | { ok: true; matchedProductIds: Set<string> | null }
  | { ok: false; status: number; error: string; code: string }
> {
  const entries = Object.entries(params.filters).filter(([, v]) => v.trim() !== "");
  if (entries.length === 0) {
    return { ok: true, matchedProductIds: null };
  }

  const defs = (
    await listTenantCustomFieldDefinitions(params.db, params.tenantId, { activeOnly: true })
  ).filter((d) => d.isPublic && d.isFilterable && isFilterableAllowedForType(d.fieldType));

  const defByKey = new Map(defs.map((d) => [d.fieldKey, d]));
  let intersection: Set<string> | null = null;

  for (const [fieldKey, rawVal] of entries) {
    const def = defByKey.get(fieldKey);
    if (!def) {
      return {
        ok: false,
        status: 400,
        error: `Custom field filter 'cf.${fieldKey}' is not supported or not public/filterable.`,
        code: "UNSUPPORTED_CUSTOM_FILTER",
      };
    }

    const trimmed = rawVal.trim();
    const rows = await params.db
      .select()
      .from(customFieldValues)
      .where(
        and(
          eq(customFieldValues.tenantId, params.tenantId),
          eq(customFieldValues.fieldDefinitionId, def.id),
          eq(customFieldValues.entityType, "product")
        )
      );

    const matchedIds = new Set<string>();
    if (def.fieldType === "boolean") {
      const lower = trimmed.toLowerCase();
      if (lower !== "true" && lower !== "false") {
        return {
          ok: false,
          status: 400,
          error: `Filter 'cf.${fieldKey}' requires 'true' or 'false'.`,
          code: "INVALID_CUSTOM_FILTER_VALUE",
        };
      }
      const targetBool = lower === "true";
      for (const r of rows) {
        if (Boolean(r.booleanValue) === targetBool) matchedIds.add(r.entityId);
      }
    } else if (def.fieldType === "single_select") {
      const targetLower = trimmed.toLowerCase();
      for (const r of rows) {
        if ((r.textValue ?? "").toLowerCase() === targetLower) matchedIds.add(r.entityId);
      }
    } else if (def.fieldType === "multi_select") {
      const targetLower = trimmed.toLowerCase();
      for (const r of rows) {
        const arr = parseJsonSafe<string[]>(r.jsonValue, []);
        if (arr.some((v) => v.toLowerCase() === targetLower)) matchedIds.add(r.entityId);
      }
    }

    if (intersection === null) {
      intersection = matchedIds;
    } else {
      const current: Set<string> = intersection;
      intersection = new Set([...current].filter((id) => matchedIds.has(id)));
    }
  }

  return { ok: true, matchedProductIds: intersection ?? new Set<string>() };
}
