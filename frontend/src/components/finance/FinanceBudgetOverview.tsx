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
    { label: t.totalBudget, value: formatFinanceCurrency(totalBudget, language), icon: Wallet, chip: "bg-[#1B2A4A]/10 text-[#1B2A4A] dark:bg-[#1B2A4A]/40 dark:text-slate-200" },
    { label: t.spent, value: formatFinanceCurrency(totalSpent, language), icon: ArrowUpRight, chip: "bg-[#D96B43]/10 text-[#D96B43] dark:bg-[#D96B43]/20 dark:text-orange-300" },
    { label: t.remaining, value: formatFinanceCurrency(totalRemaining, language), icon: PiggyBank, chip: "bg-[#0F5257]/10 text-[#0F5257] dark:bg-[#0F5257]/30 dark:text-teal-300" },
  ];

  return (
    <article className="relative overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white p-7 shadow-[0_1px_2px_rgba(27,42,74,0.05),0_8px_24px_-12px_rgba(27,42,74,0.15)] dark:border-slate-700/80 dark:bg-slate-800/90">
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#F4B942]/15 blur-3xl" />
      <div className="relative mb-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-[#1B2A4A] dark:text-white">{t.budgetOverview}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {activeBudgets} {t.active.toLowerCase()} {t.budgetHealth.toLowerCase()}
          </p>
        </div>
        <span className="rounded-full border border-[#0F5257]/20 bg-[#0F5257]/10 px-3.5 py-1.5 text-xs font-bold text-[#0F5257] dark:border-teal-700 dark:bg-teal-900/30 dark:text-teal-300">
          {activeBudgets} {t.active.toLowerCase()}
        </span>
      </div>

      <div className="relative grid gap-3 sm:grid-cols-3">
        {items.map((item) => (
          <div key={item.label} className="rounded-2xl border border-slate-100 bg-gradient-to-br from-slate-50/80 to-white p-4 dark:border-slate-700 dark:from-slate-900/60 dark:to-slate-800/40">
            <div className="flex items-center gap-2.5">
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.chip}`}>
                <item.icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{item.label}</p>
            </div>
            <p className="mt-2.5 text-lg font-extrabold tracking-tight text-[#1B2A4A] dark:text-white">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="relative mt-7">
        <div className="mb-2.5 flex items-center justify-between text-xs">
          <span className="font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">{t.utilization}</span>
          <span className="rounded-full bg-[#1B2A4A] px-2.5 py-0.5 font-extrabold text-white dark:bg-slate-700">{budgetUtilization.toFixed(1)}%</span>
        </div>
        <div
          className="h-3.5 overflow-hidden rounded-full bg-slate-100 shadow-inner dark:bg-slate-700"
          role="progressbar"
          aria-valuenow={Math.min(100, Math.round(budgetUtilization))}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={t.utilization}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#0F5257] via-[#0F5257] to-[#F4B942] transition-all duration-700"
            style={{ width: `${Math.min(100, Math.max(0, budgetUtilization))}%` }}
          />
        </div>
      </div>
    </article>
  );
}
