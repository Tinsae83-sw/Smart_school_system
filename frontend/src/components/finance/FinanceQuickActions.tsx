"use client";

import { ArrowDownLeft, ArrowRight, ArrowUpRight, FilePlus2 } from "lucide-react";
import { useFinanceTranslations } from "./useFinanceTranslations";

type Props = {
  onAddExpenditure: () => void;
  onAddIncome: () => void;
  onNewRequest: () => void;
};

export function FinanceQuickActions({ onAddExpenditure, onAddIncome, onNewRequest }: Props) {
  const { t } = useFinanceTranslations();

  const actions = [
    {
      label: t.addExpenditure,
      icon: ArrowUpRight,
      tile: "bg-orange-50 text-orange-600 dark:bg-orange-900/30 dark:text-orange-300",
      onClick: onAddExpenditure,
    },
    {
      label: t.addIncome,
      icon: ArrowDownLeft,
      tile: "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300",
      onClick: onAddIncome,
    },
    {
      label: t.newRequest,
      icon: FilePlus2,
      tile: "bg-sky-50 text-sky-600 dark:bg-sky-900/30 dark:text-sky-300",
      onClick: onNewRequest,
    },
  ];

  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
      <div className="mb-5">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.quickActions}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.financialOverview}</p>
      </div>
      <div className="space-y-3">
        {actions.map((action) => (
          <button
            key={action.label}
            onClick={action.onClick}
            className="group flex w-full items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 px-4 py-3 text-left transition hover:border-slate-200 hover:bg-white hover:shadow-sm dark:border-slate-700 dark:bg-slate-900/50 dark:hover:bg-slate-900"
          >
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${action.tile}`}>
              <action.icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="flex-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{action.label}</span>
            <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500 dark:text-slate-600 dark:group-hover:text-slate-300" aria-hidden="true" />
          </button>
        ))}
      </div>
    </article>
  );
}
