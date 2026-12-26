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
      tile: "bg-[#D96B43]/10 text-[#D96B43] group-hover:bg-[#D96B43] group-hover:text-white",
      onClick: onAddExpenditure,
    },
    {
      label: t.addIncome,
      icon: ArrowDownLeft,
      tile: "bg-[#0F5257]/10 text-[#0F5257] group-hover:bg-[#0F5257] group-hover:text-white dark:text-teal-300",
      onClick: onAddIncome,
    },
    {
      label: t.newRequest,
      icon: FilePlus2,
      tile: "bg-[#1B2A4A]/10 text-[#1B2A4A] group-hover:bg-[#1B2A4A] group-hover:text-white dark:bg-slate-700 dark:text-slate-200",
      onClick: onNewRequest,
    },
  ];

  return (
    <article className="rounded-[1.75rem] border border-slate-200/80 bg-white p-7 shadow-[0_1px_2px_rgba(27,42,74,0.05),0_8px_24px_-12px_rgba(27,42,74,0.15)] dark:border-slate-700/80 dark:bg-slate-800/90">
      <div className="mb-6">
        <h2 className="text-lg font-extrabold tracking-tight text-[#1B2A4A] dark:text-white">{t.quickActions}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.financialOverview}</p>
      </div>
      <div className="space-y-3">
        {actions.map((action) => (
          <button
            key={action.label}
            onClick={action.onClick}
            className="group flex w-full items-center gap-4 rounded-2xl border border-slate-100 bg-slate-50/60 px-4 py-3.5 text-left transition-all duration-200 hover:border-slate-200 hover:bg-white hover:shadow-md dark:border-slate-700 dark:bg-slate-900/50 dark:hover:bg-slate-900"
          >
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors duration-200 ${action.tile}`}>
              <action.icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="flex-1 text-sm font-bold text-slate-800 dark:text-slate-100">{action.label}</span>
            <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-1 group-hover:text-[#D96B43] dark:text-slate-600" aria-hidden="true" />
          </button>
        ))}
      </div>
    </article>
  );
}
