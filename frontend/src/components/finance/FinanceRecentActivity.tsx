"use client";

import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type { FinanceTransaction } from "./types";
import { formatFinanceCurrency } from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";

type Props = {
  activities: FinanceTransaction[];
};

export function FinanceRecentActivity({ activities }: Props) {
  const { language, t } = useFinanceTranslations();

  return (
    <section className="rounded-[1.75rem] border border-slate-200/80 bg-white p-7 shadow-[0_1px_2px_rgba(27,42,74,0.05),0_8px_24px_-12px_rgba(27,42,74,0.15)] dark:border-slate-700/80 dark:bg-slate-800/90">
      <div className="mb-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-[#1B2A4A] dark:text-white">{t.recentActivity}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.recentActivityDescription}</p>
        </div>
        <span className="rounded-full border border-[#F4B942]/40 bg-[#F4B942]/15 px-3.5 py-1.5 text-xs font-bold text-[#8a6d1d] dark:text-yellow-300">
          {activities.length} {t.transactions.toLowerCase()}
        </span>
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-700/70">
        {activities.map((activity) => (
          <div key={activity.id} className="flex items-center gap-3.5 py-3.5 first:pt-0 last:pb-0">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm ${
                activity.direction === "income"
                  ? "bg-gradient-to-br from-[#0F5257] to-[#0B3F43]"
                  : "bg-gradient-to-br from-[#1B2A4A] to-[#2a3f6e]"
              }`}
            >
              {activity.direction === "income" ? (
                <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{activity.title}</p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{activity.description}</p>
            </div>
            <div className="shrink-0 text-right">
              <p
                className={`text-sm font-extrabold ${
                  activity.direction === "income"
                    ? "text-[#0F5257] dark:text-teal-300"
                    : "text-[#1B2A4A] dark:text-slate-100"
                }`}
              >
                {activity.direction === "income" ? "+" : "-"}
                {formatFinanceCurrency(activity.amount, language)}
              </p>
              <p className="text-xs text-slate-400">{activity.date}</p>
            </div>
          </div>
        ))}
        {activities.length === 0 && (
          <p className="py-5 text-center text-sm text-slate-400 dark:text-slate-500">{t.noTransactions}</p>
        )}
      </div>
    </section>
  );
}
