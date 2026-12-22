/**
 * Centralized Store Admin UI styling tokens and class recipes.
 * Derived from StoreAdminAuthScreen (WebBharari Navy #0F172A / #1E293B + Orange #F97316 / #EA580C).
 */
export const adminTheme = {
  // Surfaces & Cards
  card: "rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]",
  cardPadded:
    "rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] p-5 text-[#0F172A] sm:p-6 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]",
  subSurface:
    "rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC]",

  // Typography
  pageHeading:
    "text-[20px] font-semibold leading-[28px] tracking-[-0.25px] text-[#0F172A] dark:text-[#F8FAFC]",
  sectionHeading:
    "text-[16px] font-semibold leading-[24px] tracking-[-0.1px] text-[#0F172A] dark:text-[#F8FAFC]",
  groupHeading:
    "border-b border-[#E2E8F0] pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]",
  label: "mb-1.5 block text-[12px] font-medium leading-[16px] tracking-[0.1px] text-[#0F172A] dark:text-[#E2E8F0]",
  mutedText: "text-[13px] leading-[18px] text-[#64748B] dark:text-[#94A3B8]",
  monoText: "font-[family-name:var(--font-admin-mono)] text-[12px]",

  // Inputs & Controls
  input:
    "w-full rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-[13px] leading-[18px] text-[#0F172A] placeholder:text-[#64748B] transition-colors focus:border-[#F97316] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]",
  select:
    "w-full rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-[13px] leading-[18px] text-[#0F172A] transition-colors focus:border-[#F97316] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC]",
  dropzone:
    "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[10px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-5 text-center transition-colors hover:border-[#F97316] dark:border-[#334155] dark:bg-[#0B1120] dark:hover:border-[#F97316]",

  // Buttons (Auth Navy+Orange Primary, Orange Accent, Clean Secondary, Danger)
  primaryButton:
    "inline-flex cursor-pointer items-center justify-center gap-2 rounded-[8px] border-b-2 border-[#F97316] bg-[#0F172A] px-4 py-2.5 text-[13px] font-medium leading-[18px] text-[#FFFFFF] transition-colors duration-150 hover:bg-[#1E293B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#1E293B] dark:hover:bg-[#334155]",
  accentButton:
    "inline-flex cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#F97316] px-4 py-2.5 text-[13px] font-semibold leading-[18px] text-[#0F172A] transition-colors duration-150 hover:bg-[#EA580C] hover:text-[#FFFFFF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] disabled:cursor-not-allowed disabled:opacity-50",
  secondaryButton:
    "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2 text-[13px] font-medium leading-[18px] text-[#0F172A] transition-colors duration-150 hover:bg-[#F1F5F9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]",
  compactButton:
    "inline-flex cursor-pointer items-center justify-center gap-1 rounded-[6px] border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1 text-[12px] font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]",
  dangerCompactButton:
    "inline-flex cursor-pointer items-center justify-center gap-1 rounded-[6px] border border-[#DC2626]/25 bg-[#FFFFFF] px-2.5 py-1 text-[12px] font-medium text-[#DC2626] transition-colors hover:bg-[#FEE2E2] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#DC2626]/40 dark:bg-[#0F172A] dark:text-[#FCA5A5] dark:hover:bg-[#7F1D1D]/40",

  // Tables
  tableWrapper:
    "overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]",
  tableHead:
    "border-b border-[#E2E8F0] bg-[#0F172A] text-[12px] font-semibold uppercase tracking-wider text-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#090D16]",
  tableRow: "text-[#0F172A] transition-colors hover:bg-[#F8FAFC] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]/40",

  // Badges
  badgeSuccess:
    "inline-flex items-center rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534] dark:bg-[#14532D]/60 dark:text-[#86EFAC]",
  badgeWarning:
    "inline-flex items-center rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E] dark:bg-[#78350F]/60 dark:text-[#FDE68A]",
  badgeDanger:
    "inline-flex items-center rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-semibold text-[#991B1B] dark:bg-[#7F1D1D]/60 dark:text-[#FCA5A5]",
  badgeAccent:
    "inline-flex items-center rounded-full bg-[#FFEDD5] px-2.5 py-0.5 text-[11px] font-semibold text-[#9A3412] dark:bg-[#F97316]/20 dark:text-[#FDBA74]",
  badgeNeutral:
    "inline-flex items-center rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569] dark:bg-[#1E293B] dark:text-[#CBD5E1]",

  // Modals
  modalBackdrop:
    "fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/65 p-4 backdrop-blur-[2px]",
  modalPanel:
    "flex max-h-[92vh] w-full flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]",
  modalHeader:
    "flex items-center justify-between border-b border-[#1E293B] bg-[#0F172A] px-6 py-4 text-[#F8FAFC]",
  modalFooter:
    "flex items-center justify-end gap-3 border-t border-[#E2E8F0] px-6 py-4 dark:border-[#1E293B]",

  // Alerts
  alertError:
    "rounded-[8px] border border-[#DC2626]/25 bg-[#FEE2E2] px-4 py-2.5 text-[13px] leading-[18px] text-[#DC2626] dark:border-[#DC2626]/40 dark:bg-[#7F1D1D]/35 dark:text-[#FCA5A5]",
  alertSuccess:
    "rounded-[8px] border border-[#16A34A]/25 bg-[#DCFCE7] px-4 py-2.5 text-[13px] leading-[18px] text-[#166534] dark:border-[#16A34A]/40 dark:bg-[#14532D]/35 dark:text-[#86EFAC]",
  alertInfo:
    "rounded-[8px] border border-[#F97316]/30 bg-[#FFEDD5] px-4 py-2.5 text-[13px] leading-[18px] text-[#0F172A] dark:border-[#F97316]/40 dark:bg-[#F97316]/15 dark:text-[#F8FAFC]",
} as const;
