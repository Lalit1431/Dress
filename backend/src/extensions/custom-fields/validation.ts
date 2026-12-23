import {
  CUSTOM_FIELD_TYPES,
  EXTENSION_LIMITS,
  FILTERABLE_CUSTOM_FIELD_TYPES,
  RESERVED_PRODUCT_FIELD_KEYS,
  type CustomFieldDefinition,
  type CustomFieldPrimitiveValue,
  type CustomFieldType,
  type CustomFieldValidationRules,
} from "@shared/extensions/types";

const FIELD_KEY_REGEX = /^[a-z][a-z0-9_]{1,47}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UNSAFE_TEXT_REGEX = /(<|>|javascript:|data:text\/html|on\w+\s*=)/i;

export function assertSafePlainText(
  value: string,
  fieldName: string,
  maxLength: number
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    return {
      ok: false,
      error: `${fieldName} exceeds maximum length of ${maxLength} characters.`,
    };
  }
  if (UNSAFE_TEXT_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: `${fieldName} contains disallowed HTML or script characters.`,
    };
  }
  return { ok: true, value: trimmed };
}

export function validateFieldKey(
  rawKey: unknown
): { ok: true; fieldKey: string } | { ok: false; error: string } {
  if (typeof rawKey !== "string") {
    return { ok: false, error: "fieldKey must be a string." };
  }
  const normalized = rawKey.trim().toLowerCase();
  if (!FIELD_KEY_REGEX.test(normalized)) {
    return {
      ok: false,
      error:
        "fieldKey must start with a lowercase letter and contain only lowercase letters, numbers, and underscores (2-48 chars).",
    };
  }
  if (RESERVED_PRODUCT_FIELD_KEYS.has(normalized)) {
    return {
      ok: false,
      error: `fieldKey '${normalized}' is reserved for core product attributes.`,
    };
  }
  return { ok: true, fieldKey: normalized };
}

export function isValidCustomFieldType(raw: unknown): raw is CustomFieldType {
  return typeof raw === "string" && (CUSTOM_FIELD_TYPES as readonly string[]).includes(raw);
}

export function validateFieldOptions(
  fieldType: CustomFieldType,
  rawOptions: unknown
): { ok: true; options: string[] } | { ok: false; error: string } {
  if (fieldType !== "single_select" && fieldType !== "multi_select") {
    return { ok: true, options: [] };
  }
  if (!Array.isArray(rawOptions) || rawOptions.length === 0) {
    return {
      ok: false,
      error: `Field type '${fieldType}' requires at least one option.`,
    };
  }
  if (rawOptions.length > EXTENSION_LIMITS.MAX_OPTIONS_PER_FIELD) {
    return {
      ok: false,
      error: `A field cannot have more than ${EXTENSION_LIMITS.MAX_OPTIONS_PER_FIELD} options.`,
    };
  }

  const seen = new Set<string>();
  const options: string[] = [];
  for (const item of rawOptions) {
    if (typeof item !== "string") {
      return { ok: false, error: "All select options must be strings." };
    }
    const safe = assertSafePlainText(item, "Option", EXTENSION_LIMITS.MAX_OPTION_LENGTH);
    if (!safe.ok) return safe;
    if (!safe.value) {
      return { ok: false, error: "Select options cannot be empty." };
    }
    const lower = safe.value.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      options.push(safe.value);
    }
  }
  return { ok: true, options };
}

