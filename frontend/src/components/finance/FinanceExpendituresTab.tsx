"use client";

import { Plus } from "lucide-react";
import type { Expenditure } from "./types";
import { formatFinanceCurrency, getFinanceStatusColor, translateFinanceValue } from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";

type Props = {
  expenditures: Expenditure[];
  onAddExpenditure?: () => void;
};

export function FinanceExpendituresTab({ expenditures, onAddExpenditure }: Props) {
  const { language, t } = useFinanceTranslations();

  return (
    <div className="overflow-hidden">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{t.expenditureLog}</h3>
          <p className="mt-1 text-xs text-slate-500">
            {expenditures.length} {t.expenditures.toLowerCase()}
          </p>
        </div>
        {onAddExpenditure && (
          <button
            onClick={onAddExpenditure}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.addExpenditure}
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
                {t.category}
              </th>
              <th className="min-w-56 px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.description}
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.amount}
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.status}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {expenditures.map((exp) => (
              <tr key={exp.expenditure_id} className="transition-colors hover:bg-slate-50/80">
                <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-500">{exp.expenditure_date}</td>
                <td className="whitespace-nowrap px-5 py-4 text-sm font-medium text-slate-700">
                  {translateFinanceValue(exp.category, t)}
                </td>
                <td className="px-5 py-4 text-sm text-slate-600">{exp.description}</td>
                <td className="whitespace-nowrap px-5 py-4 text-right text-sm font-semibold tabular-nums text-slate-900">
                  {formatFinanceCurrency(exp.amount, language)}
                </td>
                <td className="whitespace-nowrap px-5 py-4">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${getFinanceStatusColor(
                      exp.status
                    )}`}
                  >
                    {translateFinanceValue(exp.status, t)}
                  </span>
                </td>
              </tr>
            ))}
            {expenditures.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-400">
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
