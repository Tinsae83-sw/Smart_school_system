"use client";

import { useCallback, useEffect, useState } from "react";
import { departmentHeadApi } from "@/lib/api";
import { Card, StatCard, StatusBadge, fmtCurrency, fmtDate, useFinanceModuleLang } from "./shared";

type MyBudget = {
  academic_year: string;
  department: { department_id: number; name: string; code: string | null };
  annual_budget_status: string;
  allocated_amount: number;
  spent_amount: number;
  remaining_amount: number;
  utilization_percent: number;
  recent_expenditures: { expenditure_id: number; category: string; description: string; amount: number; expenditure_date: string; status: string }[];
};

export function DepartmentBudgetPanel() {
  const { lang, t } = useFinanceModuleLang();
  const [data, setData] = useState<MyBudget | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await departmentHeadApi.get("/finance/my-budget");
      if (res.ok) setData(await res.json());
      else setError(t.error);
    } catch {
      setError(t.error);
    } finally {
      setLoading(false);
    }
  }, [t.error]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <p className="py-8 text-center text-sm text-slate-400">{t.loading}</p>;
  if (error || !data) return <p className="py-8 text-center text-sm text-rose-600">{error || t.error}</p>;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">{data.department.name}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {data.academic_year} · {t.status}: <StatusBadge status={data.annual_budget_status} />
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t.totalAllocated} value={fmtCurrency(data.allocated_amount, lang)} />
        <StatCard label={t.spent} value={fmtCurrency(data.spent_amount, lang)} tone="bad" />
        <StatCard label={t.availableBalance} value={fmtCurrency(data.remaining_amount, lang)} tone={data.remaining_amount >= 0 ? "good" : "bad"} />
        <StatCard label={t.utilization} value={`${data.utilization_percent}%`} />
      </div>

      <Card title={t.totalExpenditure}>
        {data.recent_expenditures.length === 0 ? (
          <p className="py-4 text-center text-sm text-slate-400">—</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-700">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-800/60">
                  {[t.date, t.category, t.description, t.amount, t.status].map((h) => (
                    <th key={h} className="whitespace-nowrap px-4 py-2.5 text-left text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {data.recent_expenditures.map((e) => (
                  <tr key={e.expenditure_id}>
                    <td className="px-4 py-2.5 text-xs text-slate-500">{fmtDate(e.expenditure_date)}</td>
                    <td className="px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">{e.category}</td>
                    <td className="px-4 py-2.5 text-sm text-slate-600 dark:text-slate-300">{e.description}</td>
                    <td className="px-4 py-2.5 text-sm font-semibold tabular-nums">{fmtCurrency(e.amount, lang)}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={e.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