export function validateRules(
  fieldType: CustomFieldType,
  rawRules: unknown
): { ok: true; rules: CustomFieldValidationRules } | { ok: false; error: string } {
  if (rawRules === undefined || rawRules === null) {
    return { ok: true, rules: {} };
  }
  if (typeof rawRules !== "object" || Array.isArray(rawRules)) {
    return { ok: false, error: "validationRules must be an object." };
  }
  const obj = rawRules as Record<string, unknown>;
  const rules: CustomFieldValidationRules = {};

  if (obj.min !== undefined && obj.min !== null) {
    if (fieldType !== "integer" && fieldType !== "decimal") {
      return { ok: false, error: "min rule is only valid for integer or decimal fields." };
    }
    if (typeof obj.min !== "number" || !Number.isFinite(obj.min)) {
      return { ok: false, error: "validationRules.min must be a finite number." };
    }
    rules.min = fieldType === "integer" ? Math.trunc(obj.min) : obj.min;
  }

  if (obj.max !== undefined && obj.max !== null) {
    if (fieldType !== "integer" && fieldType !== "decimal") {
      return { ok: false, error: "max rule is only valid for integer or decimal fields." };
    }
    if (typeof obj.max !== "number" || !Number.isFinite(obj.max)) {
      return { ok: false, error: "validationRules.max must be a finite number." };
    }
    rules.max = fieldType === "integer" ? Math.trunc(obj.max) : obj.max;
  }

  if (
    rules.min !== undefined &&
    rules.min !== null &&
    rules.max !== undefined &&
    rules.max !== null &&
    rules.min > rules.max
  ) {
    return { ok: false, error: "validationRules.min cannot exceed validationRules.max." };
  }

  if (obj.maxLength !== undefined && obj.maxLength !== null) {
    if (fieldType !== "short_text" && fieldType !== "long_text") {
      return { ok: false, error: "maxLength rule is only valid for text fields." };
    }
    const maxCap =
      fieldType === "short_text"
        ? EXTENSION_LIMITS.MAX_SHORT_TEXT_LENGTH
        : EXTENSION_LIMITS.MAX_LONG_TEXT_LENGTH;
    if (
      typeof obj.maxLength !== "number" ||
      !Number.isInteger(obj.maxLength) ||
      obj.maxLength < 1 ||
      obj.maxLength > maxCap
    ) {
      return {
        ok: false,
        error: `validationRules.maxLength must be an integer between 1 and ${maxCap}.`,
      };
    }
    rules.maxLength = obj.maxLength;
  }

  return { ok: true, rules };
}

export function isFilterableAllowedForType(fieldType: CustomFieldType): boolean {
  return FILTERABLE_CUSTOM_FIELD_TYPES.has(fieldType);
}

export function canConvertFieldTypeSafely(
  fromType: CustomFieldType,
  toType: CustomFieldType
): boolean {
  if (fromType === toType) return true;
  if (fromType === "short_text" && toType === "long_text") return true;
  return false;
}

