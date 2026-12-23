"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  Filter,
  Loader2,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import {
  CUSTOM_FIELD_TYPES,
  FILTERABLE_CUSTOM_FIELD_TYPES,
  type CustomFieldDefinition,
  type CustomFieldType,
  type EffectiveExtensionAvailability,
} from "@shared/extensions/types";
import { adminApiFetch } from "@/components/clientApi";
import type { DashboardLang } from "@/components/dashboard/types";
import { adminTheme } from "@/components/ui/admin-theme";

const FIELD_TYPE_LABELS: Record<CustomFieldType, string> = {
  short_text: "Short Text",
  long_text: "Long Text",
  integer: "Integer",
  decimal: "Decimal",
  boolean: "Yes / No (Boolean)",
  single_select: "Single Select",
  multi_select: "Multi Select",
  date: "Date (YYYY-MM-DD)",
  url: "URL (https://...)",
};

export function CustomProductFieldsPanel({
  lang,
  canWrite,
  extension,
  onStatusNotice,
  onContextRefresh,
}: {
  lang: DashboardLang;
  canWrite: boolean;
  extension: EffectiveExtensionAvailability;
  onStatusNotice: (msg: string | null) => void;
  onContextRefresh: () => Promise<void>;
}) {
  const [items, setItems] = useState<CustomFieldDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomFieldDefinition | null>(null);
  const [fieldKey, setFieldKey] = useState("");
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [fieldType, setFieldType] = useState<CustomFieldType>("short_text");
  const [isRequired, setIsRequired] = useState(false);
  const [isPublic, setIsPublic] = useState(true);
  const [isFilterable, setIsFilterable] = useState(false);
  const [optionsText, setOptionsText] = useState("");
  const [minVal, setMinVal] = useState("");
  const [maxVal, setMaxVal] = useState("");
  const [maxLengthVal, setMaxLengthVal] = useState("");
  const [defaultVal, setDefaultVal] = useState("");
  const [confirmTypeConversion, setConfirmTypeConversion] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadFields = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await adminApiFetch<{ items?: CustomFieldDefinition[]; error?: string }>(
      "/api/store-admin/extensions/custom-fields"
    );
    if (res.ok && Array.isArray(res.data.items)) {
      setItems(res.data.items);
    } else {
      setError(res.data.error ?? "Failed to load custom product fields.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadFields();
  }, [loadFields]);

  const openCreate = () => {
    setEditing(null);
    setFieldKey("");
    setLabel("");
    setDescription("");
    setFieldType("short_text");
    setIsRequired(false);
    setIsPublic(true);
    setIsFilterable(false);
    setOptionsText("");
    setMinVal("");
    setMaxVal("");
    setMaxLengthVal("");
    setDefaultVal("");
    setConfirmTypeConversion(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (item: CustomFieldDefinition) => {
    setEditing(item);
    setFieldKey(item.fieldKey);
    setLabel(item.label);
    setDescription(item.description);
    setFieldType(item.fieldType);
    setIsRequired(item.isRequired);
    setIsPublic(item.isPublic);
    setIsFilterable(item.isFilterable);
    setOptionsText(item.options.join("\n"));
    setMinVal(
      item.validationRules.min !== undefined && item.validationRules.min !== null
        ? String(item.validationRules.min)
        : ""
    );
    setMaxVal(
      item.validationRules.max !== undefined && item.validationRules.max !== null
        ? String(item.validationRules.max)
        : ""
    );
    setMaxLengthVal(
      item.validationRules.maxLength !== undefined && item.validationRules.maxLength !== null
        ? String(item.validationRules.maxLength)
        : ""
    );
    setDefaultVal(
      item.defaultValue !== null && item.defaultValue !== undefined
        ? Array.isArray(item.defaultValue)
          ? item.defaultValue.join(", ")
          : String(item.defaultValue)
        : ""
    );
    setConfirmTypeConversion(false);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);

    const options =
      fieldType === "single_select" || fieldType === "multi_select"
        ? optionsText
            .split(/\r?\n|,/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

    const validationRules: Record<string, number> = {};
    if (minVal.trim() !== "" && (fieldType === "integer" || fieldType === "decimal")) {
      validationRules.min = Number(minVal);
    }
    if (maxVal.trim() !== "" && (fieldType === "integer" || fieldType === "decimal")) {
      validationRules.max = Number(maxVal);
    }
    if (
      maxLengthVal.trim() !== "" &&
      (fieldType === "short_text" || fieldType === "long_text")
    ) {
      validationRules.maxLength = Number(maxLengthVal);
    }

    const parsedDefault =
      defaultVal.trim() === ""
        ? null
        : fieldType === "boolean"
          ? defaultVal.trim().toLowerCase() === "true"
          : fieldType === "integer" || fieldType === "decimal"
            ? Number(defaultVal)
            : fieldType === "multi_select"
              ? defaultVal
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
              : defaultVal.trim();

    const bodyPayload = editing
      ? {
          label,
          description,
          fieldType,
          isRequired,
          isPublic,
          isFilterable: FILTERABLE_CUSTOM_FIELD_TYPES.has(fieldType) ? isFilterable : false,
          options,
          validationRules,
          defaultValue: parsedDefault,
          confirmTypeConversion,
        }
      : {
          fieldKey,
          label,
          description,
          fieldType,
          isRequired,
          isPublic,
          isFilterable: FILTERABLE_CUSTOM_FIELD_TYPES.has(fieldType) ? isFilterable : false,
          options,
          validationRules,
          defaultValue: parsedDefault,
        };

    const res = await adminApiFetch<{ error?: string }>(
      editing
        ? `/api/store-admin/extensions/custom-fields/${encodeURIComponent(editing.id)}`
        : "/api/store-admin/extensions/custom-fields",
      {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(bodyPayload),
      }
    );
    setSaving(false);

    if (!res.ok) {
      setFormError(res.data.error ?? "Failed to save custom field.");
      return;
    }

    setModalOpen(false);
    onStatusNotice(editing ? `Updated custom field "${label}".` : `Created custom field "${label}".`);
    await Promise.all([loadFields(), onContextRefresh()]);
  };

  const handleToggleActive = async (item: CustomFieldDefinition) => {
    const res = await adminApiFetch<{ error?: string }>(
      `/api/store-admin/extensions/custom-fields/${encodeURIComponent(item.id)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ isActive: !item.isActive }),
      }
    );
    if (!res.ok) {
      onStatusNotice(res.data.error ?? "Failed to update field status.");
      return;
    }
    onStatusNotice(`Custom field "${item.label}" ${item.isActive ? "deactivated" : "activated"}.`);
    await Promise.all([loadFields(), onContextRefresh()]);
  };

  const handleDeleteOrDeactivate = async (item: CustomFieldDefinition) => {
    const msg =
      (item.storedValueCount ?? 0) > 0
        ? `"${item.label}" has ${item.storedValueCount} stored product values. It will be safely deactivated (values preserved). Continue?`
        : `Delete unused custom field "${item.label}"?`;
    if (!window.confirm(msg)) return;

    const res = await adminApiFetch<{ softDeactivated?: boolean; error?: string }>(
      `/api/store-admin/extensions/custom-fields/${encodeURIComponent(item.id)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      onStatusNotice(res.data.error ?? "Failed to remove custom field.");
      return;
    }
    onStatusNotice(
      res.data.softDeactivated
        ? `Deactivated "${item.label}" while preserving existing product values.`
        : `Deleted unused custom field "${item.label}".`
    );
    await Promise.all([loadFields(), onContextRefresh()]);
  };

  const handleMove = async (index: number, dir: -1 | 1) => {
    const target = items[index + dir];
    const current = items[index];
    if (!target || !current) return;
    await Promise.all([
      adminApiFetch(`/api/store-admin/extensions/custom-fields/${encodeURIComponent(current.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ displayOrder: index + dir }),
      }),
      adminApiFetch(`/api/store-admin/extensions/custom-fields/${encodeURIComponent(target.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ displayOrder: index }),
      }),
    ]);
    await Promise.all([loadFields(), onContextRefresh()]);
  };

  return (
    <div className="space-y-5">
      <div className={adminTheme.cardPadded}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-5 w-5 text-[#F97316]" />
              <h2 className="text-[18px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {lang === "mr" ? "कस्टम उत्पादन फील्ड्स" : "Custom Product Fields"}
              </h2>
              <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534] dark:bg-[#14532D] dark:text-[#86EFAC]">
                v{extension.manifest.version}
              </span>
            </div>
            <p className="mt-1 text-[13px] text-[#64748B] dark:text-[#94A3B8]">
              Define store-specific product attributes without modifying core database schemas. Values appear in Product Add/Edit under Additional Product Details.
            </p>
          </div>

          {canWrite ? (
            <button type="button" onClick={openCreate} className={adminTheme.primaryButton}>
              <Plus className="h-4 w-4" />
              Add Custom Field
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className={adminTheme.alertError} role="alert">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="flex items-center justify-center py-12 text-[13px] text-[#64748B]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading custom product fields...
        </div>
      ) : items.length === 0 ? (
        <div className={`${adminTheme.card} py-12 text-center`}>
          <p className="text-[14px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
            No custom product fields defined yet.
          </p>
          <p className="mt-1 text-[13px] text-[#64748B] dark:text-[#94A3B8]">
            Create attributes such as Wash Care, Metal Purity, Certification, or Embroidery Type.
          </p>
        </div>
      ) : (
        <div className={`${adminTheme.card} overflow-x-auto p-0`}>
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#94A3B8]">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Label &amp; Key</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Visibility &amp; Filter</th>
                <th className="px-4 py-3">Values</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
              {items.map((item, idx) => (
                <tr key={item.id} className="hover:bg-[#F8FAFC]/60 dark:hover:bg-[#1E293B]/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!canWrite || idx === 0}
                        onClick={() => void handleMove(idx, -1)}
                        aria-label="Move up"
                        className="cursor-pointer rounded p-1 text-[#64748B] hover:bg-[#E2E8F0] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={!canWrite || idx === items.length - 1}
                        onClick={() => void handleMove(idx, 1)}
                        aria-label="Move down"
                        className="cursor-pointer rounded p-1 text-[#64748B] hover:bg-[#E2E8F0] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      {item.label}
                      {item.isRequired ? <span className="ml-1 text-[#DC2626]">*</span> : null}
                    </p>
                    <p className="font-mono text-[11px] text-[#64748B]">custom.{item.fieldKey}</p>
                  </td>
                  <td className="px-4 py-3 text-[12px]">{FIELD_TYPE_LABELS[item.fieldType]}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1 rounded bg-[#F1F5F9] px-2 py-0.5 dark:bg-[#1E293B]">
                        <Eye className="h-3 w-3" />
                        {item.isPublic ? "Public" : "Admin Only"}
                      </span>
                      {item.isFilterable ? (
                        <span className="inline-flex items-center gap-1 rounded bg-[#FFF7ED] px-2 py-0.5 text-[#C2410C] dark:bg-[#431407] dark:text-[#FDBA74]">
                          <Filter className="h-3 w-3" />
                          Filterable
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px]">
                    {item.storedValueCount ?? 0}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        item.isActive
                          ? "bg-[#DCFCE7] text-[#166534] dark:bg-[#14532D] dark:text-[#86EFAC]"
                          : "bg-[#F1F5F9] text-[#64748B] dark:bg-[#1E293B] dark:text-[#94A3B8]"
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {item.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canWrite ? (
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className={adminTheme.secondaryButton}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(item)}
                          className={adminTheme.secondaryButton}
                        >
                          {item.isActive ? "Deactivate" : "Activate"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteOrDeactivate(item)}
                          aria-label={`Remove ${item.label}`}
                          className="cursor-pointer rounded p-1.5 text-[#DC2626] hover:bg-[#FEE2E2]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
              <h3 className="text-[16px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {editing ? `Edit Custom Field: ${editing.label}` : "Create Custom Product Field"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="cursor-pointer rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {editing && (editing.storedValueCount ?? 0) > 0 ? (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#F59E0B] bg-[#FFFBEB] p-3 text-[12px] text-[#92400E] dark:bg-[#451A03] dark:text-[#FDE68A]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  This field already has {editing.storedValueCount} stored product values. Existing values are preserved; incompatible field type changes are blocked.
                </span>
              </div>
            ) : null}

            {formError ? (
              <div className={`${adminTheme.alertError} mt-4`}>{formError}</div>
            ) : null}

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={adminTheme.label}>Display Label *</label>
                  <input
                    required
                    value={label}
                    onChange={(e) => {
                      setLabel(e.target.value);
                      if (!editing && !fieldKey) {
                        setFieldKey(
                          e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, "_")
                            .replace(/^_+|_+$/g, "")
                            .slice(0, 48)
                        );
                      }
                    }}
                    placeholder="e.g. Wash Care"
                    className={adminTheme.input}
                  />
                </div>
                <div>
                  <label className={adminTheme.label}>Stable Field Key *</label>
                  <input
                    required
                    disabled={Boolean(editing)}
                    value={fieldKey}
                    onChange={(e) => setFieldKey(e.target.value.toLowerCase())}
                    placeholder="e.g. wash_care"
                    className={`${adminTheme.input} font-mono disabled:opacity-60`}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={adminTheme.label}>Field Type</label>
                  <select
                    value={fieldType}
                    onChange={(e) => setFieldType(e.target.value as CustomFieldType)}
                    className={adminTheme.input}
                  >
                    {CUSTOM_FIELD_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {FIELD_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={adminTheme.label}>Default Value (optional)</label>
                  <input
                    value={defaultVal}
                    onChange={(e) => setDefaultVal(e.target.value)}
                    placeholder="Optional default"
                    className={adminTheme.input}
                  />
                </div>
              </div>

              {editing && editing.fieldType !== fieldType && (editing.storedValueCount ?? 0) > 0 ? (
                <label className="flex items-center gap-2 text-[12px] font-medium text-[#B45309]">
                  <input
                    type="checkbox"
                    checked={confirmTypeConversion}
                    onChange={(e) => setConfirmTypeConversion(e.target.checked)}
                  />
                  Confirm safe type conversion (only lossless conversions such as Short Text → Long Text are permitted)
                </label>
              ) : null}

              <div>
                <label className={adminTheme.label}>Help Text / Description</label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Shown to store staff below the input"
                  className={adminTheme.input}
                />
              </div>

              {fieldType === "single_select" || fieldType === "multi_select" ? (
                <div>
                  <label className={adminTheme.label}>Allowed Options (one per line or comma-separated) *</label>
                  <textarea
                    rows={3}
                    required
                    value={optionsText}
                    onChange={(e) => setOptionsText(e.target.value)}
                    placeholder={"Dry Clean Only\nHand Wash Cold"}
                    className={adminTheme.input}
                  />
                </div>
              ) : null}

              {fieldType === "integer" || fieldType === "decimal" ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={adminTheme.label}>Minimum Value</label>
                    <input
                      type="number"
                      step={fieldType === "decimal" ? "any" : "1"}
                      value={minVal}
                      onChange={(e) => setMinVal(e.target.value)}
                      className={adminTheme.input}
                    />
                  </div>
                  <div>
                    <label className={adminTheme.label}>Maximum Value</label>
                    <input
                      type="number"
                      step={fieldType === "decimal" ? "any" : "1"}
                      value={maxVal}
                      onChange={(e) => setMaxVal(e.target.value)}
                      className={adminTheme.input}
                    />
                  </div>
                </div>
              ) : null}

              {fieldType === "short_text" || fieldType === "long_text" ? (
                <div>
                  <label className={adminTheme.label}>Maximum Length (optional)</label>
                  <input
                    type="number"
                    min={1}
                    value={maxLengthVal}
                    onChange={(e) => setMaxLengthVal(e.target.value)}
                    className={adminTheme.input}
                  />
                </div>
              ) : null}

              <div className="flex flex-wrap gap-5 pt-1 text-[13px]">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isRequired}
                    onChange={(e) => setIsRequired(e.target.checked)}
                    className="h-4 w-4 accent-[#F97316]"
                  />
                  Required for new products
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isPublic}
                    onChange={(e) => setIsPublic(e.target.checked)}
                    className="h-4 w-4 accent-[#F97316]"
                  />
                  Visible on public storefront
                </label>
                <label
                  className={`flex items-center gap-2 ${
                    FILTERABLE_CUSTOM_FIELD_TYPES.has(fieldType) ? "" : "opacity-40"
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!FILTERABLE_CUSTOM_FIELD_TYPES.has(fieldType)}
                    checked={FILTERABLE_CUSTOM_FIELD_TYPES.has(fieldType) ? isFilterable : false}
                    onChange={(e) => setIsFilterable(e.target.checked)}
                    className="h-4 w-4 accent-[#F97316]"
                  />
                  Filterable in collections (select/boolean only)
                </label>
              </div>

              {/* Live Preview */}
              <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3 dark:border-[#1E293B] dark:bg-[#0B1120]">
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Field Preview
                </p>
                <label className="block text-[12px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {label || "Field Label"}
                  {isRequired ? <span className="ml-1 text-[#DC2626]">*</span> : null}
                </label>
                {description ? (
                  <p className="text-[11px] text-[#64748B]">{description}</p>
                ) : null}
                <div className="mt-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#94A3B8] dark:border-[#1E293B] dark:bg-[#0F172A]">
                  {FIELD_TYPE_LABELS[fieldType]} input
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className={adminTheme.secondaryButton}
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className={adminTheme.primaryButton}>
                  {saving ? "Saving..." : editing ? "Save Changes" : "Create Field"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
