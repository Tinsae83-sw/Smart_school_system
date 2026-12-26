"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, StatCard, StatusBadge, fmtCurrency, fmtDate, inputCls, useFinanceModuleLang } from "./shared";

type DepartmentBudget = {
  department_budget_id: number;
  department_id: number;
  department_name: string;
  allocated_amount: number;
  spent_amount: number;
  remaining_amount: number;
  utilization_percent: number;
};

type Overview = {
  academic_year: string;
  annual_budget: { annual_budget_id: number; title: string; status: string; total_approved: number | null; total_requested: number } | null;
  summary: {
    total_approved_budget: number;
    total_allocated: number;
    total_expenditure: number;
    available_balance: number;
    total_income: number;
    total_expenditure_all: number;
    utilization_percent: number;
  };
  departments: DepartmentBudget[];
};

export function BudgetOverviewPanel({
  apiGet,
  overviewPath = "/budget-overview",
}: {
  apiGet: (path: string) => Promise<Response>;
  overviewPath?: string;
}) {
  const { lang, t } = useFinanceModuleLang();
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [year, setYear] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = year ? `?academic_year=${encodeURIComponent(year)}` : "";
      const res = await apiGet(`${overviewPath}${qs}`);
      if (!res.ok) throw new Error("Failed to load");
      setData(await res.json());
    } catch {
      setError(t.error);
    } finally {
      setLoading(false);
    }
  }, [apiGet, overviewPath, year, t.error]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">{t.loading}</div>;
  }
  if (error || !data) {
    return <div className="py-10 text-center text-sm text-rose-600">{error || t.error}</div>;
  }

  const s = data.summary;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <input
          className={`${inputCls} max-w-[220px]`}
          placeholder={t.academicYear}
          value={year}
          onChange={(e) => setYear(e.target.value)}
        />
        {data.annual_budget && (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {data.annual_budget.title} · <StatusBadge status={data.annual_budget.status} />
          </span>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t.totalApprovedBudget} value={fmtCurrency(s.total_approved_budget, lang)} />
        <StatCard label={t.totalAllocated} value={fmtCurrency(s.total_allocated, lang)} />
        <StatCard label={t.totalExpenditure} value={fmtCurrency(s.total_expenditure, lang)} tone="bad" />
        <StatCard
          label={t.availableBalance}
          value={fmtCurrency(s.available_balance, lang)}
          tone={s.available_balance >= 0 ? "good" : "bad"}
          hint={`${t.utilization}: ${s.utilization_percent}%`}
        />
      </div>

      <Card title={t.departmentAllocations}>
        {data.departments.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">{t.noDepartments}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-700">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-800/60">
                  {[t.department, t.allocated, t.spent, t.remaining, t.utilization].map((h) => (
                    <th key={h} className="whitespace-nowrap px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {data.departments.map((d) => (
                  <tr key={d.department_budget_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-700/40">
                    <td className="px-4 py-3 text-sm font-medium text-slate-900 dark:text-slate-100">{d.department_name}</td>
                    <td className="px-4 py-3 text-sm tabular-nums text-slate-700 dark:text-slate-300">{fmtCurrency(d.allocated_amount, lang)}</td>
                    <td className="px-4 py-3 text-sm tabular-nums text-slate-700 dark:text-slate-300">{fmtCurrency(d.spent_amount, lang)}</td>
                    <td className={`px-4 py-3 text-sm font-semibold tabular-nums ${d.remaining_amount < 0 ? "text-rose-600" : "text-emerald-600 dark:text-emerald-400"}`}>
                      {fmtCurrency(d.remaining_amount, lang)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 rounded-full bg-slate-100 dark:bg-slate-700">
                          <div
                            className={`h-full rounded-full ${d.utilization_percent > 90 ? "bg-rose-500" : d.utilization_percent > 70 ? "bg-amber-500" : "bg-teal-600"}`}
                            style={{ width: `${Math.min(100, d.utilization_percent)}%` }}
                          />
                        </div>
                        <span className="text-xs tabular-nums text-slate-500">{d.utilization_percent}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="text-[11px] text-slate-400">{fmtDate(new Date().toISOString())} · {data.academic_year}</p>
    </div>
  );
}
