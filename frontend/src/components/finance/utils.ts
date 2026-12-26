import type { FinancePageTranslations, FinanceTransaction } from "./types";

export const FINANCE_CATEGORIES = ["SALARIES", "MATERIALS", "INFRASTRUCTURE", "MAINTENANCE", "EXTRACURRICULAR", "EQUIPMENT"];
export const FINANCE_INCOME_SOURCES = ["GOVERNMENT_GRANT", "SCHOOL_FEES", "DONATION", "PTSA_CONTRIBUTION", "OTHER"];
export const FINANCE_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];
export const FINANCE_REQUEST_CATEGORIES = ["EQUIPMENT", "MATERIALS", "SUPPLIES", "SERVICES"];
export const FINANCE_STATUSES = ["PENDING", "APPROVED", "REJECTED", "ORDERED", "RECEIVED"];

// Shared premium surface styles for finance tables/cards
export const financeSurfaceCls =
  "overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(27,42,74,0.05),0_8px_24px_-12px_rgba(27,42,74,0.15)] dark:border-slate-700/80 dark:bg-slate-800/90";

export const financeThCls =
  "whitespace-nowrap px-5 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500";

export const financeTdCls = "px-5 py-4 text-sm text-slate-600 dark:text-slate-300";

export const financeBtnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D96B43] to-[#C05A2E] px-4 py-2.5 text-sm font-bold text-white shadow-[0_6px_16px_-6px_rgba(217,107,67,0.6)] transition hover:brightness-110";

export function formatFinanceCurrency(amount: number, language: string) {
  return new Intl.NumberFormat(language === "am" ? "am-ET" : "en-ET", {
    style: "currency",
    currency: "ETB",
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);
}

export function translateFinanceValue(value: string | null | undefined, t: FinancePageTranslations) {
  if (typeof value !== "string" || value.length === 0) return "-";

  const labels: Record<string, string> = {
    ACTIVE: t.active,
    PENDING: t.pending,
    APPROVED: t.approved,
    REJECTED: t.rejected,
    ORDERED: t.ordered,
    RECEIVED: t.received,
    CLOSED: t.closed,
    SALARIES: t.salaries,
    MATERIALS: t.materials,
    INFRASTRUCTURE: t.infrastructure,
    MAINTENANCE: t.maintenance,
    EXTRACURRICULAR: t.extracurricular,
    EQUIPMENT: t.equipment,
    GOVERNMENT_GRANT: t.governmentGrant,
    SCHOOL_FEES: t.schoolFees,
    DONATION: t.donation,
    PTSA_CONTRIBUTION: t.ptsaContribution,
    OTHER: t.other,
    LOW: t.low,
    MEDIUM: t.medium,
    HIGH: t.high,
    URGENT: t.urgent,
    SUPPLIES: t.supplies,
    SERVICES: t.services,
  };
  return labels[value] ?? value.replace(/_/g, " ");
}

export function getFinanceStatusColor(status: string) {
  switch (status) {
    case "ACTIVE":
    case "APPROVED":
    case "RECEIVED":
      return "bg-orange-50 text-orange-700";
    case "PENDING":
      return "bg-amber-50 text-amber-700";
    case "REJECTED":
      return "bg-rose-50 text-rose-700";
    case "ORDERED":
      return "bg-orange-50 text-orange-700";
    case "CLOSED":
      return "bg-gray-50 text-gray-700";
    default:
      return "bg-gray-50 text-gray-700";
  }
}

export function getFinancePriorityColor(priority: string) {
  switch (priority) {
    case "LOW":
      return "bg-slate-100 text-slate-700";
    case "MEDIUM":
      return "bg-amber-50 text-amber-700";
    case "HIGH":
      return "bg-orange-50 text-orange-700";
    case "URGENT":
      return "bg-rose-50 text-rose-700";
    default:
      return "bg-gray-50 text-gray-700";
  }
}

export function downloadFinanceReport(transactions: FinanceTransaction[], t: FinancePageTranslations) {
  const rows = [
    [t.date, t.transactionType, t.category, t.description, t.amount],
    ...transactions.map((transaction) => [
      transaction.date,
      transaction.direction === "income" ? t.income : t.expenditures,
      transaction.title,
      transaction.description,
      String(transaction.amount),
    ]),
  ];
  const csv = rows
    .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "finance-report.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
