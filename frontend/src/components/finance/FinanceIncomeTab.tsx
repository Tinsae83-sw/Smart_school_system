"use client";

import { Plus } from "lucide-react";
import type { IncomeTransaction } from "./types";
import { financeBtnPrimary, financeSurfaceCls, financeTdCls, financeThCls, formatFinanceCurrency, translateFinanceValue } from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";

type Props = {
  income: IncomeTransaction[];
  onAddIncome?: () => void;
};

export function FinanceIncomeTab({ income, onAddIncome }: Props) {
  const { language, t } = useFinanceTranslations();

  return (
    <div className={financeSurfaceCls}>
      <div className="flex flex-col gap-3 border-b border-slate-100 p-6 dark:border-slate-700/70 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-extrabold tracking-tight text-[#1B2A4A] dark:text-white">{t.incomeTransactions}</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="mr-2 inline-flex rounded-full bg-[#0F5257]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#0F5257] dark:bg-teal-900/40 dark:text-teal-300">
              {income.length}
            </span>
            {t.income.toLowerCase()}
          </p>
        </div>
        {onAddIncome && (
          <button onClick={onAddIncome} className={financeBtnPrimary}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.addIncome}
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-700">
          <thead>
            <tr className="bg-slate-50/90 dark:bg-slate-800/60">
              <th className={financeThCls}>{t.date}</th>
              <th className={financeThCls}>{t.source}</th>
              <th className={`${financeThCls} min-w-56`}>{t.description}</th>
              <th className={`${financeThCls} text-right`}>{t.amount}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/70 dark:bg-slate-900/40">
            {income.map((inc) => (
              <tr key={inc.income_id} className="transition-colors hover:bg-[#0F5257]/[0.04] dark:hover:bg-slate-800/60">
                <td className={`${financeTdCls} whitespace-nowrap text-slate-500 dark:text-slate-400`}>{inc.income_date}</td>
                <td className={`${financeTdCls} whitespace-nowrap font-semibold text-[#1B2A4A] dark:text-slate-200`}>
                  {translateFinanceValue(inc.income_source, t)}
                </td>
                <td className={`${financeTdCls} text-slate-600 dark:text-slate-300`}>{inc.description}</td>
                <td className="whitespace-nowrap px-5 py-4 text-right">
                  <span className="inline-flex items-center rounded-lg bg-[#0F5257]/10 px-2.5 py-1 text-sm font-extrabold tabular-nums text-[#0F5257] dark:bg-teal-900/40 dark:text-teal-300">
                    +{formatFinanceCurrency(inc.amount, language)}
                  </span>
                </td>
              </tr>
            ))}
            {income.length === 0 && (
              <tr>
                <td colSpan={4} className="px-6 py-14 text-center text-sm text-slate-400">
                  {t.noIncome}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
