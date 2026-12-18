"use client";

import React from "react";
import { Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: "left" | "right";
  className?: string;
  render: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  title,
  subtitle,
  headerActions,
  columns,
  rows,
  rowKey,
  emptyTitle = "No records available",
  emptyDescription = "Data stored in D1 will populate here automatically.",
  footer,
}: {
  title?: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  columns: Array<DataTableColumn<T>>;
  rows: T[];
  rowKey: (row: T) => string;
  emptyTitle?: string;
  emptyDescription?: string;
  footer?: React.ReactNode;
}) {
  return (
    <section
      data-component-id="table-standard"
      data-component-type="table"
      data-component-variant="standard"
      className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white dark:border-[#1E3557] dark:bg-[#102544]"
    >
      {title || subtitle || headerActions ? (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] p-4 dark:border-[#1E3557] sm:px-5">
          <div>
            {title ? (
              <h2 className="text-[16px] font-semibold leading-6 tracking-[-0.1px] text-[#102544] dark:text-[#F8FAFC]">
                {title}
              </h2>
            ) : null}
            {subtitle ? (
              <p className="mt-0.5 text-[13px] leading-[18px] text-[#64748B] dark:text-[#94A3B8]">
                {subtitle}
              </p>
            ) : null}
          </div>
          {headerActions ? <div className="flex flex-wrap items-center gap-2">{headerActions}</div> : null}
        </header>
      ) : null}

      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#F1F5F9] text-[#64748B] dark:bg-[#1E3557] dark:text-[#94A3B8]">
            <Inbox className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="text-[14px] font-medium text-[#102544] dark:text-[#F8FAFC]">{emptyTitle}</p>
          <p className="mt-1 max-w-md text-[13px] text-[#64748B] dark:text-[#94A3B8]">
            {emptyDescription}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-[#E2E8F0] bg-[#F1F5F9] dark:border-[#1E3557] dark:bg-[#1E3557]">
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={cn(
                      "px-4 py-3 text-[12px] font-semibold tracking-[0.1px] text-[#102544] dark:text-[#F8FAFC]",
                      col.align === "right" && "text-right",
                      col.className
                    )}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3557]">
              {rows.map((row) => (
                <tr
                  key={rowKey(row)}
                  className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#0B1220]/60"
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        "px-4 py-3 text-[14px] text-[#102544] dark:text-[#F8FAFC]",
                        col.align === "right" && "text-right",
                        col.className
                      )}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {footer ? (
        <footer className="border-t border-[#E2E8F0] px-4 py-3 dark:border-[#1E3557]">
          {footer}
        </footer>
      ) : null}
    </section>
  );
}
