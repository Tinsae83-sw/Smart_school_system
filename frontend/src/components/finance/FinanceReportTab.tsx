"use client";

import { Download } from "lucide-react";
import type { FinanceTransaction } from "./types";
import { downloadFinanceReport, financeBtnPrimary, financeSurfaceCls, financeTdCls, financeThCls, formatFinanceCurrency } from "./utils";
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

  const summaryCards = [
    { label: t.totalIncome, value: totalIncome, chip: "bg-[#0F5257]/10 text-[#0F5257] dark:bg-teal-900/30 dark:text-teal-300", valueCls: "text-[#0F5257] dark:text-teal-300" },
    { label: t.totalExpenditures, value: totalExpenditures, chip: "bg-[#D96B43]/10 text-[#D96B43] dark:bg-orange-900/30 dark:text-orange-300", valueCls: "text-[#D96B43] dark:text-orange-300" },
    { label: t.netBalance, value: netBalance, chip: "bg-[#1B2A4A]/10 text-[#1B2A4A] dark:bg-slate-700 dark:text-slate-200", valueCls: "text-[#1B2A4A] dark:text-white" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-extrabold tracking-tight text-[#1B2A4A] dark:text-white">{t.reportTitle}</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            <span className="mr-2 inline-flex rounded-full bg-[#F4B942]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#8a6d1d] dark:text-yellow-300">
              {allTransactions.length}
            </span>
            {t.transactions.toLowerCase()}
          </p>
        </div>
        <button type="button" onClick={() => downloadFinanceReport(allTransactions, t)} className={financeBtnPrimary}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {t.exportReport}
        </button>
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

      <div className="grid gap-6 xl:grid-cols-[minmax(240px,0.7fr)_minmax(0,1.3fr)]">
        <article className={financeSurfaceCls}>
          <h4 className="border-b border-slate-100 px-6 py-4 text-sm font-extrabold tracking-tight text-[#1B2A4A] dark:border-slate-700/70 dark:text-white">
            {t.expenditures} {t.byCategory.toLowerCase()}
          </h4>
          <div className="divide-y divide-slate-100 dark:divide-slate-700/70">
            {expendituresByCategory.map((item, idx) => (
              <div key={item.name} className="flex items-center justify-between gap-3 px-6 py-3.5 text-sm transition hover:bg-slate-50/60 dark:hover:bg-slate-800/50">
                <span className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: ["#0F5257", "#D96B43", "#F4B942", "#1B2A4A", "#7FB5B8"][idx % 5] }} />
                  {item.name}
                </span>
                <span className="font-extrabold text-[#1B2A4A] dark:text-white">
                  {formatFinanceCurrency(item.value, language)}
                </span>
              </div>
            ))}
            {expendituresByCategory.length === 0 && (
              <p className="px-4 py-10 text-center text-sm text-slate-400">{t.noReportData}</p>
            )}
          </div>
        </article>

        <article className={financeSurfaceCls}>
          <h4 className="border-b border-slate-100 px-6 py-4 text-sm font-extrabold tracking-tight text-[#1B2A4A] dark:border-slate-700/70 dark:text-white">
            {t.allTransactions}
          </h4>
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
                {allTransactions.map((transaction) => (
                  <tr key={transaction.id} className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                    <td className={`${financeTdCls} whitespace-nowrap text-slate-500 dark:text-slate-400`}>{transaction.date}</td>
                    <td className={`${financeTdCls} font-semibold text-slate-800 dark:text-slate-200`}>
                      {transaction.direction === "income" ? t.income : t.expenditures} · {transaction.title}
                    </td>
                    <td className={`${financeTdCls} text-slate-600 dark:text-slate-300`}>{transaction.description}</td>
                    <td className={`whitespace-nowrap px-5 py-4 text-right text-sm font-extrabold ${transaction.direction === "income" ? "text-[#0F5257] dark:text-teal-300" : "text-[#1B2A4A] dark:text-slate-100"}`}>
                      {formatFinanceCurrency(transaction.amount, language)}
                    </td>
                  </tr>
                ))}
                {allTransactions.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-12 text-center text-sm text-slate-400">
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
