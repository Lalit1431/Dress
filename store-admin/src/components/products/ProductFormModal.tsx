"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { GripVertical, Image as ImageIcon, ImageOff, Loader2, Plus, Star, Trash2, Upload, X } from "lucide-react";
import type { StorageResourceUsageContract } from "@shared/contracts/api";
import type {
  CustomFieldDefinition,
  CustomFieldPrimitiveValue,
} from "@shared/extensions/types";
import {
  buildVariantSku,
  resolveColorHexByName,
  slugifyColorId,
} from "@shared/contracts/variants";
import { CategoryFormModal } from "@/components/categories/CategoryFormModal";
import { MediaPickerModal } from "@/components/media/MediaPickerModal";
import { adminApiFetch, uploadTenantMedia } from "@/components/clientApi";
import { formatStorageBytes, type DashboardLang } from "@/components/dashboard/types";
import { adminTheme } from "@/components/ui/admin-theme";
import { SearchableCategorySelect } from "./SearchableCategorySelect";
import {
  PRODUCTS_COPY,
  resolveAdminImagePreviewUrl,
  type AdminCategoryItem,
  type AdminProductColor,
  type AdminProductImageInput,
  type AdminProductItem,
  type AdminProductVariant,
} from "./types";

const STANDARD_FASHION_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "XXXL", "Free Size"];

interface ProductFormModalProps {
  open: boolean;
  lang: DashboardLang;
  categories: AdminCategoryItem[];
  canCreateCategory: boolean;
  storageUsage?: StorageResourceUsageContract | null;
  editingProduct: AdminProductItem | null;
  customFieldDefinitions?: CustomFieldDefinition[];
  onCategoriesRefresh: () => Promise<AdminCategoryItem[] | void>;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}

