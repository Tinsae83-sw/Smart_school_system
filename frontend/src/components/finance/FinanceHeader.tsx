"use client";

import { ArrowUpRight, CalendarDays, CircleDollarSign, FilePlus2, Gauge, Plus, Wallet } from "lucide-react";
import { useFinanceTranslations } from "./useFinanceTranslations";
import { formatFinanceCurrency } from "./utils";

type Props = {
  pendingRequests: number;
  netBalance: number;
  budgetUtilization: number;
  onReviewRequests: () => void;
  onAddExpenditure: () => void;
  onAddIncome: () => void;
  readOnly?: boolean;
};

export function FinanceHeader({ pendingRequests, netBalance, budgetUtilization, onReviewRequests, onAddExpenditure, onAddIncome, readOnly = false }: Props) {
  const { language, t, schoolName } = useFinanceTranslations();
  const currentDate = new Intl.DateTimeFormat(language === "am" ? "am-ET" : "en-ET", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date());

  const chips = [
    { icon: CalendarDays, label: currentDate },
    { icon: Wallet, label: `${formatFinanceCurrency(netBalance, language)} ${t.netBalance}` },
    { icon: Gauge, label: `${Math.round(budgetUtilization)}% ${t.utilization}` },
    { icon: CircleDollarSign, label: `${pendingRequests} ${t.pendingRequests}` },
  ];

  return (
    <section className="relative overflow-hidden rounded-[2rem] border border-slate-200/80 bg-white p-6 text-slate-900 shadow-[0_1px_2px_rgba(27,42,74,0.05),0_8px_24px_-12px_rgba(27,42,74,0.15)] dark:border-slate-700/80 dark:bg-slate-800/90 dark:text-slate-100 sm:p-9">
      {/* Decorative glows */}
      <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-[#F4B942]/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 left-1/4 h-72 w-72 rounded-full bg-[#D96B43]/15 blur-3xl" />

      <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#F4B942]/40 bg-[#F4B942]/15 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.22em] text-[#8a6d1d] backdrop-blur dark:text-yellow-300">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#F4B942]" />
            {t.workspace}
          </div>
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-[#1B2A4A] dark:text-white sm:text-5xl">{schoolName}</h1>
          <p className="mt-2 text-sm font-medium text-slate-500 dark:text-slate-400 sm:text-base">
            {t.title} · {t.subtitle}
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            {chips.map((chip) => (
              <span
                key={chip.label}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <chip.icon className="h-3.5 w-3.5 text-[#D96B43]" aria-hidden="true" />
                {chip.label}
              </span>
            ))}
          </div>
        </div>

        {!readOnly && (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onReviewRequests}
              className="inline-flex items-center gap-2 rounded-xl border border-[#D96B43]/30 bg-[#D96B43]/10 px-5 py-3 text-sm font-bold text-[#D96B43] transition hover:bg-[#D96B43] hover:text-white dark:border-orange-700 dark:bg-orange-900/30 dark:text-orange-300 dark:hover:bg-orange-600 dark:hover:text-white"
            >
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              {t.reviewPurchaseRequests}
              <span className="rounded-full bg-[#F4B942] px-2 py-0.5 text-xs font-extrabold text-[#1B2A4A]">{pendingRequests}</span>
            </button>
            <button
              onClick={onAddExpenditure}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#D96B43] to-[#C05A2E] px-5 py-3 text-sm font-bold text-white shadow-[0_10px_25px_-8px_rgba(217,107,67,0.7)] transition hover:brightness-110"
            >
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              {t.addExpenditure}
            </button>
            <button
              onClick={onAddIncome}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#D96B43] to-[#C05A2E] px-5 py-3 text-sm font-bold text-white shadow-[0_10px_25px_-8px_rgba(217,107,67,0.7)] transition hover:brightness-110"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t.addIncome}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
