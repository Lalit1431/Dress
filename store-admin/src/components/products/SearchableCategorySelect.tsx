"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, FolderPlus, Plus, Search } from "lucide-react";
import type { DashboardLang } from "@/components/dashboard/types";
import type { AdminCategoryItem } from "./types";

interface SearchableCategorySelectProps {
  lang: DashboardLang;
  categories: AdminCategoryItem[];
  value: string;
  canCreateCategory: boolean;
  onChange: (categoryId: string) => void;
  onCreateNewClick: (initialSearchText: string) => void;
}

export function SearchableCategorySelect({
  lang,
  categories,
  value,
  canCreateCategory,
  onChange,
  onCreateNewClick,
}: SearchableCategorySelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(
    () => categories.find((c) => c.id === value) ?? null,
    [categories, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q)
    );
  }, [categories, query]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-left text-[13px] leading-[18px] text-[#0F172A] transition-colors focus:border-[#F97316] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
      >
        <span className={selected ? "truncate font-medium" : "truncate text-[#64748B] dark:text-[#94A3B8]"}>
          {selected
            ? `${selected.title}${!selected.isActive ? " (Hidden)" : ""}`
            : lang === "mr"
              ? "श्रेणी निवडा..."
              : "Select category..."}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#64748B] transition-transform dark:text-[#94A3B8] ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-[10px] border border-[#E2E8F0] bg-[#FFFFFF] shadow-xl dark:border-[#1E293B] dark:bg-[#0F172A]"
        >
          {/* Search Input */}
          <div className="border-b border-[#E2E8F0] p-2 dark:border-[#1E293B]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  lang === "mr" ? "श्रेणी शोधा..." : "Search categories..."
                }
                className="w-full rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pl-8 pr-2.5 text-[12px] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#F97316] focus:outline-none dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
              />
            </div>
          </div>

          {/* Options */}
          <div className="max-h-52 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-3 py-5 text-center">
                <FolderPlus className="h-6 w-6 text-[#94A3B8]" />
                <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                  {categories.length === 0
                    ? lang === "mr"
                      ? "अद्याप कोणतीही श्रेणी नाही."
                      : "No categories created yet."
                    : lang === "mr"
                      ? `"${query.trim()}" सापडली नाही.`
                      : `No category matches "${query.trim()}".`}
                </p>
                {canCreateCategory ? (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onCreateNewClick(query.trim());
                      setQuery("");
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] bg-[#F97316] px-3 py-1.5 text-[12px] font-semibold text-[#0F172A] transition hover:bg-[#EA580C] hover:text-[#FFFFFF]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>
                      {query.trim()
                        ? `${lang === "mr" ? "तयार करा" : "Create"} "${query.trim()}"`
                        : lang === "mr"
                          ? "नवीन श्रेणी तयार करा"
                          : "Create New Category"}
                    </span>
                  </button>
                ) : null}
              </div>
            ) : (
              filtered.map((cat) => {
                const isSelected = cat.id === value;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(cat.id);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-[6px] px-3 py-2 text-left text-[13px] transition-colors ${
                      isSelected
                        ? "bg-[#FFEDD5] font-semibold text-[#0F172A] dark:bg-[#F97316]/20 dark:text-[#F8FAFC]"
                        : "text-[#0F172A] hover:bg-[#F1F5F9] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
                    }`}
                  >
                    <span className="truncate">
                      {cat.title}
                      {!cat.isActive ? (
                        <span className="ml-1.5 text-[11px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                          (Hidden)
                        </span>
                      ) : null}
                    </span>
                    {isSelected ? (
                      <Check className="h-4 w-4 shrink-0 text-[#F97316]" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })
            )}
          </div>

          {/* Bottom Create New Category Action */}
          {canCreateCategory ? (
            <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] p-1.5 dark:border-[#1E293B] dark:bg-[#0B1120]">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onCreateNewClick(query.trim());
                  setQuery("");
                }}
                className="flex w-full cursor-pointer items-center gap-2 rounded-[6px] px-3 py-2 text-left text-[12px] font-semibold text-[#EA580C] transition hover:bg-[#FFEDD5]/70 dark:text-[#F97316] dark:hover:bg-[#F97316]/15"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {lang === "mr" ? "नवीन श्रेणी तयार करा" : "Create New Category"}
                </span>
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
