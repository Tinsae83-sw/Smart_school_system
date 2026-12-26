"use client";

import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type { FinanceTransaction } from "./types";
import { financeSurfaceCls, financeTdCls, financeThCls, formatFinanceCurrency } from "./utils";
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

  const summaryCards = [
    { label: t.totalIncome, value: totalIncome, chip: "bg-[#0F5257]/10 text-[#0F5257] dark:bg-teal-900/30 dark:text-teal-300", valueCls: "text-[#0F5257] dark:text-teal-300" },
    { label: t.totalExpenditures, value: totalExpenditures, chip: "bg-[#D96B43]/10 text-[#D96B43] dark:bg-orange-900/30 dark:text-orange-300", valueCls: "text-[#D96B43] dark:text-orange-300" },
    { label: t.netBalance, value: netBalance, chip: "bg-[#1B2A4A]/10 text-[#1B2A4A] dark:bg-slate-700 dark:text-slate-200", valueCls: "text-[#1B2A4A] dark:text-white" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-extrabold tracking-tight text-[#1B2A4A] dark:text-white">{t.allTransactions}</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          <span className="mr-2 inline-flex rounded-full bg-[#F4B942]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#8a6d1d] dark:text-yellow-300">
            {transactions.length}
          </span>
          {t.transactions.toLowerCase()}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {summaryCards.map((item) => (
          <article key={item.label} className="rounded-[1.25rem] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(27,42,74,0.05)] transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-700/80 dark:bg-slate-800/90">
            <span className={`inline-flex rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${item.chip}`}>
              {item.label}
            </span>
            <p className={`mt-3 text-2xl font-extrabold tracking-tight ${item.valueCls}`}>{formatFinanceCurrency(item.value, language)}</p>
          </article>
        ))}
      </div>

      <div className={financeSurfaceCls}>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-700">
            <thead>
              <tr className="bg-slate-50/90 dark:bg-slate-800/60">
                <th className={financeThCls}>{t.date}</th>
                <th className={financeThCls}>{t.transactionType}</th>
                <th className={financeThCls}>{t.description}</th>
                <th className={`${financeThCls} text-right`}>{t.amount}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/70 dark:bg-slate-900/40">
              {transactions.map((transaction) => {
                const isIncome = transaction.direction === "income";
                return (
                  <tr key={transaction.id} className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                    <td className={`${financeTdCls} whitespace-nowrap text-slate-500 dark:text-slate-400`}>
                      {new Date(transaction.date).toLocaleDateString(dateLocale)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-sm">
                      <span className="inline-flex items-center gap-2.5">
                        <span
                          className={`flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm ${
                            isIncome
                              ? "bg-gradient-to-br from-[#0F5257] to-[#0B3F43]"
                              : "bg-gradient-to-br from-[#1B2A4A] to-[#2a3f6e]"
                          }`}
                        >
                          {isIncome ? (
                            <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                          )}
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {isIncome ? t.income : t.expenditures} · {transaction.title}
                        </span>
                      </span>
                    </td>
                    <td className={`${financeTdCls} text-slate-600 dark:text-slate-300`}>{transaction.description}</td>
                    <td
                      className={`whitespace-nowrap px-5 py-4 text-right text-sm font-extrabold ${
                        isIncome ? "text-[#0F5257] dark:text-teal-300" : "text-[#1B2A4A] dark:text-slate-100"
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
                  <td colSpan={4} className="px-4 py-14 text-center text-sm text-slate-400">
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
