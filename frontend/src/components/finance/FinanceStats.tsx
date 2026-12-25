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
      chip: "bg-[#1B2A4A]/10 text-[#1B2A4A] dark:bg-[#1B2A4A]/40 dark:text-slate-200",
      glow: "from-[#1B2A4A]/10",
      detail: t.budgetOverview,
    },
    {
      label: t.spent,
      value: formatFinanceCurrency(totalSpent, language),
      icon: ArrowUpRight,
      chip: "bg-[#D96B43]/10 text-[#D96B43] dark:bg-[#D96B43]/20 dark:text-orange-300",
      glow: "from-[#D96B43]/15",
      detail: t.expenditureLog,
    },
    {
      label: t.remaining,
      value: formatFinanceCurrency(totalRemaining, language),
      icon: PiggyBank,
      chip: "bg-[#0F5257]/10 text-[#0F5257] dark:bg-[#0F5257]/30 dark:text-teal-300",
      glow: "from-[#0F5257]/15",
      detail: t.utilization,
    },
    {
      label: t.income,
      value: formatFinanceCurrency(totalIncome, language),
      icon: ArrowDownLeft,
      chip: "bg-[#F4B942]/20 text-[#8a6d1d] dark:bg-[#F4B942]/20 dark:text-yellow-300",
      glow: "from-[#F4B942]/20",
      detail: t.incomeTransactions,
    },
  ];

  return (
    <section aria-label="Financial summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {stats.map((stat) => (
        <article
          key={stat.label}
          className="group relative overflow-hidden rounded-[1.25rem] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(27,42,74,0.05)] transition-all duration-300 hover:-translate-y-1 hover:border-slate-300 hover:shadow-[0_16px_32px_-16px_rgba(27,42,74,0.3)] dark:border-slate-700/80 dark:bg-slate-800/90"
        >
          <div className={`pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gradient-to-br ${stat.glow} to-transparent blur-2xl transition-opacity opacity-60 group-hover:opacity-100`} />
          <div className="relative mb-5 flex items-center justify-between gap-3">
            <span className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm ${stat.chip}`}>
              <stat.icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">{stat.label}</span>
          </div>
          <div className="relative">
            <p className="text-[26px] font-extrabold leading-tight tracking-tight text-[#1B2A4A] dark:text-white">{stat.value}</p>
          </div>
          <p className="relative mt-1.5 text-xs font-medium text-slate-400 dark:text-slate-500">{stat.detail}</p>
        </article>
      ))}
    </section>
  );
}
