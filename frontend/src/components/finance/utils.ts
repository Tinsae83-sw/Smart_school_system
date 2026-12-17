import type { FinancePageTranslations, FinanceTransaction } from "./types";

export const FINANCE_CATEGORIES = ["SALARIES", "MATERIALS", "INFRASTRUCTURE", "MAINTENANCE", "EXTRACURRICULAR", "EQUIPMENT"];
export const FINANCE_INCOME_SOURCES = ["GOVERNMENT_GRANT", "SCHOOL_FEES", "DONATION", "PTSA_CONTRIBUTION", "OTHER"];
export const FINANCE_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];
export const FINANCE_REQUEST_CATEGORIES = ["EQUIPMENT", "MATERIALS", "SUPPLIES", "SERVICES"];
export const FINANCE_STATUSES = ["PENDING", "APPROVED", "REJECTED", "ORDERED", "RECEIVED"];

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
