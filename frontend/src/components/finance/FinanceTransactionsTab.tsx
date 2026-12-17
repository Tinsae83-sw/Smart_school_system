"use client";

import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type { FinanceTransaction } from "./types";
import { formatFinanceCurrency } from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";

type Props = {
  transactions: FinanceTransaction[];
  totalIncome: number;
  totalExpenditures: number;
  netBalance: number;
};

export function FinanceTransactionsTab({
  transactions,
  totalIncome,
  totalExpenditures,
  netBalance,
}: Props) {
  const { language, t } = useFinanceTranslations();
  const dateLocale = language === "am" ? "am-ET" : "en-ET";

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div>
        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{t.allTransactions}</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {transactions.length} {t.transactions.toLowerCase()}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: t.totalIncome, value: totalIncome, color: "text-emerald-700 dark:text-emerald-300" },
          { label: t.totalExpenditures, value: totalExpenditures, color: "text-rose-700 dark:text-rose-300" },
          { label: t.netBalance, value: netBalance, color: "text-slate-900 dark:text-white" },
        ].map((item) => (
          <article key={item.label} className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
            <p className="text-sm text-slate-500 dark:text-slate-400">{item.label}</p>
            <p className={`mt-2 text-xl font-bold ${item.color}`}>{formatFinanceCurrency(item.value, language)}</p>
          </article>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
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
            <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700 dark:bg-slate-900">
              {transactions.map((transaction) => {
                const isIncome = transaction.direction === "income";
                return (
                  <tr key={transaction.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70">
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-500 dark:text-slate-400">
                      {new Date(transaction.date).toLocaleDateString(dateLocale)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                            isIncome
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                              : "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
                          }`}
                        >
                          {isIncome ? (
                            <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                          )}
                        </span>
                        {isIncome ? t.income : t.expenditures} · {transaction.title}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-300">{transaction.description}</td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right text-sm font-semibold ${
                        isIncome ? "text-emerald-700 dark:text-emerald-300" : "text-slate-900 dark:text-white"
                      }`}
                    >
                      {isIncome ? "+" : "-"}
                      {formatFinanceCurrency(transaction.amount, language)}
                    </td>
                  </tr>
                );
              })}
              {transactions.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-sm text-slate-400">
                    {t.noTransactions}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
