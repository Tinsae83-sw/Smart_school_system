"use client";

import { ArrowUpRight, PiggyBank, Wallet } from "lucide-react";
import { formatFinanceCurrency } from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";

type Props = {
  totalBudget: number;
  totalSpent: number;
  totalRemaining: number;
  activeBudgets: number;
  budgetUtilization: number;
};

export function FinanceBudgetOverview({
  totalBudget,
  totalSpent,
  totalRemaining,
  activeBudgets,
  budgetUtilization,
}: Props) {
  const { language, t } = useFinanceTranslations();

  const items = [
    { label: t.totalBudget, value: formatFinanceCurrency(totalBudget, language), icon: Wallet, accent: "bg-orange-50 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400" },
    { label: t.spent, value: formatFinanceCurrency(totalSpent, language), icon: ArrowUpRight, accent: "bg-orange-50 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400" },
    { label: t.remaining, value: formatFinanceCurrency(totalRemaining, language), icon: PiggyBank, accent: "bg-orange-50 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400" },
  ];

  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-800">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.budgetOverview}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {activeBudgets} {t.active.toLowerCase()} {t.budgetHealth.toLowerCase()}
          </p>
        </div>
        <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-800 dark:bg-orange-900/30 dark:text-orange-200">
          {activeBudgets} {t.active.toLowerCase()}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {items.map((item) => (
          <div key={item.label} className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/60">
            <div className="flex items-center gap-2">
              <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${item.accent}`}>
                <item.icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{item.label}</p>
            </div>
            <p className="mt-2 text-lg font-bold text-slate-900 dark:text-white">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-6">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-600 dark:text-slate-300">{t.utilization}</span>
          <span className="font-bold text-slate-900 dark:text-white">{budgetUtilization.toFixed(1)}%</span>
        </div>
        <div
          className="h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700"
          role="progressbar"
          aria-valuenow={Math.min(100, Math.round(budgetUtilization))}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={t.utilization}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-orange-500 to-orange-500 transition-all duration-700"
            style={{ width: `${Math.min(100, Math.max(0, budgetUtilization))}%` }}
          />
        </div>
      </div>
    </article>
  );
}
