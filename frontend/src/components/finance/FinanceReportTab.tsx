"use client";

import { Download } from "lucide-react";
import type { FinanceTransaction } from "./types";
import { downloadFinanceReport, formatFinanceCurrency } from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";

type Props = {
  allTransactions: FinanceTransaction[];
  totalIncome: number;
  totalExpenditures: number;
  netBalance: number;
  expendituresByCategory: { name: string; value: number }[];
};

export function FinanceReportTab({
  allTransactions,
  totalIncome,
  totalExpenditures,
  netBalance,
  expendituresByCategory,
}: Props) {
  const { language, t } = useFinanceTranslations();

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{t.reportTitle}</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {allTransactions.length} {t.transactions.toLowerCase()}
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadFinanceReport(allTransactions, t)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          {t.exportReport}
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: t.totalIncome, value: totalIncome, color: "text-emerald-700 dark:text-emerald-300" },
          { label: t.totalExpenditures, value: totalExpenditures, color: "text-orange-700 dark:text-orange-300" },
          { label: t.netBalance, value: netBalance, color: "text-slate-900 dark:text-white" },
        ].map((item) => (
          <article key={item.label} className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
            <p className="text-sm text-slate-500 dark:text-slate-400">{item.label}</p>
            <p className={`mt-2 text-xl font-bold ${item.color}`}>{formatFinanceCurrency(item.value, language)}</p>
          </article>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(240px,0.7fr)_minmax(0,1.3fr)]">
        <article className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
          <h4 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:text-white">
            {t.expenditures} {t.byCategory.toLowerCase()}
          </h4>
          <div className="divide-y divide-slate-100 dark:divide-slate-700">
            {expendituresByCategory.map((item) => (
              <div key={item.name} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="text-slate-600 dark:text-slate-300">{item.name}</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {formatFinanceCurrency(item.value, language)}
                </span>
              </div>
            ))}
            {expendituresByCategory.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-slate-400">{t.noReportData}</p>
            )}
          </div>
        </article>

        <article className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
          <h4 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:text-white">
            {t.recentActivity}
          </h4>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-700">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800">
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold text-slate-500">
                    {t.date}
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold text-slate-500">
                    {t.transactionType}
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500">{t.description}</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold text-slate-500">
                    {t.amount}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {allTransactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-500">{transaction.date}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
                      {transaction.direction === "income" ? t.income : t.expenditures} · {transaction.title}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-300">{transaction.description}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-sm font-semibold text-slate-900 dark:text-white">
                      {formatFinanceCurrency(transaction.amount, language)}
                    </td>
                  </tr>
                ))}
                {allTransactions.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-400">
                      {t.noReportData}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </article>
      </div>
    </div>
  );
}
