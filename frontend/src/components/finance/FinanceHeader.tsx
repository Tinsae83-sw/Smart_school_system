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
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-orange-700 via-orange-600 to-orange-800 p-6 text-white shadow-md sm:p-8">
      <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-orange-400/20 blur-3xl" />

      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-100">{t.workspace}</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{schoolName}</h1>
          <p className="mt-1 text-sm text-orange-100/90">
            {t.title} · {t.subtitle}
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-medium text-white backdrop-blur">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              {currentDate}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-medium text-white backdrop-blur">
              <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
              {formatFinanceCurrency(netBalance, language)} {t.netBalance}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-medium text-white backdrop-blur">
              <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
              {Math.round(budgetUtilization)}% {t.utilization}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-medium text-white backdrop-blur">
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
            className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            {t.reviewPurchaseRequests}
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold">{pendingRequests}</span>
          </button>
          <button
            onClick={onAddExpenditure}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-orange-900/20 transition hover:bg-orange-600"
          >
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            {t.addExpenditure}
          </button>
          <button
            onClick={onAddIncome}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-orange-700 shadow-sm transition hover:bg-orange-50"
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
