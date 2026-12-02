"use client";

import { ArrowDownLeft, ArrowUpRight, PiggyBank, Wallet } from "lucide-react";
import { formatFinanceCurrency } from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";

type Props = {
  totalBudget: number;
  totalSpent: number;
  totalRemaining: number;
  totalIncome: number;
};

export function FinanceStats({ totalBudget, totalSpent, totalRemaining, totalIncome }: Props) {
  const { language, t } = useFinanceTranslations();

  const stats = [
    {
      label: t.totalBudget,
      value: formatFinanceCurrency(totalBudget, language),
      icon: Wallet,
      accent: "bg-sky-50 text-sky-600 dark:bg-sky-900/30 dark:text-sky-400",
      detail: t.budgetOverview,
    },
    {
      label: t.spent,
      value: formatFinanceCurrency(totalSpent, language),
      icon: ArrowUpRight,
      accent: "bg-orange-50 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400",
      detail: t.expenditureLog,
    },
    {
      label: t.remaining,
      value: formatFinanceCurrency(totalRemaining, language),
      icon: PiggyBank,
      accent: "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400",
      detail: t.utilization,
    },
    {
      label: t.income,
      value: formatFinanceCurrency(totalIncome, language),
      icon: ArrowDownLeft,
      accent: "bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400",
      detail: t.incomeTransactions,
    },
  ];

  return (
    <section aria-label="Financial summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {stats.map((stat) => (
        <article
          key={stat.label}
          className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-xl dark:border-slate-700 dark:bg-slate-800"
        >
          <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-slate-100/70 blur-2xl transition group-hover:bg-slate-200/70 dark:bg-slate-700/40 dark:group-hover:bg-slate-700/60" />
          <div className="relative mb-4 flex items-center justify-between gap-3">
            <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${stat.accent}`}>
              <stat.icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{stat.label}</span>
          </div>
          <div className="relative">
            <p className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">{stat.value}</p>
          </div>
          <p className="relative mt-1 text-xs text-slate-500 dark:text-slate-400">{stat.detail}</p>
        </article>
      ))}
    </section>
  );
}
