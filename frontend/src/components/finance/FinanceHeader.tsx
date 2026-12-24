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

  return (
    <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-none dark:border-slate-700 dark:bg-slate-800 sm:p-8">
      <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-orange-100/60 blur-3xl dark:bg-orange-900/20" />
      <div className="pointer-events-none absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-amber-100/60 blur-3xl dark:bg-amber-900/20" />

      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">{t.workspace}</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">{schoolName}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t.title} · {t.subtitle}
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-600 dark:border-slate-600 dark:bg-slate-700/60 dark:text-slate-300">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              {currentDate}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-600 dark:border-slate-600 dark:bg-slate-700/60 dark:text-slate-300">
              <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
              {formatFinanceCurrency(netBalance, language)} {t.netBalance}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-600 dark:border-slate-600 dark:bg-slate-700/60 dark:text-slate-300">
              <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
              {Math.round(budgetUtilization)}% {t.utilization}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-600 dark:border-slate-600 dark:bg-slate-700/60 dark:text-slate-300">
              <CircleDollarSign className="h-3.5 w-3.5" aria-hidden="true" />
              {pendingRequests} {t.pendingRequests}
            </span>
          </div>
        </div>
        {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onReviewRequests}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-orange-300 hover:text-orange-700 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            {t.reviewPurchaseRequests}
            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">{pendingRequests}</span>
          </button>
          <button
            onClick={onAddExpenditure}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-none transition hover:bg-orange-600"
          >
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            {t.addExpenditure}
          </button>
          <button
            onClick={onAddIncome}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-orange-300 hover:text-orange-700 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200"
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
