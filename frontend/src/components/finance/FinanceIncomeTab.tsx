"use client";

import { Plus } from "lucide-react";
import type { IncomeTransaction } from "./types";
import { formatFinanceCurrency, translateFinanceValue } from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";

type Props = {
  income: IncomeTransaction[];
  onAddIncome?: () => void;
};

export function FinanceIncomeTab({ income, onAddIncome }: Props) {
  const { language, t } = useFinanceTranslations();

  return (
    <div className="overflow-hidden">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{t.incomeTransactions}</h3>
          <p className="mt-1 text-xs text-slate-500">
            {income.length} {t.income.toLowerCase()}
          </p>
        </div>
        {onAddIncome && (
          <button
            onClick={onAddIncome}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.addIncome}
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100">
          <thead>
            <tr className="bg-slate-50/80">
              <th className="whitespace-nowrap px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.date}
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.source}
              </th>
              <th className="min-w-56 px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.description}
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.amount}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {income.map((inc) => (
              <tr key={inc.income_id} className="transition-colors hover:bg-slate-50/80">
                <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-500">{inc.income_date}</td>
                <td className="whitespace-nowrap px-5 py-4 text-sm font-medium text-slate-700">
                  {translateFinanceValue(inc.income_source, t)}
                </td>
                <td className="px-5 py-4 text-sm text-slate-600">{inc.description}</td>
                <td className="whitespace-nowrap px-5 py-4 text-right text-sm font-semibold tabular-nums text-orange-700">
                  +{formatFinanceCurrency(inc.amount, language)}
                </td>
              </tr>
            ))}
            {income.length === 0 && (
              <tr>
                <td colSpan={4} className="px-6 py-12 text-center text-sm text-slate-400">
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
