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
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
      <div className="mb-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.recentActivity}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.recentActivityDescription}</p>
        </div>
        <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 dark:bg-teal-900/30 dark:text-teal-200">
          {activities.length} {t.transactions.toLowerCase()}
        </span>
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-700">
        {activities.map((activity) => (
          <div key={activity.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white ${
                activity.direction === "income"
                  ? "bg-gradient-to-br from-emerald-500 to-emerald-600"
                  : "bg-gradient-to-br from-orange-500 to-orange-600"
              }`}
            >
              {activity.direction === "income" ? (
                <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{activity.title}</p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{activity.description}</p>
            </div>
            <div className="shrink-0 text-right">
              <p
                className={`text-sm font-bold ${
                  activity.direction === "income"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-slate-900 dark:text-white"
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
