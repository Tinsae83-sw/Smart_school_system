"use client";

import { Plus } from "lucide-react";
import type { Expenditure } from "./types";
import { financeBtnPrimary, financeSurfaceCls, financeTdCls, financeThCls, formatFinanceCurrency, getFinanceStatusColor, translateFinanceValue } from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";

type Props = {
  expenditures: Expenditure[];
  onAddExpenditure?: () => void;
};

export function FinanceExpendituresTab({ expenditures, onAddExpenditure }: Props) {
  const { language, t } = useFinanceTranslations();

  return (
    <div className={financeSurfaceCls}>
      <div className="flex flex-col gap-3 border-b border-slate-100 p-6 dark:border-slate-700/70 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-extrabold tracking-tight text-[#1B2A4A] dark:text-white">{t.expenditureLog}</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="mr-2 inline-flex rounded-full bg-[#D96B43]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#D96B43] dark:bg-orange-900/30 dark:text-orange-300">
              {expenditures.length}
            </span>
            {t.expenditures.toLowerCase()}
          </p>
        </div>
        {onAddExpenditure && (
          <button onClick={onAddExpenditure} className={financeBtnPrimary}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.addExpenditure}
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-700">
          <thead>
            <tr className="bg-slate-50/90 dark:bg-slate-800/60">
              <th className={financeThCls}>{t.date}</th>
              <th className={financeThCls}>{t.category}</th>
              <th className={`${financeThCls} min-w-56`}>{t.description}</th>
              <th className={`${financeThCls} text-right`}>{t.amount}</th>
              <th className={financeThCls}>{t.status}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/70 dark:bg-slate-900/40">
            {expenditures.map((exp) => (
              <tr key={exp.expenditure_id} className="transition-colors hover:bg-[#D96B43]/[0.04] dark:hover:bg-slate-800/60">
                <td className={`${financeTdCls} whitespace-nowrap text-slate-500 dark:text-slate-400`}>{exp.expenditure_date}</td>
                <td className={`${financeTdCls} whitespace-nowrap font-semibold text-[#1B2A4A] dark:text-slate-200`}>
                  {translateFinanceValue(exp.category, t)}
                </td>
                <td className={`${financeTdCls} text-slate-600 dark:text-slate-300`}>{exp.description}</td>
                <td className="whitespace-nowrap px-5 py-4 text-right">
                  <span className="inline-flex items-center rounded-lg bg-[#1B2A4A]/10 px-2.5 py-1 text-sm font-extrabold tabular-nums text-[#1B2A4A] dark:bg-slate-700 dark:text-slate-100">
                    {formatFinanceCurrency(exp.amount, language)}
                  </span>
                </td>
                <td className="whitespace-nowrap px-5 py-4">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${getFinanceStatusColor(
                      exp.status
                    )}`}
                  >
                    <span className="h-1 w-1 rounded-full bg-current" />
                    {translateFinanceValue(exp.status, t)}
                  </span>
                </td>
              </tr>
            ))}
            {expenditures.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-14 text-center text-sm text-slate-400">
                  {t.noExpenditures}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