export function validateTypedCustomFieldValue(
  def: Pick<
    CustomFieldDefinition,
    "fieldKey" | "label" | "fieldType" | "options" | "validationRules"
  >,
  rawValue: unknown
): { ok: true; value: CustomFieldPrimitiveValue } | { ok: false; error: string } {
  if (rawValue === undefined || rawValue === null || rawValue === "") {
    return { ok: true, value: null };
  }

  switch (def.fieldType) {
    case "short_text":
    case "long_text": {
      if (typeof rawValue !== "string") {
        return { ok: false, error: `${def.label} must be text.` };
      }
      const cap =
        def.validationRules.maxLength ??
        (def.fieldType === "short_text"
          ? EXTENSION_LIMITS.MAX_SHORT_TEXT_LENGTH
          : EXTENSION_LIMITS.MAX_LONG_TEXT_LENGTH);
      const safe = assertSafePlainText(rawValue, def.label, cap);
      if (!safe.ok) return safe;
      return { ok: true, value: safe.value === "" ? null : safe.value };
    }

    case "integer": {
      const parsed =
        typeof rawValue === "number"
          ? rawValue
          : typeof rawValue === "string" && rawValue.trim() !== ""
            ? Number(rawValue.trim())
            : NaN;
      if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
        return { ok: false, error: `${def.label} must be a whole integer.` };
      }
      if (
        def.validationRules.min !== undefined &&
        def.validationRules.min !== null &&
        parsed < def.validationRules.min
      ) {
        return { ok: false, error: `${def.label} must be at least ${def.validationRules.min}.` };
      }
      if (
        def.validationRules.max !== undefined &&
        def.validationRules.max !== null &&
        parsed > def.validationRules.max
      ) {
        return { ok: false, error: `${def.label} must be at most ${def.validationRules.max}.` };
      }
      return { ok: true, value: parsed };
    }

    case "decimal": {
      const parsed =
        typeof rawValue === "number"
          ? rawValue
          : typeof rawValue === "string" && rawValue.trim() !== ""
            ? Number(rawValue.trim())
            : NaN;
      if (!Number.isFinite(parsed)) {
        return { ok: false, error: `${def.label} must be a valid decimal number.` };
      }
      if (
        def.validationRules.min !== undefined &&
        def.validationRules.min !== null &&
        parsed < def.validationRules.min
      ) {
        return { ok: false, error: `${def.label} must be at least ${def.validationRules.min}.` };
      }
      if (
        def.validationRules.max !== undefined &&
        def.validationRules.max !== null &&
        parsed > def.validationRules.max
      ) {
        return { ok: false, error: `${def.label} must be at most ${def.validationRules.max}.` };
      }
      return { ok: true, value: parsed };
    }

    case "boolean": {
      if (typeof rawValue === "boolean") {
        return { ok: true, value: rawValue };
      }
      if (typeof rawValue === "string") {
        const lower = rawValue.trim().toLowerCase();
        if (lower === "true" || lower === "yes" || lower === "1") {
          return { ok: true, value: true };
        }
        if (lower === "false" || lower === "no" || lower === "0") {
          return { ok: true, value: false };
        }
      }
      return { ok: false, error: `${def.label} must be true or false.` };
    }

    case "single_select": {
      if (typeof rawValue !== "string") {
        return { ok: false, error: `${def.label} must be a valid option.` };
      }
      const trimmed = rawValue.trim();
      const matched = def.options.find((opt) => opt.toLowerCase() === trimmed.toLowerCase());
      if (!matched) {
        return {
          ok: false,
          error: `${def.label} value '${trimmed}' is not in allowed options.`,
        };
      }
      return { ok: true, value: matched };
    }

    case "multi_select": {
      let rawArr: unknown[];
      if (Array.isArray(rawValue)) {
        rawArr = rawValue;
      } else if (typeof rawValue === "string") {
        rawArr = rawValue
          .split(/[|,]/)
          .map((s) => s.trim())
          .filter(Boolean);
      } else {
        return { ok: false, error: `${def.label} must be a list of options.` };
      }
      if (rawArr.length === 0) return { ok: true, value: null };
      const resolved: string[] = [];
      const seen = new Set<string>();
      for (const item of rawArr) {
        if (typeof item !== "string") {
          return { ok: false, error: `${def.label} options must be strings.` };
        }
        const trimmed = item.trim();
        const matched = def.options.find((opt) => opt.toLowerCase() === trimmed.toLowerCase());
        if (!matched) {
          return {
            ok: false,
            error: `${def.label} option '${trimmed}' is not in allowed options.`,
          };
        }
        if (!seen.has(matched)) {
          seen.add(matched);
          resolved.push(matched);
        }
      }
      return { ok: true, value: resolved };
    }

    case "date": {
      if (typeof rawValue !== "string") {
        return { ok: false, error: `${def.label} must be a YYYY-MM-DD date.` };
      }
      const trimmed = rawValue.trim();
      if (!ISO_DATE_REGEX.test(trimmed)) {
        return { ok: false, error: `${def.label} must be in YYYY-MM-DD format.` };
      }
      const d = new Date(`${trimmed}T00:00:00Z`);
      if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== trimmed) {
        return { ok: false, error: `${def.label} is not a valid calendar date.` };
      }
      return { ok: true, value: trimmed };
    }

    case "url": {
      if (typeof rawValue !== "string") {
        return { ok: false, error: `${def.label} must be a valid URL.` };
      }
      const trimmed = rawValue.trim();
      if (trimmed.length > EXTENSION_LIMITS.MAX_URL_LENGTH) {
        return {
          ok: false,
          error: `${def.label} exceeds maximum length of ${EXTENSION_LIMITS.MAX_URL_LENGTH} characters.`,
        };
      }
      if (UNSAFE_TEXT_REGEX.test(trimmed)) {
        return { ok: false, error: `${def.label} contains disallowed characters.` };
      }
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
          return { ok: false, error: `${def.label} must use http:// or https://.` };
        }
        return { ok: true, value: parsed.toString() };
      } catch {
        return { ok: false, error: `${def.label} must be a valid URL.` };
      }
    }
  }
}
