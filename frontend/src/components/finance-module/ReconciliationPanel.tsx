"use client";

import { useCallback, useEffect, useState } from "react";
import { financeApi } from "@/lib/api";
import { Card, StatusBadge, fmtDate, inputCls, btnPrimary, useFinanceModuleLang } from "./shared";

type Reconciliation = {
  reconciliation_id: number;
  title: string | null;
  period_start: string;
  period_end: string;
  status: string;
  summary: Record<string, number>;
  discrepancies: { type: string; detail?: string; [k: string]: unknown }[] | null;
  created_at: string;
};

type AuditEntry = {
  audit_id: number;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
  user?: { full_name?: string; role?: string } | null;
};

export function ReconciliationPanel() {
  const { t } = useFinanceModuleLang();
  const [tab, setTab] = useState<"reconcile" | "audit">("reconcile");
  const [history, setHistory] = useState<Reconciliation[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const [period, setPeriod] = useState({ period_start: "", period_end: "" });
  const [result, setResult] = useState<Reconciliation | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, aRes] = await Promise.all([financeApi.get("/reconciliations"), financeApi.get("/audit-log")]);
      if (rRes.ok) setHistory(await rRes.json());
      if (aRes.ok) setAudit(await aRes.json());
    } catch {
      setError(t.error);
    } finally {
      setLoading(false);
    }
  }, [t.error]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    if (!period.period_start || !period.period_end) {
      setError(t.required);
      return;
    }
    setRunning(true);
    setError("");
    setResult(null);
    try {
      const res = await financeApi.post("/reconciliations/run", period);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || t.error);
        return;
      }
      setResult(data);
      await load();
    } catch {
      setError(t.error);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="inline-flex gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {(["reconcile", "audit"] as const).map((k) => (
          <button key={k} onClick={() => setTab(k)}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${tab === k ? "bg-white text-teal-700 shadow-sm dark:bg-slate-700 dark:text-white" : "text-slate-600 dark:text-slate-400"}`}>
            {k === "reconcile" ? t.reconciliation : t.auditLog}
          </button>
        ))}
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-300">{error}</div>}

      {tab === "reconcile" ? (
        <>
          <Card title={t.runReconciliation}>
            <form onSubmit={handleRun} className="flex flex-wrap items-end gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{t.periodStart}</label>
                <input type="date" className={inputCls} required value={period.period_start} onChange={(e) => setPeriod({ ...period, period_start: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{t.periodEnd}</label>
                <input type="date" className={inputCls} required value={period.period_end} onChange={(e) => setPeriod({ ...period, period_end: e.target.value })} />
              </div>
              <button type="submit" className={btnPrimary} disabled={running}>{t.runReconciliation}</button>
            </form>
          </Card>

          {result && (
            <Card title={result.title || t.reconciliation}>
              <div className="mb-3"><StatusBadge status={result.status} /></div>
              {result.discrepancies && result.discrepancies.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{t.discrepancies} ({result.discrepancies.length})</p>
                  {result.discrepancies.map((d, i) => (
                    <div key={i} className="rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-900/20 dark:text-rose-200">
                      <span className="font-bold">{d.type}</span>
                      {d.detail ? ` — ${d.detail}` : ""}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-emerald-700 dark:text-emerald-300">{t.noDiscrepancies}</p>
              )}
            </Card>
          )}

          <Card title={t.reconciliationHistory}>
            {loading ? <p className="py-4 text-center text-sm text-slate-400">{t.loading}</p> : history.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-400">—</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-700">
                  <thead><tr className="bg-slate-50/80 dark:bg-slate-800/60">
                    {[t.date, "Period", t.status, "Discrepancies"].map((h) => (
                      <th key={h} className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">{h}</th>
                    ))}
                  </tr></thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {history.map((r) => (
                      <tr key={r.reconciliation_id}>
                        <td className="px-4 py-2.5 text-xs text-slate-500">{fmtDate(r.created_at)}</td>
                        <td className="px-4 py-2.5 text-xs">{fmtDate(r.period_start)} → {fmtDate(r.period_end)}</td>
                        <td className="px-4 py-2.5"><StatusBadge status={r.status} /></td>
                        <td className="px-4 py-2.5 text-xs">{r.discrepancies?.length ?? 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : (
        <Card title={t.auditLog}>
          {loading ? <p className="py-4 text-center text-sm text-slate-400">{t.loading}</p> : audit.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-400">—</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-700">
                <thead><tr className="bg-slate-50/80 dark:bg-slate-800/60">
                  {[t.date, "User", "Action", "Entity"].map((h) => (
                    <th key={h} className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">{h}</th>
                  ))}
                </tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {audit.map((a) => (
                    <tr key={a.audit_id}>
                      <td className="px-4 py-2.5 text-xs text-slate-500">{fmtDate(a.created_at)}</td>
                      <td className="px-4 py-2.5 text-xs">{a.user?.full_name || "—"} <span className="text-slate-400">({a.user?.role || ""})</span></td>
                      <td className="px-4 py-2.5 text-xs font-medium">{a.action}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">{a.entity_type}{a.entity_id ? ` #${a.entity_id}` : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
