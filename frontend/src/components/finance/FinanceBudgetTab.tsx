"use client";

import { CircleDollarSign } from "lucide-react";
import type { Budget } from "./types";
import { formatFinanceCurrency, getFinanceStatusColor, translateFinanceValue } from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";

type Props = {
  budgets: Budget[];
};

export function FinanceBudgetTab({ budgets }: Props) {
  const { language, t } = useFinanceTranslations();

  return (
    <div className="space-y-5">
      {budgets.map((budget) => {
        const spent = Number(budget.spent_amount || 0);
        const amount = Number(budget.total_amount || 0);
        const utilizationPercent = amount > 0 ? (spent / amount) * 100 : 0;
        const progressWidth = Math.min(100, Math.max(0, utilizationPercent));
        const healthColor =
          utilizationPercent < 70 ? "from-[#0F5257] to-[#0F5257]" : utilizationPercent < 90 ? "from-[#F4B942] to-[#D9A02F]" : "from-[#D96B43] to-[#B8432A]";

        return (
          <article
            key={budget.budget_id}
            className="relative overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(27,42,74,0.05),0_8px_24px_-12px_rgba(27,42,74,0.15)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-16px_rgba(27,42,74,0.3)] dark:border-slate-700/80 dark:bg-slate-800/90 sm:p-7"
          >
            <div className="pointer-events-none absolute -right-14 -top-14 h-40 w-40 rounded-full bg-[#F4B942]/15 blur-3xl" />
            <div className="relative mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h3 className="text-lg font-extrabold tracking-tight text-[#1B2A4A] dark:text-white">{budget.budget_name}</h3>
                <p className="mt-1 text-sm font-medium text-slate-500 dark:text-slate-400">{budget.academic_year}</p>
              </div>
              <span
                className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold ${getFinanceStatusColor(
                  budget.status
                )}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {translateFinanceValue(budget.status, t)}
              </span>
            </div>

            <div className="relative mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: t.totalBudget, value: formatFinanceCurrency(amount, language), cls: "text-[#1B2A4A] dark:text-white" },
                { label: t.spent, value: formatFinanceCurrency(spent, language), cls: "text-[#D96B43] dark:text-orange-300" },
                { label: t.remaining, value: formatFinanceCurrency(Number(budget.remaining_amount || 0), language), cls: "text-[#0F5257] dark:text-teal-300" },
                { label: t.utilization, value: `${utilizationPercent.toFixed(1)}%`, cls: "text-[#1B2A4A] dark:text-white" },
              ].map((item) => (
                <div key={item.label} className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/50">
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">{item.label}</p>
                  <p className={`mt-1.5 text-lg font-extrabold tracking-tight ${item.cls}`}>{item.value}</p>
                </div>
              ))}
            </div>

            <div className="relative">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">{t.utilization}</span>
                <span className="font-extrabold text-[#1B2A4A] dark:text-slate-200">{utilizationPercent.toFixed(1)}%</span>
              </div>
              <div
                className="h-3 overflow-hidden rounded-full bg-slate-100 shadow-inner dark:bg-slate-700"
                role="progressbar"
                aria-valuenow={Math.round(progressWidth)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${budget.budget_name} ${t.utilization}`}
              >
                <div
                  className={`h-full rounded-full bg-gradient-to-r transition-all duration-700 ${healthColor}`}
                  style={{ width: `${progressWidth}%` }}
                />
              </div>
            </div>
          </article>
        );
      })}
      {budgets.length === 0 && (
        <div className="flex flex-col items-center rounded-[1.75rem] border border-dashed border-slate-300 bg-slate-50/70 px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-800/50">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1B2A4A] to-[#0F5257] text-[#F4B942] shadow-lg">
            <CircleDollarSign className="h-7 w-7" aria-hidden="true" />
          </span>
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{t.noBudgets}</p>
        </div>
      )}
    </div>
  );
}