export function ProductFormModal({
  open,
  lang,
  categories,
  canCreateCategory,
  storageUsage,
  editingProduct,
  customFieldDefinitions = [],
  onCategoriesRefresh,
  onClose,
  onSaved,
}: ProductFormModalProps) {
  const copy = PRODUCTS_COPY[lang].modal;
  const isEditing = Boolean(editingProduct);

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [customValues, setCustomValues] = useState<Record<string, CustomFieldPrimitiveValue>>({});
  const [categoryId, setCategoryId] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [fabric, setFabric] = useState("");

  const [priceInr, setPriceInr] = useState("");
  const [originalPriceInr, setOriginalPriceInr] = useState("");

  const [initialStock, setInitialStock] = useState("0");
  const [colors, setColors] = useState<AdminProductColor[]>([]);
  const [newColorName, setNewColorName] = useState("");
  const [newColorHex, setNewColorHex] = useState("#EC4899");

  const [sizes, setSizes] = useState<string[]>([]);
  const [customSizeInput, setCustomSizeInput] = useState("");

  const [variants, setVariants] = useState<AdminProductVariant[]>([]);
  const [selectedVariantKeys, setSelectedVariantKeys] = useState<Set<string>>(new Set());
  const [bulkStockValue, setBulkStockValue] = useState("");
  const [bulkPriceValue, setBulkPriceValue] = useState("");

  const [activeImageColorId, setActiveImageColorId] = useState<string>("__default__");
  const [images, setImages] = useState<AdminProductImageInput[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const [isActive, setIsActive] = useState(true);
  const [isNewArrival, setIsNewArrival] = useState(false);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [isTrending, setIsTrending] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [newCategoryInitialTitle, setNewCategoryInitialTitle] = useState("");
  const [inlineCategoryNotice, setInlineCategoryNotice] = useState<string | null>(null);

  const latestCategoriesRef = useRef(categories);
  useEffect(() => {
    latestCategoriesRef.current = categories;
  }, [categories]);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setUploadPct(null);
    setBrokenImages({});
    setCategoryModalOpen(false);
    setNewCategoryInitialTitle("");
    setInlineCategoryNotice(null);
    setSelectedVariantKeys(new Set());
    setBulkStockValue("");
    setBulkPriceValue("");
    setNewColorName("");
    setNewColorHex("#EC4899");
    setCustomSizeInput("");

    if (editingProduct) {
      setName(editingProduct.name);
      setCode(editingProduct.code);
      setCategoryId(editingProduct.categoryId);
      setShortDescription(editingProduct.shortDescription ?? "");
      setFabric(editingProduct.fabric ?? "");
      setPriceInr(String(editingProduct.priceInr));
      setOriginalPriceInr(
        editingProduct.originalPriceInr !== null ? String(editingProduct.originalPriceInr) : ""
      );
      setInitialStock(String(editingProduct.totalStock ?? 0));

      const normalizedColors: AdminProductColor[] = (editingProduct.colors ?? []).map((c) => ({
        id: c.id || slugifyColorId(c.name),
        name: c.name,
        hex: c.hex || resolveColorHexByName(c.name),
      }));
      setColors(normalizedColors);
      setActiveImageColorId(normalizedColors[0]?.id ?? "__default__");
      setSizes(editingProduct.sizes ?? []);
      setVariants(
        (editingProduct.variants ?? []).map((v) => ({
          ...v,
          colorId: v.colorId || slugifyColorId(v.colorName),
          colorHex: v.colorHex || resolveColorHexByName(v.colorName),
        }))
      );
      setImages(
        (editingProduct.images ?? []).map((img) => ({
          r2Key: img.r2Key,
          url: img.url,
          altText: img.altText,
          colorId: img.colorId ?? null,
          colorName: img.colorName ?? null,
          variantSku: img.variantSku ?? null,
          isPrimary: Boolean(img.isPrimary),
        }))
      );
      setIsActive(editingProduct.isActive);
      setIsNewArrival(editingProduct.isNewArrival);
      setIsBestSeller(editingProduct.isBestSeller);
      setIsTrending(editingProduct.isTrending);
      setCustomValues({ ...(editingProduct.customFields ?? {}) });
    } else {
      setCustomValues({});
      setName("");
      setCode("");
      setCategoryId(latestCategoriesRef.current[0]?.id ?? "");
      setShortDescription("");
      setFabric("");
      setPriceInr("");
      setOriginalPriceInr("");
      setInitialStock("0");
      setColors([]);
      setActiveImageColorId("__default__");
      setSizes([]);
      setVariants([]);
      setImages([]);
      setIsActive(true);
      setIsNewArrival(false);
      setIsBestSeller(false);
      setIsTrending(false);
    }
  }, [open, editingProduct]);

  useEffect(() => {
    if (open && !editingProduct && !categoryId && categories[0]?.id) {
      setCategoryId(categories[0].id);
    }
  }, [open, editingProduct, categoryId, categories]);

  const totalVariantStock = useMemo(
    () =>
      variants.length > 0
        ? variants.reduce((sum, v) => sum + (v.isActive ? Math.max(0, v.quantity) : 0), 0)
        : Number(initialStock || 0),
    [variants, initialStock]
  );

  if (!open) return null;

  const syncVariantsForMatrix = (nextColors: AdminProductColor[], nextSizes: string[]) => {
    const baseSku = code.trim().toUpperCase() || "SKU";
    const effColors =
      nextColors.length > 0
        ? nextColors
        : [{ id: "clr_default", name: "Default", hex: "#0F172A" }];
    const effSizes = nextSizes.length > 0 ? nextSizes : ["Free Size"];

    setVariants((prev) => {
      const existingByCombo = new Map<string, AdminProductVariant>();
      for (const v of prev) {
        existingByCombo.set(`${v.colorId.toLowerCase()}::${v.size.toLowerCase()}`, v);
      }
      const next: AdminProductVariant[] = [];
      for (const color of effColors) {
        for (const size of effSizes) {
          const comboKey = `${color.id.toLowerCase()}::${size.toLowerCase()}`;
          const existing = existingByCombo.get(comboKey);
          if (existing) {
            next.push({
              ...existing,
              colorName: color.name,
              colorHex: color.hex,
            });
          } else {
            next.push({
              sku: buildVariantSku(baseSku, color.name, size),
              size,
              colorId: color.id,
              colorName: color.name,
              colorHex: color.hex,
              quantity: 0,
              reservedQuantity: 0,
              availableQuantity: 0,
              lowStockThreshold: 5,
              priceOverrideInr: null,
              originalPriceOverrideInr: null,
              isActive: true,
            });
          }
        }
      }
      return next;
    });
  };

  const handleAddColor = () => {
    const trimmed = newColorName.trim().replace(/\s+/g, " ");
    if (!trimmed) return;
    if (colors.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      setFormError(`Colour "${trimmed}" already exists.`);
      return;
    }
    setFormError(null);
    const id = slugifyColorId(trimmed);
    const resolvedHex = /^#[0-9a-fA-F]{3,8}$/.test(newColorHex)
      ? newColorHex.toUpperCase()
      : resolveColorHexByName(trimmed);
    const nextColors = [...colors, { id, name: trimmed, hex: resolvedHex }];
    setColors(nextColors);
    if (activeImageColorId === "__default__") setActiveImageColorId(id);
    setNewColorName("");
    syncVariantsForMatrix(nextColors, sizes);
  };

  const handleUpdateColor = (idx: number, patch: Partial<AdminProductColor>) => {
    const nextColors = colors.map((c, i) => (i === idx ? { ...c, ...patch } : c));
    setColors(nextColors);
    setVariants((prev) =>
      prev.map((v) =>
        v.colorId === colors[idx].id
          ? {
              ...v,
              colorName: nextColors[idx].name,
              colorHex: nextColors[idx].hex,
            }
          : v
      )
    );
  };

  const handleRemoveColor = (colorId: string) => {
    const affected = variants.filter((v) => v.colorId === colorId);
    const hasReserved = affected.some((v) => (v.reservedQuantity ?? 0) > 0);
    if (hasReserved) {
      setFormError(
        "Cannot remove a colour with reserved stock. Clear or fulfill reserved orders first."
      );
      return;
    }
    const stockedQty = affected.reduce((sum, v) => sum + Math.max(0, v.quantity), 0);
    if (
      stockedQty > 0 &&
      typeof window !== "undefined" &&
      !window.confirm(
        `This colour has ${stockedQty} units across ${affected.length} variant(s). Remove this colour from the matrix?`
      )
    ) {
      return;
    }
    const nextColors = colors.filter((c) => c.id !== colorId);
    setColors(nextColors);
    setImages((prev) =>
      prev.map((img) =>
        img.colorId === colorId ? { ...img, colorId: null, colorName: null } : img
      )
    );
    if (activeImageColorId === colorId) {
      setActiveImageColorId(nextColors[0]?.id ?? "__default__");
    }
    syncVariantsForMatrix(nextColors, sizes);
  };

  const handleToggleSize = (size: string) => {
    const exists = sizes.some((s) => s.toLowerCase() === size.toLowerCase());
    if (exists) {
      const affected = variants.filter((v) => v.size.toLowerCase() === size.toLowerCase());
      const hasReserved = affected.some((v) => (v.reservedQuantity ?? 0) > 0);
      if (hasReserved) {
        setFormError(
          `Cannot remove size "${size}" while it has reserved stock.`
        );
        return;
      }
      const stockedQty = affected.reduce((sum, v) => sum + Math.max(0, v.quantity), 0);
      if (
        stockedQty > 0 &&
        typeof window !== "undefined" &&
        !window.confirm(
          `Size "${size}" has ${stockedQty} units across ${affected.length} variant(s). Remove this size from the matrix?`
        )
      ) {
        return;
      }
    }
    const nextSizes = exists
      ? sizes.filter((s) => s.toLowerCase() !== size.toLowerCase())
      : [...sizes, size];
    setSizes(nextSizes);
    syncVariantsForMatrix(colors, nextSizes);
  };

  const handleAddCustomSize = () => {
    const trimmed = customSizeInput.trim();
    if (!trimmed) return;
    if (sizes.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setFormError(`Size "${trimmed}" already added.`);
      return;
    }
    setFormError(null);
    const nextSizes = [...sizes, trimmed];
    setSizes(nextSizes);
    setCustomSizeInput("");
    syncVariantsForMatrix(colors, nextSizes);
  };

  const handleApplyBulkStock = () => {
    const qty = Math.round(Number(bulkStockValue));
    if (!Number.isFinite(qty) || qty < 0) return;
    setVariants((prev) =>
      prev.map((v) => {
        const key = `${v.colorId}::${v.size}`;
        if (!selectedVariantKeys.has(key)) return v;
        const minAllowed = v.reservedQuantity ?? 0;
        const safeQty = Math.max(minAllowed, qty);
        return {
          ...v,
          quantity: safeQty,
          availableQuantity: Math.max(0, safeQty - minAllowed),
        };
      })
    );
  };

  const handleApplyBulkPrice = () => {
    const price = bulkPriceValue.trim() ? Math.round(Number(bulkPriceValue)) : null;
    if (price !== null && (!Number.isFinite(price) || price <= 0)) return;
    setVariants((prev) =>
      prev.map((v) => {
        const key = `${v.colorId}::${v.size}`;
        return selectedVariantKeys.has(key) ? { ...v, priceOverrideInr: price } : v;
      })
    );
  };

  const currentScopeImages = images
    .map((img, globalIdx) => ({ img, globalIdx }))
    .filter(({ img }) =>
      activeImageColorId === "__default__"
        ? !img.colorId
        : img.colorId === activeImageColorId
    );

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setFormError(null);
    setUploadPct(5);
    const uploaded = await uploadTenantMedia("products", file, (pct) => {
      setUploadPct(pct);
    });
    setUploadPct(null);

    if (!uploaded.ok || !uploaded.r2Key || !uploaded.publicUrl) {
      setFormError(uploaded.error ?? "Image upload failed.");
      return;
    }

    const activeColor =
      activeImageColorId === "__default__"
        ? null
        : colors.find((c) => c.id === activeImageColorId) ?? null;

    setImages((prev) => {
      const hasPrimaryInScope = prev.some((img) =>
        activeColor ? img.colorId === activeColor.id && img.isPrimary : !img.colorId && img.isPrimary
      );
      return [
        ...prev,
        {
          r2Key: uploaded.r2Key!,
          url: uploaded.publicUrl!,
          altText: activeColor
            ? `${name.trim() || "Product"} - ${activeColor.name}`
            : name.trim() || "Product image",
          colorId: activeColor?.id ?? null,
          colorName: activeColor?.name ?? null,
          isPrimary: !hasPrimaryInScope,
        },
      ];
    });
  };

  const handleSetPrimaryImage = (targetGlobalIdx: number) => {
    const targetColorId = images[targetGlobalIdx]?.colorId ?? null;
    setImages((prev) =>
      prev.map((img, idx) =>
        (img.colorId ?? null) === targetColorId
          ? { ...img, isPrimary: idx === targetGlobalIdx }
          : img
      )
    );
  };

  const handleRemoveImage = async (globalIdx: number, r2Key: string) => {
    const stillUsedElsewhere = images.some((img, i) => i !== globalIdx && img.r2Key === r2Key);
    if (!stillUsedElsewhere && r2Key && r2Key.startsWith("tenants/")) {
      await adminApiFetch(`/api/media/object?key=${encodeURIComponent(r2Key)}`, {
        method: "DELETE",
      });
    }
    setImages((prev) => prev.filter((_, i) => i !== globalIdx));
  };

  const handleDropReorder = (toGlobalIdx: number) => {
    if (dragIndex === null || dragIndex === toGlobalIdx) return;
    setImages((prev) => {
      const copyArr = [...prev];
      const [moved] = copyArr.splice(dragIndex, 1);
      copyArr.splice(toGlobalIdx, 0, moved);
      return copyArr;
    });
    setDragIndex(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    const trimmedCode = code.trim().toUpperCase();
    const selectedCategoryId = categoryId.trim();
    const parsedPrice = Number(priceInr);
    const parsedOrig = originalPriceInr.trim() ? Number(originalPriceInr.trim()) : null;

    if (trimmedName.length < 2) {
      setFormError("Product name is required (at least 2 characters).");
      return;
    }
    if (trimmedCode.length < 2) {
      setFormError("SKU code is required (at least 2 characters).");
      return;
    }
    if (!selectedCategoryId) {
      setFormError("Please select a product category.");
      return;
    }
    if (!priceInr.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError("Selling price must be greater than 0.");
      return;
    }
    if (parsedOrig !== null && (!Number.isFinite(parsedOrig) || parsedOrig < parsedPrice)) {
      setFormError("Original / MRP price must be greater than or equal to selling price.");
      return;
    }

    const seenSkus = new Set<string>();
    for (const v of variants) {
      const sku = v.sku.trim().toUpperCase();
      if (!sku) {
        setFormError("Every variant row must have a SKU.");
        return;
      }
      if (seenSkus.has(sku)) {
        setFormError(`Duplicate variant SKU "${sku}".`);
        return;
      }
      seenSkus.add(sku);
      if (v.quantity < 0) {
        setFormError(`Variant "${sku}" stock cannot be negative.`);
        return;
      }
      if (v.quantity < (v.reservedQuantity ?? 0)) {
        setFormError(
          `Variant "${sku}" stock (${v.quantity}) cannot be less than reserved (${v.reservedQuantity}).`
        );
        return;
      }
    }

    const payload = {
      name: trimmedName,
      code: trimmedCode,
      categoryId: selectedCategoryId,
      priceInr: Math.round(parsedPrice),
      originalPriceInr: parsedOrig !== null ? Math.round(parsedOrig) : null,
      shortDescription: shortDescription.trim(),
      fabric: fabric.trim(),
      sizes: sizes.length > 0 ? sizes : ["Free Size"],
      colors,
      variants: variants.map((v) => ({
        id: v.id,
        sku: v.sku.trim().toUpperCase(),
        size: v.size,
        colorId: v.colorId,
        colorName: v.colorName,
        colorHex: v.colorHex,
        quantity: Math.round(v.quantity),
        lowStockThreshold: Math.max(0, Math.round(v.lowStockThreshold || 5)),
        priceOverrideInr:
          v.priceOverrideInr && v.priceOverrideInr > 0 ? Math.round(v.priceOverrideInr) : null,
        originalPriceOverrideInr:
          v.originalPriceOverrideInr && v.originalPriceOverrideInr > 0
            ? Math.round(v.originalPriceOverrideInr)
            : null,
        isActive: v.isActive,
      })),
      isActive,
      isNewArrival,
      isBestSeller,
      isTrending,
      ...(variants.length === 0 && !isEditing
        ? { initialStock: Math.max(0, Math.round(Number(initialStock || 0))) }
        : {}),
      images,
      ...(customFieldDefinitions.length > 0 ? { customFields: customValues } : {}),
    };

    setSubmitting(true);
    try {
      const res =
        isEditing && editingProduct
          ? await adminApiFetch<{ error?: string }>(`/api/store-admin/products/${editingProduct.id}`, {
              method: "PATCH",
              body: JSON.stringify(payload),
            })
          : await adminApiFetch<{ error?: string }>("/api/store-admin/products", {
              method: "POST",
              body: JSON.stringify(payload),
            });

      if (!res.ok) {
        setFormError(res.data.error ?? "Could not save product.");
        return;
      }

      await onSaved(
        isEditing ? `Product "${trimmedName}" updated.` : `Product "${trimmedName}" created.`
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls = adminTheme.input;
  const labelCls = adminTheme.label;

  return (
    <>
      <div
        className={adminTheme.modalBackdrop}
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-modal-title"
      >
        <div className={`${adminTheme.modalPanel} max-w-5xl`}>
          <div className={adminTheme.modalHeader}>
            <h2 id="product-modal-title" className="text-[16px] font-semibold">
              {isEditing ? copy.editTitle : copy.addTitle}
            </h2>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              aria-label={copy.cancel}
              className="cursor-pointer rounded-[6px] p-1 text-[#94A3B8] transition hover:bg-[#1E293B] hover:text-[#F8FAFC]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex-1 space-y-6 overflow-y-auto p-6">
            {formError ? <div className={adminTheme.alertError}>{formError}</div> : null}

            {/* 1. Basic Information */}
            <section className="space-y-3">
              <h3 className={adminTheme.groupHeading}>{copy.basicSection}</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={labelCls}>
                    {copy.productName} <span className="text-[#DC2626]">*</span>
                  </label>
                  <input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>
                    {copy.skuCode} <span className="text-[#DC2626]">*</span>
                  </label>
                  <input required value={code} onChange={(e) => setCode(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>
                    {copy.category} <span className="text-[#DC2626]">*</span>
                  </label>
                  <SearchableCategorySelect
                    lang={lang}
                    categories={categories}
                    value={categoryId}
                    canCreateCategory={canCreateCategory}
                    onChange={(nextId) => {
                      setCategoryId(nextId);
                      setInlineCategoryNotice(null);
                    }}
                    onCreateNewClick={(initialSearchText) => {
                      setNewCategoryInitialTitle(initialSearchText);
                      setCategoryModalOpen(true);
                    }}
                  />
                  {inlineCategoryNotice ? (
                    <p className="mt-1.5 text-[12px] font-medium text-[#16A34A] dark:text-[#4ADE80]">
                      {inlineCategoryNotice}
                    </p>
                  ) : null}
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>{copy.shortDescription}</label>
                  <textarea
                    rows={2}
                    value={shortDescription}
                    onChange={(e) => setShortDescription(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>{copy.materialSpec}</label>
                  <input value={fabric} onChange={(e) => setFabric(e.target.value)} className={inputCls} />
                </div>
              </div>
            </section>

            {/* 2. Pricing */}
            <section className="space-y-3">
              <h3 className={adminTheme.groupHeading}>{copy.pricingSection}</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>
                    {copy.sellingPrice} <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="1"
                    required
                    value={priceInr}
                    onChange={(e) => setPriceInr(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>{copy.originalPrice}</label>
                  <input
                    type="number"
                    min={1}
                    step="1"
                    value={originalPriceInr}
                    onChange={(e) => setOriginalPriceInr(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            </section>

            {/* 3. Colours & Sizes */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={adminTheme.groupHeading}>Colours & Sizes</h3>
                <button
                  type="button"
                  onClick={() => syncVariantsForMatrix(colors, sizes)}
                  className="cursor-pointer rounded-[6px] border border-[#F97316] px-2.5 py-1 text-[12px] font-medium text-[#F97316] hover:bg-[#FFF7ED] dark:hover:bg-[#7C2D12]/20"
                >
                  Sync Variant Matrix
                </button>
              </div>

              {/* Colours */}
              <div className={`${adminTheme.subSurface} space-y-3 p-4`}>
                <p className="text-[12px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
                  Colours ({colors.length})
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    placeholder="Colour name (e.g. Pink)"
                    value={newColorName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewColorName(val);
                      const autoHex = resolveColorHexByName(val, "");
                      if (autoHex) setNewColorHex(autoHex);
                    }}
                    className={`${inputCls} min-w-[180px] flex-1`}
                  />
                  <input
                    type="color"
                    aria-label="Colour swatch picker"
                    value={/^#[0-9a-fA-F]{6}$/.test(newColorHex) ? newColorHex : "#0F172A"}
                    onChange={(e) => setNewColorHex(e.target.value)}
                    className="h-10 w-12 shrink-0 cursor-pointer rounded-[8px] border border-[#E2E8F0] bg-transparent p-0.5 dark:border-[#1E293B]"
                  />
                  <input
                    placeholder="#EC4899"
                    value={newColorHex}
                    onChange={(e) => setNewColorHex(e.target.value)}
                    className={`${inputCls} w-28`}
                  />
                  <button
                    type="button"
                    onClick={handleAddColor}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-[8px] bg-[#0F172A] px-3 py-2 text-[12px] font-medium text-white hover:bg-[#1E293B]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Colour
                  </button>
                </div>

                {colors.length > 0 ? (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {colors.map((c, idx) => (
                      <div
                        key={c.id}
                        className="flex items-center gap-2 rounded-[8px] border border-[#E2E8F0] bg-white px-2.5 py-2 dark:border-[#1E293B] dark:bg-[#0F172A]"
                      >
                        <input
                          type="color"
                          value={/^#[0-9a-fA-F]{6}$/.test(c.hex) ? c.hex : "#0F172A"}
                          onChange={(e) => handleUpdateColor(idx, { hex: e.target.value.toUpperCase() })}
                          className="h-7 w-7 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                        />
                        <input
                          value={c.name}
                          onChange={(e) => handleUpdateColor(idx, { name: e.target.value })}
                          className="min-w-0 flex-1 bg-transparent text-[13px] text-[#0F172A] focus:outline-none dark:text-[#F8FAFC]"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveColor(c.id)}
                          aria-label={`Remove ${c.name}`}
                          className="cursor-pointer rounded p-1 text-[#DC2626] hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Sizes */}
              <div className={`${adminTheme.subSurface} space-y-3 p-4`}>
                <p className="text-[12px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
                  Sizes ({sizes.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {STANDARD_FASHION_SIZES.map((s) => {
                    const active = sizes.some((x) => x.toLowerCase() === s.toLowerCase());
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => handleToggleSize(s)}
                        className={`cursor-pointer rounded-[6px] border px-3 py-1.5 text-[12px] font-medium transition ${
                          active
                            ? "border-[#F97316] bg-[#F97316] text-white"
                            : "border-[#CBD5E1] bg-white text-[#334155] hover:border-[#F97316] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#CBD5E1]"
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    placeholder="Custom / numeric size (e.g. 38, 40, 2-4Y)"
                    value={customSizeInput}
                    onChange={(e) => setCustomSizeInput(e.target.value)}
                    className={`${inputCls} max-w-xs`}
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomSize}
                    className="cursor-pointer rounded-[8px] border border-[#CBD5E1] px-3 py-2 text-[12px] font-medium text-[#0F172A] hover:border-[#F97316] dark:border-[#334155] dark:text-[#F8FAFC]"
                  >
                    + Add Size
                  </button>
                </div>
                {sizes.filter((s) => !STANDARD_FASHION_SIZES.includes(s)).length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {sizes
                      .filter((s) => !STANDARD_FASHION_SIZES.includes(s))
                      .map((s) => (
                        <span
                          key={s}
                          className="inline-flex items-center gap-1 rounded-full bg-[#FFEDD5] px-2.5 py-0.5 text-[12px] font-medium text-[#9A3412]"
                        >
                          {s}
                          <button
                            type="button"
                            onClick={() => handleToggleSize(s)}
                            className="cursor-pointer hover:text-[#DC2626]"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                  </div>
                ) : null}
              </div>
            </section>

            {/* 4. Colour-wise Images */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={adminTheme.groupHeading}>Colour-wise Images</h3>
                {storageUsage ? (
                  <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Storage: {formatStorageBytes(storageUsage.effectiveUsedBytes)} /{" "}
                    {formatStorageBytes(storageUsage.limitBytes)} (
                    {formatStorageBytes(storageUsage.remainingBytes)} remaining)
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveImageColorId("__default__")}
                  className={`cursor-pointer rounded-[6px] border px-3 py-1.5 text-[12px] font-medium ${
                    activeImageColorId === "__default__"
                      ? "border-[#0F172A] bg-[#0F172A] text-white"
                      : "border-[#CBD5E1] text-[#334155] dark:border-[#334155] dark:text-[#CBD5E1]"
                  }`}
                >
                  Default Gallery ({images.filter((i) => !i.colorId).length})
                </button>
                {colors.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveImageColorId(c.id)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] border px-3 py-1.5 text-[12px] font-medium ${
                      activeImageColorId === c.id
                        ? "border-[#F97316] bg-[#FFF7ED] text-[#9A3412] dark:bg-[#7C2D12]/30 dark:text-[#FDBA74]"
                        : "border-[#CBD5E1] text-[#334155] dark:border-[#334155] dark:text-[#CBD5E1]"
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-black/15"
                      style={{ backgroundColor: c.hex }}
                    />
                    {c.name} ({images.filter((i) => i.colorId === c.id).length})
                  </button>
                ))}
              </div>

              {storageUsage && (storageUsage.limitReached || !storageUsage.accountingComplete) ? (
                <div className={adminTheme.alertError}>
                  {!storageUsage.accountingComplete
                    ? "Media accounting reconciliation is pending. New uploads are temporarily paused."
                    : `Storage limit reached (${formatStorageBytes(storageUsage.effectiveUsedBytes)} / ${formatStorageBytes(storageUsage.limitBytes)}).`}
                </div>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <label className={`${adminTheme.dropzone} flex-1`}>
                    <Upload className="h-5 w-5 text-[#F97316]" />
                    <span className="text-[13px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                      {activeImageColorId === "__default__"
                        ? copy.uploadImage
                        : `Upload image for ${colors.find((c) => c.id === activeImageColorId)?.name ?? "selected colour"}`}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      disabled={uploadPct !== null}
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setMediaPickerOpen(true)}
                    className={`${adminTheme.secondaryButton} shrink-0 justify-center`}
                  >
                    <ImageIcon className="h-4 w-4 text-[#F97316]" />
                    <span>{lang === "mr" ? "मीडिया लायब्ररीमधून निवडा" : "Choose from Media Library"}</span>
                  </button>
                </div>
              )}

              {uploadPct !== null ? (
                <div className="space-y-1">
                  <p className="text-[12px] font-medium text-[#F97316]">
                    {copy.uploadingProgress(uploadPct)}
                  </p>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                    <div className="h-full bg-[#F97316] transition-all" style={{ width: `${uploadPct}%` }} />
                  </div>
                </div>
              ) : null}

              {currentScopeImages.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {currentScopeImages.map(({ img, globalIdx }) => {
                    const previewUrl = resolveAdminImagePreviewUrl(img);
                    const previewBroken = brokenImages[img.r2Key || String(globalIdx)];
                    return (
                      <div
                        key={`${img.r2Key}-${globalIdx}`}
                        draggable
                        onDragStart={() => setDragIndex(globalIdx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDropReorder(globalIdx)}
                        className={`${adminTheme.subSurface} relative overflow-hidden`}
                      >
                        <div className="flex h-28 w-full items-center justify-center overflow-hidden">
                          {previewUrl && !previewBroken ? (
                            <img
                              src={previewUrl}
                              alt={img.altText || name || "Product image"}
                              onError={() =>
                                setBrokenImages((prev) => ({
                                  ...prev,
                                  [img.r2Key || String(globalIdx)]: true,
                                }))
                              }
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <ImageOff className="h-6 w-6 text-[#94A3B8]" />
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 text-[#64748B]">
                            <GripVertical className="h-3 w-3 cursor-grab" />
                            <button
                              type="button"
                              onClick={() => handleSetPrimaryImage(globalIdx)}
                              title="Set primary image"
                              className={`cursor-pointer ${
                                img.isPrimary ? "text-[#F97316]" : "text-[#94A3B8] hover:text-[#F97316]"
                              }`}
                            >
                              <Star className="h-3.5 w-3.5" fill={img.isPrimary ? "currentColor" : "none"} />
                            </button>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(globalIdx, img.r2Key)}
                            aria-label="Remove image"
                            className="cursor-pointer rounded p-0.5 text-[#DC2626] hover:bg-[#FEE2E2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                  No images in this gallery yet.
                </p>
              )}
            </section>

            {/* 5. Variant Inventory Matrix */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={adminTheme.groupHeading}>
                  Variant Inventory (Total Active Stock: {totalVariantStock})
                </h3>
                {variants.length > 0 && selectedVariantKeys.size > 0 ? (
                  <div className="flex flex-wrap items-center gap-2 text-[12px]">
                    <input
                      type="number"
                      min={0}
                      placeholder="Bulk stock"
                      value={bulkStockValue}
                      onChange={(e) => setBulkStockValue(e.target.value)}
                      className="w-24 rounded border border-[#CBD5E1] px-2 py-1 text-[12px] dark:border-[#334155] dark:bg-[#0F172A]"
                    />
                    <button
                      type="button"
                      onClick={handleApplyBulkStock}
                      className="cursor-pointer rounded bg-[#0F172A] px-2.5 py-1 text-white"
                    >
                      Apply Stock
                    </button>
                    <input
                      type="number"
                      min={1}
                      placeholder="Bulk ₹"
                      value={bulkPriceValue}
                      onChange={(e) => setBulkPriceValue(e.target.value)}
                      className="w-24 rounded border border-[#CBD5E1] px-2 py-1 text-[12px] dark:border-[#334155] dark:bg-[#0F172A]"
                    />
                    <button
                      type="button"
                      onClick={handleApplyBulkPrice}
                      className="cursor-pointer rounded bg-[#F97316] px-2.5 py-1 text-white"
                    >
                      Apply Price
                    </button>
                  </div>
                ) : null}
              </div>

              {variants.length === 0 ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelCls}>{copy.initialStock}</label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      disabled={isEditing}
                      value={initialStock}
                      onChange={(e) => setInitialStock(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-[8px] border border-[#E2E8F0] dark:border-[#1E293B]">
                  <table className="w-full min-w-[780px] text-left text-[12px]">
                    <thead className="bg-[#F8FAFC] text-[#475569] dark:bg-[#1E293B] dark:text-[#CBD5E1]">
                      <tr>
                        <th className="p-2">
                          <input
                            type="checkbox"
                            checked={selectedVariantKeys.size === variants.length}
                            onChange={(e) =>
                              setSelectedVariantKeys(
                                e.target.checked
                                  ? new Set(variants.map((v) => `${v.colorId}::${v.size}`))
                                  : new Set()
                              )
                            }
                          />
                        </th>
                        <th className="p-2">Colour</th>
                        <th className="p-2">Size</th>
                        <th className="p-2">Variant SKU</th>
                        <th className="p-2">Price ₹</th>
                        <th className="p-2">MRP ₹</th>
                        <th className="p-2">Stock</th>
                        <th className="p-2">Reserved</th>
                        <th className="p-2">Avail</th>
                        <th className="p-2">Low ≤</th>
                        <th className="p-2">Active</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                      {variants.map((v, idx) => {
                        const rowKey = `${v.colorId}::${v.size}`;
                        const reserved = v.reservedQuantity ?? 0;
                        const avail = Math.max(0, v.quantity - reserved);
                        return (
                          <tr key={rowKey}>
                            <td className="p-2">
                              <input
                                type="checkbox"
                                checked={selectedVariantKeys.has(rowKey)}
                                onChange={(e) => {
                                  const next = new Set(selectedVariantKeys);
                                  if (e.target.checked) next.add(rowKey);
                                  else next.delete(rowKey);
                                  setSelectedVariantKeys(next);
                                }}
                              />
                            </td>
                            <td className="p-2 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className="h-3.5 w-3.5 rounded-full border border-black/15"
                                  style={{ backgroundColor: v.colorHex }}
                                />
                                {v.colorName}
                              </span>
                            </td>
                            <td className="p-2 whitespace-nowrap font-medium">{v.size}</td>
                            <td className="p-2">
                              <input
                                value={v.sku}
                                onChange={(e) =>
                                  setVariants((prev) =>
                                    prev.map((row, i) => (i === idx ? { ...row, sku: e.target.value } : row))
                                  )
                                }
                                className="w-36 rounded border border-[#CBD5E1] px-2 py-1 dark:border-[#334155] dark:bg-[#0F172A]"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                min={1}
                                placeholder="Base"
                                value={v.priceOverrideInr ?? ""}
                                onChange={(e) =>
                                  setVariants((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? {
                                            ...row,
                                            priceOverrideInr: e.target.value
                                              ? Math.round(Number(e.target.value))
                                              : null,
                                          }
                                        : row
                                    )
                                  )
                                }
                                className="w-20 rounded border border-[#CBD5E1] px-2 py-1 dark:border-[#334155] dark:bg-[#0F172A]"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                min={1}
                                placeholder="Base"
                                value={v.originalPriceOverrideInr ?? ""}
                                onChange={(e) =>
                                  setVariants((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? {
                                            ...row,
                                            originalPriceOverrideInr: e.target.value
                                              ? Math.round(Number(e.target.value))
                                              : null,
                                          }
                                        : row
                                    )
                                  )
                                }
                                className="w-20 rounded border border-[#CBD5E1] px-2 py-1 dark:border-[#334155] dark:bg-[#0F172A]"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                min={reserved}
                                value={v.quantity}
                                onChange={(e) =>
                                  setVariants((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? {
                                            ...row,
                                            quantity: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                          }
                                        : row
                                    )
                                  )
                                }
                                className="w-16 rounded border border-[#CBD5E1] px-2 py-1 dark:border-[#334155] dark:bg-[#0F172A]"
                              />
                            </td>
                            <td className="p-2 text-[#64748B]">{reserved}</td>
                            <td className="p-2 font-medium">{avail}</td>
                            <td className="p-2">
                              <input
                                type="number"
                                min={0}
                                value={v.lowStockThreshold}
                                onChange={(e) =>
                                  setVariants((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? {
                                            ...row,
                                            lowStockThreshold: Math.max(
                                              0,
                                              Math.round(Number(e.target.value) || 0)
                                            ),
                                          }
                                        : row
                                    )
                                  )
                                }
                                className="w-14 rounded border border-[#CBD5E1] px-2 py-1 dark:border-[#334155] dark:bg-[#0F172A]"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="checkbox"
                                checked={v.isActive}
                                onChange={(e) =>
                                  setVariants((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, isActive: e.target.checked } : row
                                    )
                                  )
                                }
                                className="accent-[#F97316]"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* 5.5 Additional Product Details (Custom Product Fields Extension) */}
            {customFieldDefinitions.length > 0 ? (
              <section className="space-y-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#0B1120]">
                <h3 className={adminTheme.groupHeading}>Additional Product Details</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  {customFieldDefinitions.map((def) => {
                    const val = customValues[def.fieldKey];
                    const setField = (next: CustomFieldPrimitiveValue) =>
                      setCustomValues((prev) => ({ ...prev, [def.fieldKey]: next }));

                    return (
                      <div
                        key={def.id}
                        className={def.fieldType === "long_text" ? "sm:col-span-2" : ""}
                      >
                        <label className="mb-1 block text-[12px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          {def.label}
                          {def.isRequired ? <span className="ml-1 text-[#DC2626]">*</span> : null}
                        </label>
                        {def.description ? (
                          <p className="mb-1 text-[11px] text-[#64748B]">{def.description}</p>
                        ) : null}

                        {def.fieldType === "long_text" ? (
                          <textarea
                            rows={2}
                            value={typeof val === "string" ? val : ""}
                            onChange={(e) => setField(e.target.value)}
                            className={adminTheme.input}
                          />
                        ) : def.fieldType === "boolean" ? (
                          <label className="flex cursor-pointer items-center gap-2 text-[13px]">
                            <input
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={(e) => setField(e.target.checked)}
                              className="h-4 w-4 accent-[#F97316]"
                            />
                            <span>Yes</span>
                          </label>
                        ) : def.fieldType === "single_select" ? (
                          <select
                            value={typeof val === "string" ? val : ""}
                            onChange={(e) => setField(e.target.value || null)}
                            className={adminTheme.input}
                          >
                            <option value="">Select...</option>
                            {def.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : def.fieldType === "multi_select" ? (
                          <div className="flex flex-wrap gap-2">
                            {def.options.map((opt) => {
                              const arr = Array.isArray(val) ? val : [];
                              const checked = arr.includes(opt);
                              return (
                                <label
                                  key={opt}
                                  className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[12px] dark:border-[#1E293B] dark:bg-[#0F172A]"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      const next = e.target.checked
                                        ? [...arr, opt]
                                        : arr.filter((x) => x !== opt);
                                      setField(next);
                                    }}
                                    className="accent-[#F97316]"
                                  />
                                  <span>{opt}</span>
                                </label>
                              );
                            })}
                          </div>
                        ) : (
                          <input
                            type={
                              def.fieldType === "integer" || def.fieldType === "decimal"
                                ? "number"
                                : def.fieldType === "date"
                                  ? "date"
                                  : def.fieldType === "url"
                                    ? "url"
                                    : "text"
                            }
                            step={def.fieldType === "decimal" ? "any" : def.fieldType === "integer" ? "1" : undefined}
                            value={val !== null && val !== undefined ? String(val) : ""}
                            onChange={(e) => setField(e.target.value === "" ? null : e.target.value)}
                            className={adminTheme.input}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {/* 6. Product Status & Flags */}
            <section className="space-y-3">
              <h3 className={adminTheme.groupHeading}>{copy.statusSection}</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={`${adminTheme.subSurface} flex cursor-pointer items-center gap-2 px-3 py-2.5 text-[13px]`}>
                  <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="accent-[#F97316]" />
                  <span>{copy.isActiveLabel}</span>
                </label>
                <label className={`${adminTheme.subSurface} flex cursor-pointer items-center gap-2 px-3 py-2.5 text-[13px]`}>
                  <input type="checkbox" checked={isNewArrival} onChange={(e) => setIsNewArrival(e.target.checked)} className="accent-[#F97316]" />
                  <span>{copy.isNewArrival}</span>
                </label>
                <label className={`${adminTheme.subSurface} flex cursor-pointer items-center gap-2 px-3 py-2.5 text-[13px]`}>
                  <input type="checkbox" checked={isBestSeller} onChange={(e) => setIsBestSeller(e.target.checked)} className="accent-[#F97316]" />
                  <span>{copy.isBestSeller}</span>
                </label>
                <label className={`${adminTheme.subSurface} flex cursor-pointer items-center gap-2 px-3 py-2.5 text-[13px]`}>
                  <input type="checkbox" checked={isTrending} onChange={(e) => setIsTrending(e.target.checked)} className="accent-[#F97316]" />
                  <span>{copy.isTrending}</span>
                </label>
              </div>
            </section>

            <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className={adminTheme.secondaryButton}
              >
                {copy.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting || uploadPct !== null}
                className={adminTheme.primaryButton}
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span>{submitting ? copy.saving : isEditing ? "Save Changes" : "Create Product"}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <CategoryFormModal
        open={categoryModalOpen}
        lang={lang}
        editingCategory={null}
        initialTitle={newCategoryInitialTitle}
        storageUsage={storageUsage}
        onClose={() => setCategoryModalOpen(false)}
        onSaved={async (_msg, createdCategory) => {
          await onCategoriesRefresh();
          if (createdCategory?.id) {
            setCategoryId(createdCategory.id);
            setInlineCategoryNotice(`Category "${createdCategory.title}" created and selected.`);
          }
          setCategoryModalOpen(false);
        }}
      />
      <MediaPickerModal
        open={mediaPickerOpen}
        lang={lang}
        uploadFolder="products"
        ownerId={editingProduct?.id}
        colorId={activeImageColorId === "__default__" ? undefined : activeImageColorId}
        multiple
        onSelect={(picked) => {
          const activeColor =
            activeImageColorId === "__default__"
              ? null
              : colors.find((c) => c.id === activeImageColorId) ?? null;
          setImages((prev) => {
            const next = [...prev];
            for (const p of picked) {
              const hasPrimaryInScope = next.some((img) =>
                activeColor ? img.colorId === activeColor.id && img.isPrimary : !img.colorId && img.isPrimary
              );
              next.push({
                r2Key: p.r2Key,
                url: p.url,
                altText: activeColor
                  ? `${name.trim() || "Product"} - ${activeColor.name}`
                  : name.trim() || p.displayName || "Product image",
                colorId: activeColor?.id ?? null,
                colorName: activeColor?.name ?? null,
                isPrimary: !hasPrimaryInScope,
              });
            }
            return next;
          });
        }}
        onClose={() => setMediaPickerOpen(false)}
      />
    </>
  );
}
