"use client";

import { useCallback, useState } from "react";
import { Card, fmtCurrency, inputCls, btnPrimary, useFinanceModuleLang } from "./shared";

type Availability = {
  available: boolean;
  reason: string | null;
  academic_year?: string;
  allocated_amount?: number;
  spent_amount?: number;
  remaining_amount?: number;
  requested_amount?: number;
};

export function BudgetCheckPanel({
  apiGet,
  basePath = "/budget-availability",
  showDepartmentInput = true,
}: {
  apiGet: (path: string) => Promise<Response>;
  basePath?: string;
  showDepartmentInput?: boolean;
}) {
  const { lang, t } = useFinanceModuleLang();
  const [departmentId, setDepartmentId] = useState("");
  const [amount, setAmount] = useState("");
  const [result, setResult] = useState<Availability | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const check = useCallback(async () => {
    if (!amount || Number(amount) < 0) {
      setError(t.required);
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const params = new URLSearchParams({ amount });
      if (departmentId) params.set("department_id", departmentId);
      const res = await apiGet(`${basePath}?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || t.error);
        return;
      }
      setResult(data);
    } catch {
      setError(t.error);
    } finally {
      setLoading(false);
    }
  }, [apiGet, basePath, amount, departmentId, t.error, t.required]);

  return (
    <Card title={t.checkAvailability}>
      <div className="flex flex-wrap items-end gap-3">
        {showDepartmentInput && (
          <div className="w-48">
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{t.department} ID</label>
            <input type="number" className={inputCls} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} placeholder="ID" />
          </div>
        )}
        <div className="w-48">
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{t.amount} (ETB)</label>
          <input type="number" min="0" step="0.01" className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <button className={btnPrimary} onClick={check} disabled={loading}>
          {t.checkAvailability}
        </button>
      </div>

      {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}

      {result && (
        <div className={`mt-4 rounded-xl border p-4 ${result.available ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/20" : "border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-900/20"}`}>
          <p className={`text-sm font-bold ${result.available ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
            {result.available ? t.sufficient : t.insufficient}
            {result.reason ? ` (${result.reason})` : ""}
          </p>
          <div className="mt-2 grid gap-2 text-xs text-slate-600 dark:text-slate-300 sm:grid-cols-4">
            {result.allocated_amount !== undefined && <span>{t.allocated}: {fmtCurrency(result.allocated_amount, lang)}</span>}
            {result.spent_amount !== undefined && <span>{t.spent}: {fmtCurrency(result.spent_amount, lang)}</span>}
            {result.remaining_amount !== undefined && <span>{t.remaining}: {fmtCurrency(result.remaining_amount, lang)}</span>}
            {result.requested_amount !== undefined && <span>{t.requested}: {fmtCurrency(result.requested_amount, lang)}</span>}
          </div>
        </div>
      )}
    </Card>
  );
}
