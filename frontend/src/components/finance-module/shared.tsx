"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import { financeModuleTranslations } from "@/translations/finance-module";

export function useFinanceModuleLang() {
  const { language } = useLanguage();
  const lang = language === "am" ? "am" : "en";
  return { lang, t: financeModuleTranslations[lang] };
}

export function fmtCurrency(amount: number | null | undefined, lang: string = "en"): string {
  const n = Number(amount ?? 0);
  return new Intl.NumberFormat(lang === "am" ? "am-ET" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n) + " ETB";
}

export function fmtDate(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString();
}

const STATUS_STYLES: Record<string, string> = {
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800",
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800",
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800",
  SUBMITTED: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800",
  PARTIAL: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800",
  DRAFT: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:border-slate-600",
  UNPAID: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800",
  OVERDUE: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800",
  CANCELLED: "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-700 dark:text-slate-400 dark:border-slate-600",
  ORDERED: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-900/30 dark:text-sky-300 dark:border-sky-800",
  DISCREPANCIES_FOUND: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800",
  COMPLETED: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800",
};

export function StatusBadge({ status }: { status?: string | null }) {
  const normalized = (status || "PENDING").toUpperCase();
  const styles = STATUS_STYLES[normalized] || STATUS_STYLES.PENDING;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${styles}`}>
      <span className="h-1 w-1 rounded-full bg-current" />
      {normalized.replace(/_/g, " ")}
    </span>
  );
}

export function Card({ title, children, action }: { title?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(27,42,74,0.05),0_8px_24px_-12px_rgba(27,42,74,0.15)] dark:border-slate-700/80 dark:bg-slate-800/90">
      {(title || action) && (
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-700/70">
          {title && <h3 className="text-sm font-bold tracking-tight text-[#1B2A4A] dark:text-slate-100">{title}</h3>}
          {action}
        </div>
      )}
      <div className="p-6">{children}</div>
    </section>
  );
}

export function StatCard({ label, value, hint, tone = "default" }: { label: string; value: string; hint?: string; tone?: "default" | "good" | "warn" | "bad" }) {
  const tones = {
    default: "text-[#1B2A4A] dark:text-white",
    good: "text-[#0F5257] dark:text-teal-300",
    warn: "text-amber-600 dark:text-amber-400",
    bad: "text-[#D96B43] dark:text-orange-300",
  };
  return (
    <div className="group relative overflow-hidden rounded-[1.25rem] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(27,42,74,0.05)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-12px_rgba(27,42,74,0.25)] dark:border-slate-700/80 dark:bg-slate-800/90">
      <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-gradient-to-br from-[#F4B942]/20 to-transparent blur-2xl transition-opacity opacity-0 group-hover:opacity-100" />
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">{label}</p>
      <p className={`mt-2 text-2xl font-extrabold tracking-tight ${tones[tone]}`}>{value}</p>
      {hint && <p className="mt-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">{hint}</p>}
    </div>
  );
}

export const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 shadow-[inset_0_1px_2px_rgba(27,42,74,0.04)] transition focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#0F5257]/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";

export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D96B43] to-[#C05A2E] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_4px_14px_-4px_rgba(217,107,67,0.5)] transition hover:brightness-110 hover:shadow-[0_6px_18px_-4px_rgba(217,107,67,0.55)] disabled:opacity-50";

export const btnAccent =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D96B43] to-[#C05A2E] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_4px_14px_-4px_rgba(217,107,67,0.55)] transition hover:brightness-110 disabled:opacity-50";

export const btnSecondary =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700";

export const btnDanger =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700";

export const btnSuccess =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700";

// Brand palette helpers reused across finance UI
export const BRAND = {
  navy: "#1B2A4A",
  teal: "#0F5257",
  orange: "#D96B43",
  gold: "#F4B942",
} as const;

export const cardCls =
  "overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(27,42,74,0.05),0_8px_24px_-12px_rgba(27,42,74,0.15)] dark:border-slate-700/80 dark:bg-slate-800/90";

export const tableHeadCls = "bg-slate-50/90 dark:bg-slate-800/60";

export const thCls =
  "whitespace-nowrap px-5 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500";

export const tdCls = "px-5 py-4 text-sm text-slate-600 dark:text-slate-300";

export function FinancePageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="relative overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(27,42,74,0.05),0_8px_24px_-12px_rgba(27,42,74,0.15)] sm:p-8 dark:border-slate-700/80 dark:bg-slate-800/90">
      <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[#F4B942]/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-16 left-1/3 h-44 w-44 rounded-full bg-[#D96B43]/15 blur-3xl" />
      <div className="relative">
        <h1 className="text-2xl font-extrabold tracking-tight text-[#1B2A4A] dark:text-white sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm font-medium text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
    </div>
  );
}
