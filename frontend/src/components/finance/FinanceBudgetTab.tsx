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
    <div className="space-y-4 p-4 sm:p-6">
      {budgets.map((budget) => {
        const spent = Number(budget.spent_amount || 0);
        const amount = Number(budget.total_amount || 0);
        const utilizationPercent = amount > 0 ? (spent / amount) * 100 : 0;
        const progressWidth = Math.min(100, Math.max(0, utilizationPercent));
        const healthColor =
          utilizationPercent < 70 ? "bg-orange-600" : utilizationPercent < 90 ? "bg-amber-500" : "bg-rose-500";

        return (
          <article
            key={budget.budget_id}
            className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-orange-200 hover:shadow-sm sm:p-6"
          >
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{budget.budget_name}</h3>
                <p className="mt-1 text-sm text-slate-500">{budget.academic_year}</p>
              </div>
              <span
                className={`inline-flex w-fit items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${getFinanceStatusColor(
                  budget.status
                )}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {translateFinanceValue(budget.status, t)}
              </span>
            </div>

            <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <p className="text-xs font-medium text-slate-500">{t.totalBudget}</p>
                <p className="mt-1 text-lg font-semibold text-slate-900">
                  {formatFinanceCurrency(amount, language)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">{t.spent}</p>
                <p className="mt-1 text-lg font-semibold text-slate-900">
                  {formatFinanceCurrency(spent, language)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">{t.remaining}</p>
                <p className="mt-1 text-lg font-semibold text-orange-800">
                  {formatFinanceCurrency(Number(budget.remaining_amount || 0), language)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">{t.utilization}</p>
                <p className="mt-1 text-lg font-semibold text-slate-900">{utilizationPercent.toFixed(1)}%</p>
              </div>
            </div>

            <div
              className="h-2 overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-valuenow={Math.round(progressWidth)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${budget.budget_name} ${t.utilization}`}
            >
              <div
                className={`h-full rounded-full transition-all duration-500 ${healthColor}`}
                style={{ width: `${progressWidth}%` }}
              />
            </div>
          </article>
        );
      })}
      {budgets.length === 0 && (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-14 text-center">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-orange-700 shadow-sm">
            <CircleDollarSign className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="text-sm font-medium text-slate-700">{t.noBudgets}</p>
        </div>
      )}
    </div>
  );
}
